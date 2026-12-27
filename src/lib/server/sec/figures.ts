/** Pure calculations on the figures companies report to the SEC. */

const DAY_MS = 86_400_000;
/** Fiscal years and quarters end on a weekday, so their dates move by some days. */
const TOLERANCE_DAYS = 10;

/** One reported figure: a year's or quarter's profit, or the equity on one day. */
export interface Fact {
	start?: string;
	end: string;
	val: number;
	form: string;
	filed: string;
}

/** Everything a company has reported in U.S. dollars, by the name of the figure. */
export type Facts = Record<string, Fact[] | undefined>;

/** Profit of the company's shareholders, or of all owners where only that is reported. */
const PROFIT = ['NetIncomeLoss', 'ProfitLoss'];
const EQUITY = [
	'StockholdersEquity',
	'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'
];
/** Also what is left of it for common stock, the only profit some companies report. */
const RECENT_PROFIT = [...PROFIT, 'NetIncomeLossAvailableToCommonStockholdersBasic'];
const SALES = [
	'Revenues',
	'RevenueFromContractWithCustomerExcludingAssessedTax',
	'RevenueFromContractWithCustomerIncludingAssessedTax',
	'RevenuesNetOfInterestExpense',
	'RegulatedAndUnregulatedOperatingRevenue',
	'OperatingLeaseLeaseIncome'
];
/** What banks report instead of sales, in two parts. */
const NET_INTEREST = ['InterestIncomeExpenseNet'];
const OTHER_BANK_INCOME = ['NoninterestIncome'];
const OPERATING_CASH_FLOW = [
	'NetCashProvidedByUsedInOperatingActivities',
	'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'
];
const INVESTMENTS = [
	'PaymentsToAcquirePropertyPlantAndEquipment',
	'PaymentsToAcquireProductiveAssets',
	'PaymentsToAcquireOtherPropertyPlantAndEquipment',
	'PaymentsForCapitalImprovements'
];

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const near = (a: string, b: string) => Math.abs(days(a, b)) <= TOLERANCE_DAYS;
const yearBefore = (date: string) =>
	new Date(Date.parse(date) - 365 * DAY_MS).toISOString().slice(0, 10);
const isYear = (fact: Fact) =>
	fact.start !== undefined && days(fact.start, fact.end) > 340 && days(fact.start, fact.end) < 380;

/** The last filed of the facts: later reports correct earlier ones. */
const lastFiled = (facts: Fact[]): Fact | undefined =>
	facts.toSorted((a, b) => b.filed.localeCompare(a.filed))[0];

/** The latest fact that satisfies `test`; of equal ones, the first list's and the last filed. */
function latest(lists: Fact[][], test: (fact: Fact) => boolean): Fact | null {
	let best: Fact | null = null;
	for (const facts of lists) {
		const [newest] = facts
			.filter(test)
			.sort((a, b) => b.end.localeCompare(a.end) || b.filed.localeCompare(a.filed));
		if (newest && (!best || newest.end > best.end)) best = newest;
	}
	return best;
}

const listed = (facts: Facts, tags: string[]) => tags.map((tag) => facts[tag] ?? []);

export interface AnnualResult {
	yearEnd: string;
	netIncome: number;
	equity: number | null;
}

/** The latest fiscal year with a published profit, and the equity at its end. */
export function annualResult(facts: Facts): AnnualResult | null {
	const profit = latest(
		listed(facts, PROFIT),
		(fact) => isYear(fact) && /^(10-K|20-F|40-F)/.test(fact.form)
	);
	if (!profit) return null;
	const equity = latest(listed(facts, EQUITY), (fact) => fact.end === profit.end);
	return { yearEnd: profit.end, netIncome: profit.val, equity: equity?.val ?? null };
}

/** The part of the fiscal year before that ended a year before `end`. */
function partBefore(facts: Fact[], year: Fact, end: string): Fact | undefined {
	const parts = facts.filter(
		(f) => f.start && near(f.start, year.start!) && near(f.end, yearBefore(end))
	);
	// Not corrected later than the year it is subtracted from, for example after a business was sold.
	return lastFiled(parts.filter((f) => f.filed <= year.filed)) ?? lastFiled(parts);
}

/**
 * The sum of the twelve months up to `end`. Companies report years and the part of a year so far, so
 * it is the last year, plus the part of the new one, minus the same part of the last one. `parts`
 * differ from `years` if the company has renamed the figure since.
 */
function yearTo(years: Fact[], end: string, parts = years): number | null {
	const whole = lastFiled(years.filter((f) => isYear(f) && near(f.end, end)));
	if (whole) return whole.val;
	const year = latest([years], (f) => isYear(f) && f.end < end && days(f.end, end) < 300);
	if (!year) return null;
	const part = lastFiled(
		parts.filter((f) => f.start && near(f.start, year.end) && near(f.end, end))
	);
	const before = partBefore(parts, year, end);
	if (!part || !before) return null;
	if (parts !== years) {
		// Only a figure that had the same value under both names is the same figure.
		const same = partBefore(years, year, end);
		if (!same || Math.abs(same.val - before.val) > Math.abs(before.val) * 0.01) return null;
	}
	return year.val + part.val - before.val;
}

interface Years {
	value: number;
	before: number | null;
}

/** The twelve months up to `end` and those before, under each name that has them. */
function yearsTo(lists: Fact[][], end: string): Years[] {
	const sums = (years: Fact[], parts: Fact[]) => {
		const value = yearTo(years, end, parts);
		if (value === null) return [];
		return [{ value, before: yearTo(years, yearBefore(end)) }];
	};
	const plain = lists.flatMap((list) => sums(list, list));
	if (plain.length) return plain;
	return lists.flatMap((years) =>
		lists.flatMap((parts) => (parts === years ? [] : sums(years, parts)))
	);
}

function bankIncome(interest: Years | undefined, other: Years | undefined): Years[] {
	if (!interest || !other) return [];
	const before =
		interest.before === null || other.before === null ? null : interest.before + other.before;
	return [{ value: interest.value + other.value, before }];
}

/** The first of the figures that the company reported for the day `end`. */
function onDay(facts: Facts, tags: string[], end: string): number | null {
	for (const list of listed(facts, tags)) {
		const fact = lastFiled(list.filter((f) => !f.start && near(f.end, end)));
		if (fact) return fact.val;
	}
	return null;
}

/** What a company has reported about its last twelve months and their end, in dollars. */
export interface RecentFigures {
	end: string;
	sales: number | null;
	salesYearBefore: number | null;
	profit: number | null;
	profitYearBefore: number | null;
	/** Cash earned by the business after investments in property and equipment. */
	freeCashFlow: number | null;
	equity: number | null;
	assets: number | null;
}

export function recentFigures(facts: Facts): RecentFigures | null {
	// Other documents, such as invitations to shareholder meetings, contain figures in wrong units.
	const reports = (tags: string[]) =>
		listed(facts, tags).map((list) => list.filter((f) => /^(10-[KQ]|20-F|40-F)/.test(f.form)));
	const profits = reports(RECENT_PROFIT);
	const sales = reports(SALES);
	const flows = reports(OPERATING_CASH_FLOW);
	const investments = reports(INVESTMENTS);
	const reported = latest([...profits, ...sales, ...flows], (f) => f.start !== undefined);
	if (!reported) return null;
	const { end } = reported;
	const [profit] = yearsTo(profits, end);
	// Some report the part from contracts with customers beside the total.
	const [sold] = [
		...yearsTo(sales, end),
		...bankIncome(
			yearsTo(reports(NET_INTEREST), end)[0],
			yearsTo(reports(OTHER_BANK_INCOME), end)[0]
		)
	].sort((a, b) => b.value - a.value);
	const [flow] = yearsTo(flows, end);
	// The names of investments mean nearly the same, so they may change during a year.
	const invested = yearsTo(investments, end)[0]?.value ?? yearTo(investments.flat(), end);
	return {
		end,
		sales: sold?.value ?? null,
		salesYearBefore: sold?.before ?? null,
		profit: profit?.value ?? null,
		profitYearBefore: profit?.before ?? null,
		freeCashFlow: flow && invested !== null ? flow.value - invested : null,
		equity: onDay(facts, EQUITY, end),
		assets: onDay(facts, ['Assets'], end)
	};
}
