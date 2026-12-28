/** Queues reviews when they are due and works through them, one at a time. */
import { and, asc, desc, eq, inArray, isNotNull, lte, max, ne, sql } from 'drizzle-orm';
import type { Wait } from '#lib/runs.js';
import { db } from '../db';
import { dailyBars, marketSessions, portfolios, runs, strategies } from '../db/schema';
import { claudeConnection, ClaudeError, runClaude } from '../agent/claude';
import { reviewPrompt, SYSTEM_PROMPT } from '../agent/prompt';
import { canStart, isDue, isReviewTime, nextReview } from '../agent/schedule';
import { describeStep, reviewTools } from '../agent/tools';
import { effectiveDateFor, lastCompletedSession, nextTradingDay } from '../market/calendar';
import { BENCHMARK, YEAR_SESSIONS } from '../market/history';
import { viewPortfolio } from '../services/portfolios';
import { getStrategyById } from '../services/strategies';
import { companyCoverage } from './companies';

type Run = typeof runs.$inferSelect;

/** Pauses before the second and later attempts. After the last one the run has failed. */
const PAUSES_MIN = [5, 15, 30, 60, 120];
/** Part of the companies that must be loaded before their ranking means anything. */
const COVERAGE = 0.9;

const SHUTDOWN = 'shutdown';

let current: { id: number; portfolioId: number; abort: AbortController } | null = null;

/** Latest session with stored closing prices. */
async function latestSession(): Promise<string | null> {
	const [{ session }] = await db.select({ session: max(marketSessions.date) }).from(marketSessions);
	return session;
}

/** How far the first load of market data has come. Reviews wait until there is enough of it. */
export async function loadProgress() {
	const [sessions, coverage] = await Promise.all([
		db.$count(dailyBars, eq(dailyBars.ticker, BENCHMARK)),
		companyCoverage()
	]);
	return {
		// More are kept than reviews need.
		sessions: Math.min(sessions, YEAR_SESSIONS + 1),
		sessionsNeeded: YEAR_SESSIONS + 1,
		companies: coverage.loaded,
		companiesTracked: coverage.tracked,
		complete:
			sessions > YEAR_SESSIONS &&
			coverage.tracked > 0 &&
			coverage.loaded >= coverage.tracked * COVERAGE
	};
}

let loaded = false;

async function isLoaded(): Promise<boolean> {
	return (loaded ||= (await loadProgress()).complete);
}

/** What keeps every waiting review from starting. */
export async function holdup(now = new Date()): Promise<Wait | null> {
	if (!claudeConnection()) return { kind: 'claude' };
	const session = await latestSession();
	if (!canStart(now, session)) {
		const completed = lastCompletedSession(now);
		return {
			kind: 'prices',
			date: session && session >= completed ? effectiveDateFor(now) : completed
		};
	}
	return (await isLoaded()) ? null : { kind: 'loading' };
}

/** Settles reviews that a stopped or crashed process left behind: decided ones count, others repeat. */
export async function recoverRuns(): Promise<void> {
	const now = new Date();
	const abandoned = and(eq(runs.status, 'running'), ne(runs.id, current?.id ?? 0));
	await db
		.update(runs)
		.set({ status: 'done', finishedAt: now })
		.where(and(abandoned, isNotNull(runs.decision)));
	await db
		.update(runs)
		.set({ status: 'queued', notBefore: now, error: 'The app was restarted.' })
		.where(abandoned);
}

let advancing: Promise<void> | null = null;

/** Queues what is due and starts the next review, unless one is running. */
export function advanceRuns(now = new Date()): Promise<void> {
	// Calls at the same moment share one pass, so that no review starts twice.
	advancing ??= advance(now).finally(() => (advancing = null));
	return advancing;
}

async function advance(now: Date): Promise<void> {
	if (current || !claudeConnection()) return;
	const session = await latestSession();
	if (!session || !canStart(now, session)) return;
	await queueDue(session, now);
	const [next] = await db
		.select()
		.from(runs)
		.where(and(eq(runs.status, 'queued'), lte(runs.notBefore, now)))
		.orderBy(asc(runs.notBefore))
		.limit(1);
	if (!next || !(await isLoaded())) return;
	current = { id: next.id, portfolioId: next.portfolioId, abort: new AbortController() };
	const { signal } = current.abort;
	void execute(next, session, signal)
		.catch((error) => console.error(`[runs] run ${next.id} could not be recorded:`, error))
		.finally(() => {
			current = null;
			void advanceRuns().catch((error) => console.error('[runs]', error));
		});
}

/** What decides about the next review of every portfolio that has scheduled ones. */
function scheduledPortfolios() {
	return db
		.select({
			id: portfolios.id,
			model: portfolios.model,
			effort: portfolios.effort,
			cadence: strategies.cadence,
			done: sql<string | null>`max(${runs.session}) filter (where ${runs.status} = 'done')`,
			failed: sql<
				string | null
			>`max(${runs.session}) filter (where ${runs.status} in ('failed', 'stopped'))`,
			open: sql<boolean>`bool_or(${runs.status} in ('queued', 'running')) is true`
		})
		.from(portfolios)
		.innerJoin(strategies, eq(strategies.id, portfolios.strategyId))
		.leftJoin(runs, eq(runs.portfolioId, portfolios.id))
		.where(eq(portfolios.active, true))
		.groupBy(portfolios.id, strategies.id);
}

async function queueDue(session: string, now: Date): Promise<void> {
	if (!isReviewTime(now)) return;
	for (const { id, model, effort, cadence, open, ...last } of await scheduledPortfolios()) {
		if (open || !isDue(cadence, session, last)) continue;
		await db
			.insert(runs)
			.values({ portfolioId: id, trigger: 'schedule', model, effort, notBefore: now })
			.onConflictDoNothing();
	}
}

/**
 * The day on which each portfolio is reviewed next, by portfolio id: null if a review is due
 * now, and missing for a portfolio without scheduled reviews.
 */
export async function nextReviews(now: Date): Promise<Map<number, string | null>> {
	const session = (await latestSession()) ?? lastCompletedSession(now);
	return new Map(
		(await scheduledPortfolios()).map(({ id, cadence, ...last }) => {
			const next = nextReview(cadence, session, last);
			if (next !== session) return [id, nextTradingDay(next)];
			return [id, isReviewTime(now) ? null : effectiveDateFor(now)];
		})
	);
}

async function execute(run: Run, session: string, signal: AbortSignal): Promise<void> {
	const now = new Date();
	const running = and(eq(runs.id, run.id), eq(runs.status, 'running'));
	const attempts = run.attempts + 1;
	let decided = false;
	let costUsd = 0;
	try {
		const [portfolio] = await db
			.select()
			.from(portfolios)
			.where(eq(portfolios.id, run.portfolioId));
		if (!portfolio) return; // Deleted since, and the review with it.
		const strategy = await getStrategyById(portfolio.strategyId);
		await db
			.update(runs)
			.set({
				status: 'running',
				session,
				attempts,
				model: portfolio.model,
				effort: portfolio.effort,
				strategyVersionId: strategy.versionId,
				startedAt: now,
				error: null,
				steps: []
			})
			.where(eq(runs.id, run.id));

		const prompt = reviewPrompt({
			now,
			session,
			portfolio,
			strategy,
			view: await viewPortfolio(portfolio, now),
			decisions: await pastDecisions(portfolio.id)
		});
		await db.update(runs).set({ prompt }).where(running);
		console.info(
			`[runs] ${portfolio.slug}: attempt ${attempts} with ${portfolio.model} (${portfolio.effort})`
		);

		costUsd = await runClaude({
			model: portfolio.model,
			effort: portfolio.effort,
			system: SYSTEM_PROMPT,
			prompt,
			server: reviewTools(portfolio, async ({ rebalance, rationale }) => {
				await db
					.update(runs)
					.set({
						decision: rebalance ? 'rebalance' : 'keep',
						rationale,
						rebalanceId: rebalance?.id ?? null
					})
					.where(running);
				decided = true;
			}),
			describe: describeStep,
			onSteps: async (steps) => void (await db.update(runs).set({ steps }).where(running)),
			signal
		});
		if (!decided) throw new ClaudeError('Claude ended without a decision.', true, null, costUsd);
	} catch (error) {
		if (error instanceof ClaudeError) costUsd = error.costUsd;
		if (!decided) {
			// After a shutdown, the next process finds the review still marked as running.
			if (signal.reason !== SHUTDOWN) {
				await recordFailure({ ...run, attempts }, error as Error, costUsd);
			}
			return;
		}
		// The decision counts, even if Claude was cut off afterwards.
	}
	await db
		.update(runs)
		.set({ status: 'done', finishedAt: new Date(), costUsd: run.costUsd + costUsd })
		.where(running);
}

async function recordFailure(run: Run, error: Error, costUsd: number): Promise<void> {
	const claude = error instanceof ClaudeError ? error : null;
	if (!claude) console.error(`[runs] run ${run.id} failed:`, error);
	const pause = PAUSES_MIN[run.attempts - 1];
	const again = (claude?.retry ?? true) && pause !== undefined;
	const total = run.costUsd + costUsd;
	const message = claude?.message ?? 'The review failed inside the app.';
	await db
		.update(runs)
		.set(
			again
				? {
						status: 'queued',
						error: message,
						costUsd: total,
						notBefore: claude?.retryAt ?? new Date(Date.now() + pause * 60_000)
					}
				: { status: 'failed', error: message, costUsd: total, finishedAt: new Date() }
		)
		.where(and(eq(runs.id, run.id), eq(runs.status, 'running')));
}

/** How the latest reviews ended, latest first. */
function pastDecisions(portfolioId: number) {
	return db.query.runs.findMany({
		columns: { session: true, decision: true, rationale: true, rebalanceId: true },
		where: and(eq(runs.portfolioId, portfolioId), eq(runs.status, 'done')),
		orderBy: desc(runs.id),
		limit: 5
	});
}

/**
 * Ends a portfolio's open review for good; one that has already decided counts as done. The next
 * review follows after the next session.
 */
export async function stopReview(portfolioId: number): Promise<void> {
	const session = await latestSession();
	await db
		.update(runs)
		.set({
			status: sql`(case when ${runs.decision} is null then 'stopped' else 'done' end)::run_status`,
			session,
			error: null,
			finishedAt: new Date()
		})
		.where(and(eq(runs.portfolioId, portfolioId), inArray(runs.status, ['queued', 'running'])));
	if (current?.portfolioId === portfolioId) current.abort.abort();
}

/** Ends the running child process when the app shuts down; the next start resumes the review. */
export function abandonRun(): void {
	current?.abort.abort(SHUTDOWN);
}
