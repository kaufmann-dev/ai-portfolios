/** Pure rankings of industries and companies by size, price momentum, and profitability. */

/** Sessions in a month. */
export const MONTH_SESSIONS = 21;

export interface Company {
	ticker: string;
	name: string;
	/** SEC company number; share classes of one company share it. */
	cik: number | null;
	industry: string;
	/** Value of the whole company at the latest close. */
	marketCap: number;
	close: number;
	/** Split-adjusted closes 21 and 252 sessions before the latest, when it traded then. */
	closeMonthAgo: number | null;
	closeYearAgo: number | null;
	dollarVolume: number;
	yearEnd: string | null;
	netIncome: number | null;
	equity: number | null;
}

/** One row per company: of several share classes, the most traded one. */
export function onePerCompany(companies: Company[]): Company[] {
	const chosen = new Map<string, Company>();
	for (const company of companies) {
		const key = company.cik === null ? company.ticker : String(company.cik);
		const other = chosen.get(key);
		if (!other || company.dollarVolume > other.dollarVolume) chosen.set(key, company);
	}
	return [...chosen.values()].sort((a, b) => b.marketCap - a.marketCap);
}

/** The return from a year ago to a month ago. The latest month is left out: it tends to reverse. */
function momentum(company: Company): number | null {
	return company.closeYearAgo !== null && company.closeMonthAgo !== null
		? company.closeMonthAgo / company.closeYearAgo - 1
		: null;
}

/** Profit per dollar of equity; undefined for a company that owes more than it owns. */
function returnOnEquity(company: Company): number | null {
	return company.netIncome !== null && company.equity !== null && company.equity > 0
		? company.netIncome / company.equity
		: null;
}

export interface RankedIndustry {
	rank: number;
	industry: string;
	/** Return of all its companies together, weighted by size, from a year ago to a month ago. */
	momentum: number;
	marketCap: number;
	companies: number;
	/** The largest companies, largest first. */
	largest: { ticker: string; name: string; marketCap: number }[];
}

/** The `count` largest industries, strongest momentum first. */
export function rankIndustries(
	companies: Company[],
	options: { count: number; members: number; exclude: string }
): RankedIndustry[] {
	const groups = Map.groupBy(companies, (c) => c.industry);
	groups.delete(options.exclude);
	return [...groups]
		.map(([industry, members]) => {
			let monthAgo = 0;
			let yearAgo = 0;
			for (const c of members) {
				if (c.closeMonthAgo === null || c.closeYearAgo === null) continue;
				monthAgo += (c.marketCap * c.closeMonthAgo) / c.close;
				yearAgo += (c.marketCap * c.closeYearAgo) / c.close;
			}
			return {
				industry,
				momentum: yearAgo > 0 ? monthAgo / yearAgo - 1 : null,
				marketCap: members.reduce((sum, c) => sum + c.marketCap, 0),
				companies: members.length,
				largest: members
					.toSorted((a, b) => b.marketCap - a.marketCap)
					.slice(0, options.members)
					.map(({ ticker, name, marketCap }) => ({ ticker, name, marketCap }))
			};
		})
		.filter((g): g is typeof g & { momentum: number } => g.momentum !== null)
		.sort((a, b) => b.marketCap - a.marketCap)
		.slice(0, options.count)
		.sort((a, b) => b.momentum - a.momentum)
		.map((g, i) => ({ rank: i + 1, ...g }));
}

export interface ScreenOptions {
	/** Only the this many largest companies; ranks below are among them. */
	withinLargest: number;
	industry?: string;
	/** Only this fraction of the companies with the highest return on equity, such as 0.2. */
	mostProfitable?: number;
	sortBy: 'size' | 'profitability' | 'momentum';
	limit: number;
}

export interface ScreenedCompany extends Company {
	sizeRank: number;
	momentum: number | null;
	returnOnEquity: number | null;
	/** Place by return on equity among the companies that have one. */
	profitabilityRank: number | null;
}

/** Companies that pass the filters, with their places among the largest ones. */
export function screenCompanies(
	companies: Company[],
	options: ScreenOptions
): { matches: number; companies: ScreenedCompany[] } {
	const universe = companies
		.toSorted((a, b) => b.marketCap - a.marketCap)
		.slice(0, options.withinLargest)
		.map((c, i) => ({
			...c,
			sizeRank: i + 1,
			momentum: momentum(c),
			returnOnEquity: returnOnEquity(c)
		}));
	const byProfit = universe
		.filter((c) => c.returnOnEquity !== null)
		.sort((a, b) => b.returnOnEquity! - a.returnOnEquity!);
	const profitabilityRank = new Map(byProfit.map((c, i) => [c.ticker, i + 1]));
	const profitable = options.mostProfitable
		? new Set(
				byProfit.slice(0, Math.round(universe.length * options.mostProfitable)).map((c) => c.ticker)
			)
		: null;

	const key = {
		size: (c: ScreenedCompany) => c.marketCap,
		profitability: (c: ScreenedCompany) => c.returnOnEquity,
		momentum: (c: ScreenedCompany) => c.momentum
	}[options.sortBy];
	const matches = universe
		.map((c) => ({ ...c, profitabilityRank: profitabilityRank.get(c.ticker) ?? null }))
		.filter(
			(c) =>
				key(c) !== null &&
				(!options.industry || c.industry === options.industry) &&
				(!profitable || profitable.has(c.ticker))
		)
		.sort((a, b) => key(b)! - key(a)!);
	return { matches: matches.length, companies: matches.slice(0, options.limit) };
}
