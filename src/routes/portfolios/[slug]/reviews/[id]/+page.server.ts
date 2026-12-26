import { redirect } from '@sveltejs/kit';
import { modelWithEffort } from '#lib/models.js';
import { stopReview } from '#lib/server/jobs/runs.js';
import { orErrorPage } from '#lib/server/responses.js';
import { getPortfolio, viewPortfolio } from '#lib/server/services/portfolios.js';
import { getRun, reviewStates } from '#lib/server/services/runs.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const portfolio = await orErrorPage(getPortfolio(params.slug));
	const { run, strategy } = await orErrorPage(getRun(portfolio.id, Number(params.id)));
	const [view, stateOf] = await Promise.all([viewPortfolio(portfolio), reviewStates()]);
	const filled = view.history.find((r) => r.id === run.rebalanceId);
	const pending = view.pending.find((r) => r.id === run.rebalanceId);
	return {
		portfolio: { slug: portfolio.slug, name: portfolio.name },
		run: { ...run, model: modelWithEffort(run.model, run.effort) },
		strategy,
		trade:
			filled || pending
				? {
						effectiveDate: (filled ?? pending)!.effectiveDate,
						filled: !!filled,
						orders: (filled ?? pending)!.orders
					}
				: null,
		names: view.names,
		state: stateOf(portfolio.id)
	};
};

export const actions: Actions = {
	stop: async ({ params }) => {
		const portfolio = await orErrorPage(getPortfolio(params.slug));
		await stopReview(portfolio.id);
		redirect(303, `/portfolios/${portfolio.slug}`);
	}
};
