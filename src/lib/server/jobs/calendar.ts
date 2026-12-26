/** Keeps the exchange's announced holidays and early closes, in the database and in `calendar.ts`. */
import { and, eq, gt, notInArray, sql } from 'drizzle-orm';
import { db } from '../db';
import { marketClosures, rebalances } from '../db/schema';
import { isTradingDay, newYorkDate, nextTradingDay, setExceptions } from '../market/calendar';
import { fetchMarketClosures } from '../massive/client';

const SYNC_MS = 12 * 3_600_000;

let syncedAt = 0;

/** Applies the stored closures. Must run before anything asks the calendar about a day. */
export async function loadCalendar(): Promise<void> {
	setExceptions(await db.select().from(marketClosures));
}

export async function syncCalendar(now: Date): Promise<void> {
	if (now.getTime() - syncedAt < SYNC_MS) return;
	const closures = await fetchMarketClosures();
	if (!closures.length) return;
	const dates = closures.map((c) => c.date);
	await db.transaction(async (tx) => {
		// Past days are no longer announced but still count.
		await tx
			.delete(marketClosures)
			.where(
				and(gt(marketClosures.date, newYorkDate(now)), notInArray(marketClosures.date, dates))
			);
		await tx
			.insert(marketClosures)
			.values(closures)
			.onConflictDoUpdate({
				target: marketClosures.date,
				set: { name: sql`excluded.name`, closesAt: sql`excluded.closes_at` }
			});
	});
	await loadCalendar();
	await movePendingToTradingDays();
	syncedAt = now.getTime();
}

/** Records a weekday that turned out to have no trading without having been announced. */
export async function recordClosure(date: string): Promise<void> {
	await db
		.insert(marketClosures)
		.values({ date, name: 'Unscheduled closure', closesAt: null })
		.onConflictDoNothing();
	await loadCalendar();
	await movePendingToTradingDays();
	console.warn(`[refresh] no market data for ${date}; treated as a closure`);
}

/** Pending rebalances for a day that is now closed fill at the next session instead. */
async function movePendingToTradingDays(): Promise<void> {
	const pending = await db
		.select({
			id: rebalances.id,
			portfolioId: rebalances.portfolioId,
			effectiveDate: rebalances.effectiveDate
		})
		.from(rebalances)
		.where(eq(rebalances.status, 'pending'));
	for (const { id, portfolioId, effectiveDate } of pending) {
		if (isTradingDay(effectiveDate)) continue;
		const next = nextTradingDay(effectiveDate);
		const newer = pending.some((r) => r.portfolioId === portfolioId && r.effectiveDate === next);
		if (newer) await db.delete(rebalances).where(eq(rebalances.id, id));
		else await db.update(rebalances).set({ effectiveDate: next }).where(eq(rebalances.id, id));
	}
}
