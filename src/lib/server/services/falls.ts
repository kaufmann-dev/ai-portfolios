import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { db } from '../db';
import { dailyBars } from '../db/schema';
import { addDays, closeAt, effectiveDateFor } from '../market/calendar';
import { FALL_SESSIONS, measureFalls, USUAL_SESSIONS, type Fall } from '../market/falls';
import { BENCHMARK } from '../market/history';
import { OTHER_INDUSTRY } from '../market/industries';
import type { Company } from '../market/ranking';
import { fetchAnnouncements, type Announcement } from '../sec/client';
import { loadCompanies } from './companies';

/** The price of cheaper shares moves in steps too coarse to compare. */
const MIN_PRICE = 5;
/** The item of Form 8-K under which a company publishes its results. */
const RESULTS_ITEM = '2.02';
/** A company without results in this many days does not publish them on Form 8-K. */
const RESULTS_DAYS = 200;
/** Requests to the SEC at the same time. */
const PARALLEL = 5;

export interface FallOptions {
	/** Smallest fall to list, in standard deviations. */
	minSigma: number;
	/** Only this fraction of the companies, those traded least for their size, such as 0.5. */
	leastTraded: number;
	limit: number;
}

export interface FallenCompany extends Fall<Company & { closes: (number | null)[] }> {
	/** The day on which it fell furthest behind its industry. */
	worstDay: string;
	lastResults: Date;
	/** Its other announcements since the day before the fall, latest first. */
	announcements: Announcement[];
}

/**
 * Companies whose shares fell against their industry over the latest sessions although they had not
 * published results, deepest fall first.
 */
export async function screenFalls(
	options: FallOptions
): Promise<{ asOf: string; companies: FallenCompany[] }> {
	const { asOf, companies } = await loadCompanies();
	const sessions = await latestSessions(FALL_SESSIONS + USUAL_SESSIONS + 1);
	const closes = await loadCloses(
		companies.map((c) => c.ticker),
		sessions
	);
	const turnover = (c: Company) => c.dollarVolume / c.marketCap;
	const priced = companies.filter((c) => c.close > MIN_PRICE);
	const eligible = new Set(
		priced
			.toSorted((a, b) => turnover(a) - turnover(b))
			.slice(0, Math.round(priced.length * options.leastTraded))
			.map((c) => c.ticker)
	);
	const falls = measureFalls(
		companies.map((c) => ({ ...c, closes: closes.get(c.ticker)! })),
		OTHER_INDUSTRY
	)
		.filter((f) => f.sigma <= -options.minSigma && eligible.has(f.share.ticker))
		.sort((a, b) => a.sigma - b.sigma);

	/** The last session before the fall. News from then on may be its reason. */
	const before = sessions[sessions.length - 1 - FALL_SESSIONS];
	const found: FallenCompany[] = [];
	for (let i = 0; i < falls.length && found.length < options.limit; i += PARALLEL) {
		const checked = await Promise.all(
			falls.slice(i, i + PARALLEL).map(async (fall) => {
				const announced = await announcementsOf(fall.share.cik, asOf, before);
				return announced && { ...fall, worstDay: sessions[fall.worst.index], ...announced };
			})
		);
		found.push(...checked.filter((c) => c !== null));
	}
	return { asOf, companies: found.slice(0, options.limit) };
}

/** Null if the company published results since `before`, or if nobody can tell. */
async function announcementsOf(
	cik: number | null,
	asOf: string,
	before: string
): Promise<Pick<FallenCompany, 'lastResults' | 'announcements'> | null> {
	if (cik === null) return null;
	const announcements = await fetchAnnouncements(cik, closeAt(addDays(asOf, -RESULTS_DAYS)));
	const results = announcements.find((a) => a.items.includes(RESULTS_ITEM));
	const isRecent = (a: Announcement) => effectiveDateFor(a.at) >= before;
	if (!results || isRecent(results)) return null;
	return { lastResults: results.at, announcements: announcements.filter(isRecent) };
}

/** Dates of the latest sessions with prices, oldest first. */
async function latestSessions(count: number): Promise<string[]> {
	const rows = await db
		.select({ date: dailyBars.date })
		.from(dailyBars)
		.where(eq(dailyBars.ticker, BENCHMARK))
		.orderBy(desc(dailyBars.date))
		.limit(count);
	return rows.map((r) => r.date).reverse();
}

/** Closes of each ticker in the given sessions, null where it did not trade. */
async function loadCloses(
	symbols: string[],
	sessions: string[]
): Promise<Map<string, (number | null)[]>> {
	const rows = await db
		.select({ ticker: dailyBars.ticker, date: dailyBars.date, close: dailyBars.close })
		.from(dailyBars)
		.where(and(gte(dailyBars.date, sessions[0]), inArray(dailyBars.ticker, symbols)));
	const position = new Map(sessions.map((date, i) => [date, i]));
	const closes = new Map(
		symbols.map((ticker) => [ticker, new Array<number | null>(sessions.length).fill(null)])
	);
	for (const { ticker, date, close } of rows) {
		const i = position.get(date);
		if (i !== undefined) closes.get(ticker)![i] = close;
	}
	return closes;
}
