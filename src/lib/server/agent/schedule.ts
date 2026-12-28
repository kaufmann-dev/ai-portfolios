/** Pure rules for when a portfolio is reviewed. Dates are trading sessions, `YYYY-MM-DD`. */
import type { Cadence } from '#lib/schemas.js';
import {
	addDays,
	closeAt,
	effectiveDateFor,
	lastCompletedSession,
	nextTradingDay,
	previousTradingDay
} from '../market/calendar';

/** A run needs time to finish before the close it fills at. */
const LEAD_MS = 45 * 60_000;
/** Scheduled runs start this long before the close: after the day's news, with time for retries. */
const START_MS = 3 * 3_600_000;

/** The Monday on or before a date. */
function monday(date: string): string {
	return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** The latest Monday up to a date that begins a week, or that is the first one of a month. */
function periodStart(date: string, cadence: Cadence): string {
	if (cadence !== 'monthly') return monday(date);
	const first = monday(`${date.slice(0, 7)}-07`);
	return first <= date ? first : monday(`${addDays(`${date.slice(0, 7)}-01`, -1).slice(0, 7)}-07`);
}

/**
 * The latest session up to `session` that ends its day, week, or month. A month runs from its first
 * Monday to the next one's, so that monthly reviews also fall on a Monday.
 */
export function periodEnd(session: string, cadence: Cadence): string {
	if (cadence === 'daily') return session;
	const start = periodStart(session, cadence);
	return periodStart(nextTradingDay(session), cadence) === start
		? previousTradingDay(start)
		: session;
}

/** The latest sessions a portfolio was reviewed after, by outcome. */
export interface LastReviews {
	done: string | null;
	failed: string | null;
}

/**
 * Whether a portfolio should be reviewed after the closes of `session`: once per period, on its
 * last session, or as soon as possible if that was missed, and always for a new portfolio. A run
 * that failed for good is repeated after the next session.
 */
export function isDue(cadence: Cadence, session: string, last: LastReviews): boolean {
	if (last.failed !== null && last.failed >= session) return false;
	return last.done === null || last.done < periodEnd(session, cadence);
}

/** The session after whose close the next review follows: `session` itself if one is due. */
export function nextReview(cadence: Cadence, session: string, last: LastReviews): string {
	if (isDue(cadence, session, last)) return session;
	let next = nextTradingDay(session);
	if (last.done === null || last.done < periodEnd(session, cadence)) return next;
	while (periodEnd(next, cadence) !== next) next = nextTradingDay(next);
	return next;
}

/** Whether scheduled runs may start, for the close at which orders sent now would fill. */
export function isReviewTime(now: Date): boolean {
	return closeAt(effectiveDateFor(now)).getTime() - now.getTime() <= START_MS;
}

/**
 * Whether a run may start now: the closes of the last completed session are stored, and there is
 * enough time until the next close, at which its orders fill.
 */
export function canStart(now: Date, storedSession: string | null): boolean {
	return (
		storedSession !== null &&
		storedSession >= lastCompletedSession(now) &&
		closeAt(effectiveDateFor(now)).getTime() - now.getTime() >= LEAD_MS
	);
}
