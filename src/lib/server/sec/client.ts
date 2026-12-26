/** Annual results and announcements from the SEC's free data. It allows ten requests a second. */

const BASE_URL = 'https://data.sec.gov';
const TIMEOUT_MS = 30_000;
const DAY_MS = 86_400_000;

/** Profit of the company's shareholders, or of all owners where only that is reported. */
const PROFIT_TAGS = ['NetIncomeLoss', 'ProfitLoss'];
const EQUITY_TAGS = [
	'StockholdersEquity',
	'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'
];

/** One reported figure: a year's or quarter's profit, or the equity on one day. */
export interface Fact {
	start?: string;
	end: string;
	val: number;
	form: string;
	filed: string;
}

export interface AnnualResult {
	yearEnd: string;
	netIncome: number;
	equity: number | null;
}

const fileName = (cik: number) => `CIK${String(cik).padStart(10, '0')}`;

/** Null if the SEC has nothing at that address. */
async function get<T>(path: string): Promise<T | null> {
	const response = await fetch(`${BASE_URL}/${path}`, {
		// The SEC refuses requests without a user agent.
		headers: { 'User-Agent': 'portfolio-research/1.0' },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (response.status === 404) return null;
	if (!response.ok) throw new Error(`The SEC responded ${response.status}`);
	return (await response.json()) as T;
}

async function fetchFacts(cik: number, tag: string): Promise<Fact[]> {
	const concept = await get<{ units: { USD?: Fact[] } }>(
		`api/xbrl/companyconcept/${fileName(cik)}/us-gaap/${tag}.json`
	);
	return concept?.units.USD ?? [];
}

function isAnnual(fact: Fact): boolean {
	if (!fact.start || !/^(10-K|20-F|40-F)/.test(fact.form)) return false;
	const days = (Date.parse(fact.end) - Date.parse(fact.start)) / DAY_MS;
	return days > 340 && days < 380;
}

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

/** The latest fiscal year with a published profit, and the equity at its end. */
export function latestResult(profits: Fact[][], equities: Fact[][]): AnnualResult | null {
	const profit = latest(profits, isAnnual);
	if (!profit) return null;
	const equity = latest(equities, (fact) => fact.end === profit.end);
	return { yearEnd: profit.end, netIncome: profit.val, equity: equity?.val ?? null };
}

/** A company's latest annual result, or null when it has not reported one in U.S. dollars. */
export async function fetchAnnualResult(cik: number): Promise<AnnualResult | null> {
	const profits = await Promise.all(PROFIT_TAGS.map((tag) => fetchFacts(cik, tag)));
	const equities = await Promise.all(EQUITY_TAGS.map((tag) => fetchFacts(cik, tag)));
	return latestResult(profits, equities);
}

/** A Form 8-K, with which companies publish results and other important news. */
export interface Announcement {
	/** When it became public. */
	at: Date;
	/** Numbers of its items, such as 2.02 for results. */
	items: string[];
	url: string;
}

/** Columns of equal length, latest filing first. */
interface Filings {
	form: string[];
	items: string[];
	acceptanceDateTime: string[];
	accessionNumber: string[];
}

/** A company's announcements since `since`, latest first. */
export async function fetchAnnouncements(cik: number, since: Date): Promise<Announcement[]> {
	const company = await get<{ filings: { recent: Filings } }>(`submissions/${fileName(cik)}.json`);
	return company ? announcementsIn(cik, company.filings.recent, since) : [];
}

export function announcementsIn(cik: number, filings: Filings, since: Date): Announcement[] {
	return filings.form.flatMap((form, i) => {
		const at = new Date(filings.acceptanceDateTime[i]);
		if (form !== '8-K' || at < since) return [];
		const number = filings.accessionNumber[i];
		return [
			{
				at,
				items: filings.items[i].split(',').filter(Boolean),
				url: `https://www.sec.gov/Archives/edgar/data/${cik}/${number.replaceAll('-', '')}/${number}-index.htm`
			}
		];
	});
}
