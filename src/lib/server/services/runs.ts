import { and, desc, eq, inArray } from 'drizzle-orm';
import type { ReviewState } from '#lib/runs.js';
import { db } from '../db';
import { runs, strategies, strategyVersions } from '../db/schema';
import { holdup, nextReviews } from '../jobs/runs';
import { ServiceError } from './errors';
import type { Portfolio } from './portfolios';

/** A review without the long texts that only its own page shows. */
export type RunSummary = Omit<typeof runs.$inferSelect, 'prompt' | 'steps'>;

const summary = { prompt: false, steps: false } as const;

/** Every review of a portfolio, latest first. */
export function listRuns(portfolioId: number): Promise<RunSummary[]> {
	return db.query.runs.findMany({
		columns: summary,
		where: eq(runs.portfolioId, portfolioId),
		orderBy: desc(runs.id)
	});
}

/** One review with the strategy text it followed, unless that strategy was deleted since. */
export async function getRun(portfolioId: number, id: number) {
	const [found] = await db
		.select({
			run: runs,
			strategy: { slug: strategies.slug, name: strategies.name, version: strategyVersions.version }
		})
		.from(runs)
		.leftJoin(strategyVersions, eq(strategyVersions.id, runs.strategyVersionId))
		.leftJoin(strategies, eq(strategies.id, strategyVersions.strategyId))
		.where(and(eq(runs.id, id), eq(runs.portfolioId, portfolioId)));
	if (!found) throw new ServiceError('This review does not exist.', 404);
	return found;
}

/** Where every portfolio stands with its reviews, by portfolio id. */
export async function reviewStates(now = new Date()): Promise<(id: number) => ReviewState> {
	const [open, next, blocked] = await Promise.all([
		db.query.runs.findMany({
			columns: summary,
			where: inArray(runs.status, ['queued', 'running'])
		}),
		nextReviews(now),
		holdup(now)
	]);
	const busy = open.some((r) => r.status === 'running');
	const start = blocked ?? (busy ? { kind: 'turn' as const } : null);
	return (id) => {
		const run = open.find((r) => r.portfolioId === id);
		if (run?.status === 'running') return { kind: 'running', id: run.id };
		if (run) {
			const pause = run.error && run.notBefore > now;
			return {
				kind: 'waiting',
				id: run.id,
				for: pause ? { kind: 'retry', at: run.notBefore, error: run.error! } : start
			};
		}
		const on = next.get(id);
		if (on === undefined) return { kind: 'paused' };
		return on === null ? { kind: 'waiting', id: null, for: start } : { kind: 'scheduled', on };
	};
}

/** Queues a review, or lets one that waits for its next attempt start at once. */
export async function requestRun(portfolio: Portfolio): Promise<void> {
	const [open] = await db
		.select({ id: runs.id, status: runs.status })
		.from(runs)
		.where(and(eq(runs.portfolioId, portfolio.id), inArray(runs.status, ['queued', 'running'])));
	if (open?.status === 'running') throw new ServiceError('A review is already running.', 409);
	if (open) {
		await db
			.update(runs)
			.set({ notBefore: new Date(), attempts: 0 })
			.where(and(eq(runs.id, open.id), eq(runs.status, 'queued')));
	} else {
		await db
			.insert(runs)
			.values({
				portfolioId: portfolio.id,
				trigger: 'manual',
				model: portfolio.model,
				effort: portfolio.effort
			})
			.onConflictDoNothing();
	}
}
