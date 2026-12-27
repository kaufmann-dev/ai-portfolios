import { eq, inArray } from 'drizzle-orm';
import { db } from '../db';
import { strategies, strategyVersions } from '../db/schema';
import {
	lastOfWeeks,
	measurePhases,
	summarizeOutcomes,
	type Outcome
} from '../portfolio/evaluation';
import type { Side } from '../portfolio/types';
import { viewPortfolio, type Portfolio } from './portfolios';
import { listRuns } from './runs';

function bySide<T extends { side: Side }>(positions: T[], outcome: (position: T) => Outcome) {
	const summarize = (list: T[]) => summarizeOutcomes(list.map(outcome));
	return {
		all: summarize(positions),
		long: summarize(positions.filter((p) => p.side === 'long')),
		short: summarize(positions.filter((p) => p.side === 'short'))
	};
}

/** How a portfolio did against the S&P 500: overall, by position, and by strategy and model. */
export async function evaluatePortfolio(portfolio: Portfolio) {
	const [view, allRuns] = await Promise.all([viewPortfolio(portfolio), listRuns(portfolio.id)]);
	const series = view.series.map(({ date, index }, i) => ({
		date,
		index,
		marketIndex: view.benchmark?.index[i] ?? null
	}));

	const decided = allRuns
		.flatMap((r) => (r.status === 'done' && r.session ? [{ ...r, session: r.session }] : []))
		.reverse();
	const versionIds = [...new Set(decided.flatMap((r) => r.strategyVersionId ?? []))];
	const versions = versionIds.length
		? await db
				.select({
					id: strategyVersions.id,
					name: strategies.name,
					version: strategyVersions.version
				})
				.from(strategyVersions)
				.innerJoin(strategies, eq(strategies.id, strategyVersions.strategyId))
				.where(inArray(strategyVersions.id, versionIds))
		: [];

	return {
		view,
		phases: measurePhases(
			decided,
			(r) => `${r.strategyVersionId} ${r.model} ${r.effort}`,
			series
		).map((phase) => {
			const [{ strategyVersionId, model, effort }] = phase.reviews;
			return {
				...phase,
				/** Null if the strategy was deleted. */
				strategy: versions.find((v) => v.id === strategyVersionId) ?? null,
				model,
				effort
			};
		}),
		open: bySide(view.holdings, (h) => ({ return: h.unrealizedPct, excess: h.excess })),
		closed: bySide(view.closed, (c) => ({ return: c.realizedPct, excess: c.excess })),
		reviews: {
			traded: decided.filter((r) => r.decision === 'rebalance').length,
			kept: decided.filter((r) => r.decision === 'keep').length,
			failed: allRuns.filter((r) => r.status === 'failed').length,
			costUsd: allRuns.reduce((sum, r) => sum + r.costUsd, 0)
		},
		weekly: lastOfWeeks(series)
	};
}
