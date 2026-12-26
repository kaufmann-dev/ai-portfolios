import { modelName } from '#lib/models.js';
import { refreshStatus } from '#lib/server/jobs/refresh.js';
import { holdup, loadProgress } from '#lib/server/jobs/runs.js';
import { listPortfolioViews } from '#lib/server/services/portfolios.js';
import { reviewStates } from '#lib/server/services/runs.js';
import { listStrategies } from '#lib/server/services/strategies.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [views, stateOf, strategies, wait] = await Promise.all([
		listPortfolioViews(),
		reviewStates(),
		listStrategies(),
		holdup()
	]);
	return {
		portfolios: views.map(({ portfolio, metrics, benchmark, series, pending }) => ({
			slug: portfolio.slug,
			name: portfolio.name,
			strategy: strategies.find((s) => s.id === portfolio.strategyId)!.name,
			model: modelName(portfolio.model),
			since: series[0]?.date ?? null,
			totalReturn: metrics.totalReturn,
			lastDayReturn: metrics.lastDayReturn,
			marketReturn: benchmark?.totalReturn ?? null,
			index: series.map((p) => p.index),
			marketIndex: benchmark?.index ?? null,
			ordersDue: pending.find((p) => p.state === 'open')?.effectiveDate ?? null,
			state: stateOf(portfolio.id)
		})),
		connected: wait?.kind !== 'claude',
		loading: wait?.kind === 'loading' ? await loadProgress() : null,
		/** Why the prices that reviews wait for did not arrive. */
		priceError: wait?.kind === 'prices' ? refreshStatus.error : null
	};
};
