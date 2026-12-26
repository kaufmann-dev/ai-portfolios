import type { ReviewEntry } from '#lib/components/portfolio/review-list.svelte';
import { formatDay, summarizeOrders } from '#lib/format.js';
import { modelWithEffort } from '#lib/models.js';
import { wake } from '#lib/server/jobs/worker.js';
import { failMessage, orErrorPage } from '#lib/server/responses.js';
import {
	cancelPendingRebalance,
	getPortfolio,
	viewPortfolio,
	type PortfolioView
} from '#lib/server/services/portfolios.js';
import { listRuns, requestRun, reviewStates, type RunSummary } from '#lib/server/services/runs.js';
import { getStrategyById } from '#lib/server/services/strategies.js';
import type { Actions, PageServerLoad } from './$types';

/** A review in one line: what it traded, or why it did not. */
function toEntry(run: RunSummary, view: PortfolioView): ReviewEntry {
	const entry = (text: string, badge: ReviewEntry['badge'] = null): ReviewEntry => ({
		id: run.id,
		at: run.startedAt ?? run.createdAt,
		text,
		badge
	});
	switch (run.status) {
		case 'running':
			return entry('Claude is reviewing the portfolio', { label: 'Running', variant: 'info' });
		case 'queued':
			return entry(run.error ?? 'Not started yet', { label: 'Waiting', variant: 'warning' });
		case 'failed':
			return entry(run.error ?? '', { label: 'Failed', variant: 'destructive' });
		case 'stopped':
			return entry('Ended before a decision', { label: 'Stopped', variant: 'secondary' });
	}
	const [firstSentence] = (run.rationale ?? '').split(/(?<=[.!?])\s/);
	if (run.decision === 'keep') return entry(`No change. ${firstSentence}`);
	const filled = view.history.find((r) => r.id === run.rebalanceId);
	if (filled) return entry(summarizeOrders(filled.orders, true) || 'Kept every position');
	const pending = view.pending.find((r) => r.id === run.rebalanceId);
	return pending
		? entry(summarizeOrders(pending.orders, false) || 'Keeps every position', {
				label: `Fills ${formatDay(pending.effectiveDate)}`,
				variant: 'warning'
			})
		: entry('Orders cancelled or replaced before they filled');
}

export const load: PageServerLoad = async ({ params }) => {
	const portfolio = await orErrorPage(getPortfolio(params.slug));
	const [view, runs, stateOf, strategy] = await Promise.all([
		viewPortfolio(portfolio),
		listRuns(portfolio.id),
		reviewStates(),
		getStrategyById(portfolio.strategyId)
	]);
	const { metrics, benchmark, holdings, closed, unpriced, names } = view;
	return {
		portfolio: {
			slug: portfolio.slug,
			name: portfolio.name,
			model: modelWithEffort(portfolio.model, portfolio.effort),
			size: portfolio.size,
			notes: portfolio.notes
		},
		strategy: { slug: strategy.slug, name: strategy.name, cadence: strategy.cadence },
		state: stateOf(portfolio.id),
		failure: runs[0]?.status === 'failed' ? { id: runs[0].id, error: runs[0].error } : null,
		metrics,
		benchmark,
		series: view.series.map(({ date, index }) => ({ date, index })),
		holdings,
		closed,
		unpriced,
		names,
		pending: view.pending.map((p) => ({
			...p,
			reviewId: runs.find((r) => r.rebalanceId === p.id)?.id ?? null
		})),
		reviews: runs.map((run) => toEntry(run, view))
	};
};

export const actions: Actions = {
	review: async ({ params }) => {
		try {
			await requestRun(await getPortfolio(params.slug));
		} catch (e) {
			return failMessage(e);
		}
		void wake();
	},
	cancel: async ({ request, params }) => {
		const rebalanceId = Number((await request.formData()).get('rebalanceId'));
		try {
			const portfolio = await getPortfolio(params.slug);
			await cancelPendingRebalance(portfolio.id, rebalanceId);
		} catch (e) {
			return failMessage(e);
		}
	}
};
