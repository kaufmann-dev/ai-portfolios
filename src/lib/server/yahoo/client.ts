/**
 * Company figures from Yahoo Finance's website. The service is free but unofficial: it can refuse
 * requests or drop a figure at any time, so nothing but Claude's research may rely on it.
 */

const BASE_URL = 'https://query1.finance.yahoo.com';
const TIMEOUT_MS = 15_000;
/** Yahoo refuses requests without a browser's name, and sooner those with all of its headers. */
const HEADERS = { 'User-Agent': 'Mozilla/5.0' };
const DAY_MS = 86_400_000;
const STATEMENT_YEARS = 5;

const MODULES =
	'price,summaryDetail,defaultKeyStatistics,financialData,assetProfile,calendarEvents,earningsTrend,earningsHistory';

/** Lines of the statements by Yahoo's names. It no longer fills TotalRevenue. */
const LINES = {
	revenue: 'OperatingRevenue',
	grossProfit: 'GrossProfit',
	operatingIncome: 'OperatingIncome',
	netIncome: 'NetIncomeCommonStockholders',
	operatingCashFlow: 'OperatingCashFlow',
	capitalExpenditure: 'CapitalExpenditure',
	stockCompensation: 'StockBasedCompensation'
} as const;
const BALANCE = {
	cash: 'CashCashEquivalentsAndShortTermInvestments',
	debt: 'TotalDebt',
	equity: 'StockholdersEquity'
} as const;

type Figure = number | null;

/** A fiscal year or quarter. Yahoo moves its end to the end of the month. */
export type Statement = { end: string } & Record<keyof typeof LINES, Figure>;
export type Balance = { end: string } & Record<keyof typeof BALANCE, Figure>;

/** What analysts expect of a quarter or fiscal year, on average. */
export interface Estimate {
	period: 'quarter' | 'year';
	end: string;
	eps: Figure;
	epsLow: Figure;
	epsHigh: Figure;
	epsYearAgo: Figure;
	/** The average estimate 30 and 90 days ago. */
	eps30DaysAgo: Figure;
	eps90DaysAgo: Figure;
	analysts: Figure;
	revenue: Figure;
	revenueYearAgo: Figure;
}

export interface CompanyFigures {
	name: string;
	industry: string | null;
	/** Dollars, across share classes. */
	marketValue: Figure;
	/** Price per dollar of profit: of the last four quarters, and expected for the next fiscal year. */
	priceToEarnings: { past: Figure; expected: Figure };
	dividendYield: Figure;
	/** Currency of the statements, which is not the dollar for many foreign companies. */
	currency: string | null;
	/** Oldest first. */
	years: Statement[];
	quarters: Statement[];
	/** At the end of the latest quarter. */
	balance: Balance | null;
	estimates: Estimate[];
	/** Currency of the earnings per share, estimated and reported. */
	epsCurrency: string | null;
	/** Earnings per share of the last quarters against what analysts expected, oldest first. */
	results: { end: string; eps: Figure; expected: Figure }[];
	nextResults: { date: string; confirmed: boolean } | null;
	/** Shares sold short, as a fraction of those that trade, and in days of usual volume. */
	shortInterest: { date: string; ofFloat: Figure; daysToCover: Figure } | null;
	priceTargets: { average: Figure; low: Figure; high: Figure; analysts: Figure } | null;
}

interface Session {
	cookie: string;
	crumb: string;
}

let session: Promise<Session> | null = null;

/** Yahoo hands out figures only for a cookie and the crumb that belongs to it. */
async function connect(): Promise<Session> {
	// Answers 404, but sets the cookie.
	const visit = await fetch('https://fc.yahoo.com', {
		headers: HEADERS,
		redirect: 'manual',
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	const cookie = visit.headers
		.getSetCookie()
		.map((c) => c.split(';')[0])
		.join('; ');
	const response = await fetch(`${BASE_URL}/v1/test/getcrumb`, {
		headers: { ...HEADERS, cookie },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	const crumb = (await response.text()).trim();
	if (!response.ok || !crumb) throw new Error(`Yahoo gave no crumb (${response.status})`);
	return { cookie, crumb };
}

/** Null if Yahoo does not know the address. */
async function get<T>(path: string, params: Record<string, string>): Promise<T | null> {
	for (let renewed = false; ; renewed = true) {
		const current = (session ??= connect());
		const renew = () => {
			if (session === current) session = null;
		};
		const { cookie, crumb } = await current.catch((error) => {
			renew();
			throw error;
		});
		const url = `${BASE_URL}${path}?${new URLSearchParams({ ...params, crumb })}`;
		const response = await fetch(url, {
			headers: { ...HEADERS, cookie },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		if (response.ok) return (await response.json()) as T;
		if (response.status === 404) return null;
		if (response.status !== 401 || renewed) {
			throw new Error(`Yahoo responded ${response.status} for ${path}`);
		}
		renew();
	}
}

/** Some blocks hold plain numbers, others `{ raw, fmt }`, and one without a value is empty. */
type Raw = number | string | { raw?: number } | null | undefined;
type Block = Record<string, unknown>;

export type Summary = Record<string, Block | undefined>;
export interface Series {
	meta: { type: string[] };
	[type: string]: unknown;
}

const figure = (value: unknown): Figure => {
	const raw = value as Raw;
	const number = typeof raw === 'object' ? raw?.raw : raw;
	return typeof number === 'number' && Number.isFinite(number) ? number : null;
};
/** For figures that Yahoo sets to 0 when it has none. */
const nonZero = (value: unknown) => figure(value) || null;
const text = (value: unknown) => (typeof value === 'string' && value ? value : null);
const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

/** The statement lines of one kind of period, oldest first. */
function periods<K extends string>(
	series: Series[],
	prefix: 'annual' | 'quarterly',
	lines: Record<K, string>
): ({ end: string } & Record<K, Figure>)[] {
	const names = Object.entries(lines) as [K, string][];
	const empty = Object.fromEntries(names.map(([key]) => [key, null])) as Record<K, Figure>;
	const byEnd = new Map<string, { end: string } & Record<K, Figure>>();
	for (const [key, name] of names) {
		const type = `${prefix}${name}`;
		const points = series.find((s) => s.meta.type[0] === type)?.[type] as
			({ asOfDate: string; reportedValue?: Raw } | null)[] | undefined;
		for (const point of points ?? []) {
			if (!point) continue;
			const row = byEnd.get(point.asOfDate) ?? { end: point.asOfDate, ...empty };
			byEnd.set(point.asOfDate, { ...row, [key]: figure(point.reportedValue) });
		}
	}
	return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}

/** Null for funds and other securities without a company's accounts. */
export function readFigures(summary: Summary, series: Series[]): CompanyFigures | null {
	const { price, summaryDetail, defaultKeyStatistics: statistics, financialData } = summary;
	if (!price || !financialData) return null;

	const hasIncome = (s: Statement) => s.revenue !== null || s.netIncome !== null;
	const calendar = summary.calendarEvents?.earnings as Block | undefined;
	const nextResults = figure((calendar?.earningsDate as Raw[] | undefined)?.[0]);
	const shortDate = figure(statistics?.dateShortInterest);
	const trend = (summary.earningsTrend?.trend ?? []) as Block[];
	const history = (summary.earningsHistory?.history ?? []) as Block[];

	const estimates = trend.flatMap((t): Estimate[] => {
		const eps = (t.earningsEstimate ?? {}) as Block;
		const revenue = (t.revenueEstimate ?? {}) as Block;
		const before = (t.epsTrend ?? {}) as Block;
		const end = text(t.endDate);
		if (!end || figure(eps.avg) === null) return [];
		return [
			{
				period: String(t.period).endsWith('q') ? 'quarter' : 'year',
				end,
				eps: figure(eps.avg),
				epsLow: figure(eps.low),
				epsHigh: figure(eps.high),
				epsYearAgo: figure(eps.yearAgoEps),
				eps30DaysAgo: nonZero(before['30daysAgo']),
				eps90DaysAgo: nonZero(before['90daysAgo']),
				analysts: figure(eps.numberOfAnalysts),
				revenue: figure(revenue.avg),
				revenueYearAgo: figure(revenue.yearAgoRevenue)
			}
		];
	});

	return {
		name: text(price.longName) ?? text(price.shortName) ?? '',
		industry: text(summary.assetProfile?.industry),
		marketValue: figure(price.marketCap),
		priceToEarnings: {
			past: figure(summaryDetail?.trailingPE),
			expected: figure(summaryDetail?.forwardPE)
		},
		dividendYield: figure(summaryDetail?.dividendYield),
		currency: text(financialData.financialCurrency),
		years: periods(series, 'annual', LINES).filter(hasIncome),
		quarters: periods(series, 'quarterly', LINES).filter(hasIncome),
		balance: periods(series, 'quarterly', BALANCE).at(-1) ?? null,
		estimates,
		epsCurrency: text((trend[0]?.earningsEstimate as Block | undefined)?.earningsCurrency),
		results: history.flatMap((h) => {
			const end = figure(h.quarter);
			return end === null
				? []
				: [{ end: day(end), eps: figure(h.epsActual), expected: figure(h.epsEstimate) }];
		}),
		nextResults:
			nextResults === null
				? null
				: { date: day(nextResults), confirmed: calendar?.isEarningsDateEstimate === false },
		shortInterest:
			shortDate === null
				? null
				: {
						date: day(shortDate),
						ofFloat: figure(statistics?.shortPercentOfFloat),
						daysToCover: figure(statistics?.shortRatio)
					},
		priceTargets:
			figure(financialData.targetMeanPrice) === null
				? null
				: {
						average: figure(financialData.targetMeanPrice),
						low: figure(financialData.targetLowPrice),
						high: figure(financialData.targetHighPrice),
						analysts: figure(financialData.numberOfAnalystOpinions)
					}
	};
}

/** A company's accounts, estimates, and valuation, or null if Yahoo has none for the ticker. */
export async function fetchCompanyFigures(ticker: string): Promise<CompanyFigures | null> {
	const symbol = encodeURIComponent(ticker.replace('.', '-'));
	const now = Math.floor(Date.now() / 1000);
	const [summary, statements] = await Promise.all([
		get<{ quoteSummary: { result: Summary[] } }>(`/v10/finance/quoteSummary/${symbol}`, {
			modules: MODULES,
			formatted: 'false'
		}),
		get<{ timeseries: { result: Series[] } }>(
			`/ws/fundamentals-timeseries/v1/finance/timeseries/${symbol}`,
			{
				type: [
					...Object.values(LINES).flatMap((name) => [`annual${name}`, `quarterly${name}`]),
					...Object.values(BALANCE).map((name) => `quarterly${name}`)
				].join(','),
				period1: String(now - (STATEMENT_YEARS * 366 * DAY_MS) / 1000),
				period2: String(now)
			}
		)
	]);
	if (!summary) return null;
	return readFigures(summary.quoteSummary.result[0], statements?.timeseries.result ?? []);
}
