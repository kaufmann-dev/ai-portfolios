import { fail, redirect } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { portfolioSchema, type PortfolioInput } from '#lib/schemas.js';
import { stopReview } from '#lib/server/jobs/runs.js';
import { wake } from '#lib/server/jobs/worker.js';
import { orErrorPage } from '#lib/server/responses.js';
import {
	deletePortfolio,
	getPortfolio,
	resetPortfolio,
	updatePortfolio
} from '#lib/server/services/portfolios.js';
import { listStrategies } from '#lib/server/services/strategies.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const [portfolio, strategies] = await Promise.all([
		orErrorPage(getPortfolio(params.slug)),
		listStrategies()
	]);
	const { name, slug, strategyId, effort, size, notes, active } = portfolio;
	const model = portfolio.model as PortfolioInput['model'];
	return {
		portfolio: { name, slug },
		strategies: strategies.map(({ id, name, cadence }) => ({ id, name, cadence })),
		form: await superValidate(
			{ name, strategyId, model, effort, size, notes, active },
			zod4(portfolioSchema),
			{ errors: false }
		)
	};
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const portfolio = await orErrorPage(getPortfolio(params.slug));
		const form = await superValidate(request, zod4(portfolioSchema));
		if (!form.valid) return fail(400, { form });
		const { slug } = await updatePortfolio(portfolio, form.data);
		void wake();
		redirect(303, `/portfolios/${slug}`);
	},
	reset: async ({ params }) => {
		const portfolio = await orErrorPage(getPortfolio(params.slug));
		await stopReview(portfolio.id);
		await resetPortfolio(portfolio.id);
		void wake();
		redirect(303, `/portfolios/${portfolio.slug}`);
	},
	delete: async ({ params }) => {
		const portfolio = await orErrorPage(getPortfolio(params.slug));
		await stopReview(portfolio.id);
		await deletePortfolio(portfolio.id);
		redirect(303, '/');
	}
};
