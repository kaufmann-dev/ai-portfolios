import { desc, inArray, max } from 'drizzle-orm';
import { db } from '../db';
import { dailyBars, tickers } from '../db/schema';
import { newYorkDate } from '../market/calendar';
import { ServiceError } from './errors';

/** Rejects symbols that are not on the mirrored list of active U.S.-listed stocks and ETFs. */
export async function assertListed(symbols: string[]): Promise<void> {
	if (!symbols.length) return;
	const [{ syncedAt }] = await db.select({ syncedAt: max(tickers.syncedAt) }).from(tickers);
	if (!syncedAt) throw new ServiceError('The ticker list is still loading. Try again later.', 503);
	const known = await db
		.select({ ticker: tickers.ticker })
		.from(tickers)
		.where(inArray(tickers.ticker, symbols));
	const listed = new Set(known.map((t) => t.ticker));
	const unknown = symbols.filter((s) => !listed.has(s));
	if (unknown.length) {
		throw new ServiceError(
			`Not active U.S.-listed stocks or ETFs as of ${newYorkDate(syncedAt)}: ${unknown.join(', ')}.`
		);
	}
}

/** Names of the given tickers; unknown ones are left out. */
export async function tickerNames(symbols: string[]): Promise<Map<string, string>> {
	if (!symbols.length) return new Map();
	const rows = await db
		.select({ ticker: tickers.ticker, name: tickers.name })
		.from(tickers)
		.where(inArray(tickers.ticker, symbols));
	return new Map(rows.map((t) => [t.ticker, t.name]));
}

/** Latest stored close of each ticker; tickers without one are left out. */
export async function latestCloses(symbols: string[]): Promise<Map<string, number>> {
	if (!symbols.length) return new Map();
	const rows = await db
		.selectDistinctOn([dailyBars.ticker], { ticker: dailyBars.ticker, close: dailyBars.close })
		.from(dailyBars)
		.where(inArray(dailyBars.ticker, symbols))
		.orderBy(dailyBars.ticker, desc(dailyBars.date));
	return new Map(rows.map((r) => [r.ticker, r.close]));
}
