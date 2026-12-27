/** Size, industry, and reported figures of the most traded companies. */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db';
import { companies, dailyBars, tickers } from '../db/schema';
import { BENCHMARK, LIQUIDITY_SESSIONS } from '../market/history';
import { fetchCompany } from '../massive/client';
import { fetchFacts } from '../sec/client';
import { annualResult, recentFigures } from '../sec/figures';

/** The most traded common stocks; they include nearly all of the 500 largest companies. */
const TRACKED = 1000;
const RENEW_DAYS = 30;
/** New quarterly results should show up soon, and the SEC answers quickly. */
const RENEW_FIGURES_DAYS = 7;
const DAY_MS = 86_400_000;
/** Failed requests in a row after which the SEC counts as unavailable. */
const MAX_FAILURES = 3;

/** Tracked tickers, most traded first, with the times their data is due to be fetched. */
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
		.select({
			ticker: traded.ticker,
			cik: companies.cik,
			refreshAfter: companies.refreshAfter,
			figuresRefreshAfter: companies.figuresRefreshAfter
		})
		.from(traded)
		.leftJoin(companies, eq(companies.ticker, traded.ticker))
		.orderBy(desc(traded.dollarVolume));
	return { latest: sessions[0].date, tracked };
}

/** How many of the tracked companies have been fetched at least once. */
export async function companyCoverage(): Promise<{ loaded: number; tracked: number }> {
	const { tracked } = await trackedCompanies();
	const loaded = tracked.filter((c) => c.refreshAfter && (c.figuresRefreshAfter || !c.cik));
	return { loaded: loaded.length, tracked: tracked.length };
}

/** Size and industry from Massive, renewed once a month. */
export async function syncCompanies(now: Date, deadline: number): Promise<void> {
	const { latest, tracked } = await trackedCompanies();
	const due = tracked.filter((c) => !c.refreshAfter || c.refreshAfter <= now);
	if (!latest || !due.length) return;

	let done = 0;
	for (const { ticker } of due) {
		if (Date.now() > deadline) break;
		const details = await fetchCompany(ticker);
		const row = {
			cik: details?.cik ?? null,
			sic: details?.sic ?? null,
			marketCap: details?.marketCap ?? null,
			pricedOn: latest,
			refreshAfter: new Date(now.getTime() + RENEW_DAYS * DAY_MS)
		};
		await db
			.insert(companies)
			.values({ ticker, ...row })
			.onConflictDoUpdate({ target: companies.ticker, set: row });
		done++;
	}
	console.info(`[refresh] companies: fetched ${done}, ${due.length - done} still due`);
}

/** Reported figures from the SEC of the companies Massive's part is there for, renewed weekly. */
export async function syncFigures(now: Date, deadline: number): Promise<void> {
	const { tracked } = await trackedCompanies();
	const due = tracked.filter(
		(c) => c.cik && (!c.figuresRefreshAfter || c.figuresRefreshAfter <= now)
	);
	if (!due.length) return;

	let done = 0;
	let failures = 0;
	for (const { ticker, cik } of due) {
		if (Date.now() > deadline) break;
		let figures = {};
		let days = RENEW_FIGURES_DAYS;
		try {
			const facts = await fetchFacts(cik!);
			if (facts) figures = { ...annualResult(facts), recent: recentFigures(facts) };
			failures = 0;
		} catch (error) {
			if (++failures === MAX_FAILURES) throw error;
			console.warn(`[refresh] no figures for ${ticker}: ${(error as Error).message}`);
			days = 1;
		}
		await db
			.update(companies)
			.set({ ...figures, figuresRefreshAfter: new Date(now.getTime() + days * DAY_MS) })
			.where(eq(companies.ticker, ticker));
		done++;
	}
	console.info(`[refresh] figures: fetched ${done}, ${due.length - done} still due`);
}
