/**
 * Brings the market data up to date: the exchange calendar, closing prices and corporate actions
 * one session at a time and in order, the list of tickers, a year of daily bars of every U.S.
 * ticker, and company data. Marks rebalances executed once their close has prices. Idempotent.
 */
import { and, eq, inArray, lt, lte, max, min, sql } from 'drizzle-orm';
import { db, type Tx } from '../db';
import {
	corporateActions,
	dailyBars,
	marketSessions,
	priceBars,
	rebalancePositions,
	rebalances,
	tickers
} from '../db/schema';
import { addDays, closeAt, lastCompletedSession, tradingDaysBetween } from '../market/calendar';
import { BENCHMARK } from '../market/history';
import {
	fetchDividends,
	fetchGroupedBars,
	fetchSplits,
	fetchTickerList,
	type DailyBar
} from '../massive/client';
import { recordClosure, syncCalendar } from './calendar';
import { syncCompanies, syncFigures } from './companies';

/** Massive's daily bars settle shortly after the close. */
const SETTLE_MS = 30 * 60_000;
/** A session still without data this long after its close did not take place. */
const CLOSURE_MS = 36 * 3_600_000;
/** Rows per insert statement, well below PostgreSQL's parameter limit. */
const CHUNK = 1000;
/** Sessions of daily bars kept for price history and rankings: a year plus a margin. */
export const HISTORY_SESSIONS = 260;
/** Time the long loads may take per refresh, so that they do not hold up the next close. */
const LOAD_MS = 8 * 60_000;

/** The outcome of the latest refresh, for the status page. */
export const refreshStatus: { finishedAt: Date | null; error: string | null } = {
	finishedAt: null,
	error: null
};

let running: Promise<boolean> | null = null;

/** Resolves to true if the long loads used up their time, so that they should go on at once. */
export function refreshMarketData(now = new Date()): Promise<boolean> {
	running ??= refresh(now).finally(() => {
		running = null;
	});
	return running;
}

async function refresh(now: Date): Promise<boolean> {
	refreshStatus.error = null;
	const deadline = Date.now() + LOAD_MS;
	// Each step is worth doing even if another one fails, and all of them run again next time.
	for (const step of [
		syncCalendar,
		fetchMissingSessions,
		markExecuted,
		syncTickers,
		backfillHistory,
		// Before the slow load of companies, which can use up the time.
		syncFigures,
		syncCompanies
	]) {
		try {
			await step(now, deadline);
		} catch (error) {
			refreshStatus.error ??= (error as Error).message;
			console.error(`[refresh] ${step.name} failed:`, error);
		}
	}
	refreshStatus.finishedAt = new Date();
	return Date.now() > deadline;
}

async function fetchMissingSessions(now: Date): Promise<void> {
	const last = lastCompletedSession(now);
	const [{ first }] = await db.select({ first: min(rebalances.effectiveDate) }).from(rebalances);
	const fetched = new Set(
		(await db.select({ date: marketSessions.date }).from(marketSessions)).map((s) => s.date)
	);

	for (const date of tradingDaysBetween(first && first < last ? first : last, last)) {
		if (fetched.has(date)) continue;
		const sinceClose = now.getTime() - closeAt(date).getTime();
		if (sinceClose < SETTLE_MS) break;
		const bars = await fetchGroupedBars(date);
		if (bars?.size) {
			await storeSession(date, bars);
		} else if (bars && sinceClose >= CLOSURE_MS) {
			await recordClosure(date);
		} else {
			break; // Not published yet, and sessions must be stored in order.
		}
	}
}

async function insertDailyBars(tx: Tx, date: string, bars: Map<string, DailyBar>): Promise<void> {
	const rows = [...bars].map(([ticker, bar]) => ({ ticker, date, ...bar }));
	for (let i = 0; i < rows.length; i += CHUNK) {
		await tx
			.insert(dailyBars)
			.values(rows.slice(i, i + CHUNK))
			.onConflictDoNothing();
	}
}

/** A bar from before a split, in post-split shares (`ratio` new shares per old share). */
function rescale(bar: DailyBar, ratio: number): DailyBar {
	return {
		open: bar.open / ratio,
		high: bar.high / ratio,
		low: bar.low / ratio,
		close: bar.close / ratio,
		volume: bar.volume * ratio
	};
}

/** Rescales a ticker's earlier daily bars for a split that takes effect before the open of `date`. */
async function rescaleHistory(tx: Tx, ticker: string, date: string, ratio: number): Promise<void> {
	await tx
		.update(dailyBars)
		.set({
			open: sql`${dailyBars.open} / ${ratio}`,
			high: sql`${dailyBars.high} / ${ratio}`,
			low: sql`${dailyBars.low} / ${ratio}`,
			close: sql`${dailyBars.close} / ${ratio}`,
			volume: sql`${dailyBars.volume} * ${ratio}`
		})
		.where(and(eq(dailyBars.ticker, ticker), lt(dailyBars.date, date)));
}

/** Tickers whose closes and corporate actions are kept for good: the benchmark and every position. */
async function trackedTickers(date: string): Promise<Set<string>> {
	const rows = await db
		.selectDistinct({ ticker: rebalancePositions.ticker })
		.from(rebalancePositions)
		.innerJoin(rebalances, eq(rebalances.id, rebalancePositions.rebalanceId))
		.where(lte(rebalances.effectiveDate, date));
	return new Set([BENCHMARK, ...rows.map((r) => r.ticker)]);
}

async function storeSession(date: string, bars: Map<string, DailyBar>): Promise<void> {
	const tracked = await trackedTickers(date);
	const splits = await fetchSplits(date);
	const dividends = await fetchDividends(date);

	const closes = [...tracked].flatMap((ticker) => {
		const close = bars.get(ticker)?.close;
		return close === undefined ? [] : [{ ticker, date, close }];
	});
	const splitByTicker = new Map<string, { splitFrom: number; splitTo: number }>();
	for (const s of splits) {
		const prior = splitByTicker.get(s.ticker) ?? { splitFrom: 1, splitTo: 1 };
		splitByTicker.set(s.ticker, {
			splitFrom: prior.splitFrom * s.splitFrom,
			splitTo: prior.splitTo * s.splitTo
		});
	}
	const cashByTicker = new Map<string, number>();
	for (const d of dividends) {
		cashByTicker.set(d.ticker, (cashByTicker.get(d.ticker) ?? 0) + d.cashAmount);
	}
	const actions = [
		...[...splitByTicker].map(([ticker, split]) => ({
			ticker,
			date,
			kind: 'split' as const,
			...split
		})),
		...[...cashByTicker].map(([ticker, cashAmount]) => ({
			ticker,
			date,
			kind: 'dividend' as const,
			cashAmount
		}))
	].filter((a) => tracked.has(a.ticker));

	await db.transaction(async (tx) => {
		if (closes.length) await tx.insert(priceBars).values(closes).onConflictDoNothing();
		if (actions.length) await tx.insert(corporateActions).values(actions).onConflictDoNothing();
		for (const [ticker, split] of splitByTicker) {
			await rescaleHistory(tx, ticker, date, split.splitTo / split.splitFrom);
		}
		await insertDailyBars(tx, date, bars);
		await tx.insert(marketSessions).values({ date }).onConflictDoNothing();
	});
	console.info(`[refresh] stored ${date}: ${closes.length} closes, ${actions.length} actions`);
}

async function markExecuted(now: Date): Promise<void> {
	const priced = db.select({ date: marketSessions.date }).from(marketSessions);
	await db
		.update(rebalances)
		.set({ status: 'executed', executedAt: now })
		.where(and(eq(rebalances.status, 'pending'), inArray(rebalances.effectiveDate, priced)));
}

/** Mirrors the list of active U.S.-listed stocks and ETFs once after each close. */
async function syncTickers(now: Date): Promise<void> {
	const [{ syncedAt }] = await db.select({ syncedAt: max(tickers.syncedAt) }).from(tickers);
	if (syncedAt && syncedAt >= closeAt(lastCompletedSession(now))) return;

	const listed = await fetchTickerList();
	if (!listed.length) return;
	await db.transaction(async (tx) => {
		for (let i = 0; i < listed.length; i += CHUNK) {
			await tx
				.insert(tickers)
				.values(listed.slice(i, i + CHUNK).map((t) => ({ ...t, syncedAt: now })))
				.onConflictDoUpdate({
					target: tickers.ticker,
					set: { name: sql`excluded.name`, type: sql`excluded.type`, syncedAt: now }
				});
		}
		await tx.delete(tickers).where(lt(tickers.syncedAt, now));
	});
	console.info(`[refresh] synced ${listed.length} listed tickers`);
}

/**
 * Fills the daily-bar history to the last HISTORY_SESSIONS sessions, newest first, and drops older
 * bars. Backfilled sessions are rescaled here for the splits through the latest stored session;
 * storeSession rescales every stored bar for later splits.
 */
async function backfillHistory(_now: Date, deadline: number): Promise<void> {
	const [{ latest }] = await db.select({ latest: max(marketSessions.date) }).from(marketSessions);
	if (!latest) return;
	const sessions = tradingDaysBetween(addDays(latest, -400), latest).slice(-HISTORY_SESSIONS);
	await db.delete(dailyBars).where(lt(dailyBars.date, sessions[0]));

	const stored = await db.execute<{ date: string }>(sql`
		select d::text as date from unnest(${`{${sessions.join(',')}}`}::date[]) as d
		where exists (select 1 from ${dailyBars} where ${dailyBars.date} = d)`);
	const have = new Set(stored.map((r) => r.date));
	const missing = sessions.filter((d) => !have.has(d)).reverse();
	if (!missing.length) return;

	const splits = await fetchSplits(addDays(sessions[0], 1), latest);
	let done = 0;
	for (const date of missing) {
		if (Date.now() > deadline) break;
		const bars = await fetchGroupedBars(date);
		if (bars === null) break;
		if (!bars.size) {
			await recordClosure(date);
			continue;
		}
		for (const split of splits) {
			const bar = split.date > date ? bars.get(split.ticker) : undefined;
			if (bar) bars.set(split.ticker, rescale(bar, split.splitTo / split.splitFrom));
		}
		await db.transaction((tx) => insertDailyBars(tx, date, bars));
		done++;
	}
	console.info(`[refresh] price history: fetched ${done}, ${missing.length - done} still missing`);
}
