/** Everything the background work depends on, for the status page. */
import { asc, count, gte, max, sql, sum } from 'drizzle-orm';
import { claudeConnection } from '../agent/claude';
import { db } from '../db';
import { marketClosures, marketSessions, runs } from '../db/schema';
import { refreshStatus } from '../jobs/refresh';
import { loadProgress } from '../jobs/runs';
import { closeAt, effectiveDateFor, newYorkDate } from '../market/calendar';

const REVIEW_DAYS = 30;
const DAY_MS = 86_400_000;

export async function getStatus(now = new Date()) {
	const since = new Date(now.getTime() - REVIEW_DAYS * DAY_MS);
	const [progress, [prices], [reviews], closures] = await Promise.all([
		loadProgress(),
		db.select({ session: max(marketSessions.date) }).from(marketSessions),
		db
			.select({
				done: count(sql`case when ${runs.status} = 'done' then 1 end`),
				failed: count(sql`case when ${runs.status} = 'failed' then 1 end`),
				costUsd: sum(runs.costUsd).mapWith(Number)
			})
			.from(runs)
			.where(gte(runs.startedAt, since)),
		db
			.select()
			.from(marketClosures)
			.where(gte(marketClosures.date, newYorkDate(now)))
			.orderBy(asc(marketClosures.date))
	]);
	return {
		claude: claudeConnection(),
		progress,
		prices: {
			session: prices.session,
			checkedAt: refreshStatus.finishedAt,
			error: refreshStatus.error
		},
		reviews: {
			days: REVIEW_DAYS,
			done: reviews.done,
			failed: reviews.failed,
			costUsd: reviews.costUsd ?? 0
		},
		nextClose: closeAt(effectiveDateFor(now)),
		closures: closures.map(({ date, name, closesAt }) => ({
			date,
			name,
			closesAt: closesAt ? closeAt(date) : null
		}))
	};
}
