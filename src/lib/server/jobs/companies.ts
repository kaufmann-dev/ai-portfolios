/** Size, industry, and annual results of the most traded companies, renewed once a month each. */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db';
import { companies, dailyBars, tickers } from '../db/schema';
import { BENCHMARK, LIQUIDITY_SESSIONS } from '../market/history';
import { fetchCompany } from '../massive/client';
import { fetchAnnualResult, type AnnualResult } from '../sec/client';

/** The most traded common stocks; they include nearly all of the 500 largest companies. */
const TRACKED = 1000;
const RENEW_DAYS = 30;
const DAY_MS = 86_400_000;

/** Tracked tickers, most traded first, with the time each is due to be fetched. */
async function trackedCompanies() {
	const sessions = await db
		.select({ date: dailyBars.date })
		.from(dailyBars)
		.where(eq(dailyBars.ticker, BENCHMARK))
		.orderBy(desc(dailyBars.date))
		.limit(LIQUIDITY_SESSIONS);
	if (!sessions.length) return { latest: null, tracked: [] };
	const traded = db
		.select({
			ticker: dailyBars.ticker,
			dollarVolume: sql<number>`sum(${dailyBars.close} * ${dailyBars.volume})`.as('dollar_volume')
		})
		.from(dailyBars)
		.innerJoin(tickers, eq(tickers.ticker, dailyBars.ticker))
		.where(and(gte(dailyBars.date, sessions.at(-1)!.date), eq(tickers.type, 'CS')))
		.groupBy(dailyBars.ticker)
		.orderBy(desc(sql`dollar_volume`))
		.limit(TRACKED)
		.as('traded');
	const tracked = await db
		.select({ ticker: traded.ticker, refreshAfter: companies.refreshAfter })
		.from(traded)
		.leftJoin(companies, eq(companies.ticker, traded.ticker))
		.orderBy(desc(traded.dollarVolume));
	return { latest: sessions[0].date, tracked };
}

/** How many of the tracked companies have been fetched at least once. */
export async function companyCoverage(): Promise<{ loaded: number; tracked: number }> {
	const { tracked } = await trackedCompanies();
	return { loaded: tracked.filter((c) => c.refreshAfter).length, tracked: tracked.length };
}

export async function syncCompanies(now: Date, deadline: number): Promise<void> {
	const { latest, tracked } = await trackedCompanies();
	const due = tracked.filter((c) => !c.refreshAfter || c.refreshAfter <= now);
	if (!latest || !due.length) return;

	let done = 0;
	for (const { ticker } of due) {
		if (Date.now() > deadline) break;
		const details = await fetchCompany(ticker);
		let result: AnnualResult | null = null;
		let days = RENEW_DAYS;
		if (details?.cik) {
			try {
				result = await fetchAnnualResult(details.cik);
			} catch (error) {
				console.warn(`[refresh] no annual results for ${ticker}: ${(error as Error).message}`);
				days = 1;
			}
		}
		const row = {
			cik: details?.cik ?? null,
			sic: details?.sic ?? null,
			marketCap: details?.marketCap ?? null,
			pricedOn: latest,
			refreshAfter: new Date(now.getTime() + days * DAY_MS),
			...(result ?? {})
		};
		await db
			.insert(companies)
			.values({ ticker, ...row })
			.onConflictDoUpdate({ target: companies.ticker, set: row });
		done++;
	}
	console.info(`[refresh] companies: fetched ${done}, ${due.length - done} still due`);
}
