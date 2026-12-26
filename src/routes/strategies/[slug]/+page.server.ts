import { fail, redirect } from '@sveltejs/kit';
import { message, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { strategySchema } from '#lib/schemas.js';
import { failMessage, orErrorPage } from '#lib/server/responses.js';
import { listPortfolios } from '#lib/server/services/portfolios.js';
import {
	deleteStrategy,
	getStrategy,
	listVersions,
	updateStrategy
} from '#lib/server/services/strategies.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const strategy = await orErrorPage(getStrategy(params.slug));
	const { id, slug, name, cadence, content, version } = strategy;
	const [versions, portfolios, form] = await Promise.all([
		listVersions(id),
		listPortfolios(),
		superValidate({ name, cadence, content }, zod4(strategySchema))
	]);
	return {
		strategy: { id, slug, name, version },
		versions,
		portfolios: portfolios.filter((p) => p.strategyId === id),
		form
	};
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const strategy = await orErrorPage(getStrategy(params.slug));
		const form = await superValidate(request, zod4(strategySchema));
		if (!form.valid) return fail(400, { form });
		const saved = await updateStrategy(strategy, form.data);
		if (saved.slug !== params.slug) redirect(303, `/strategies/${saved.slug}`);
		return message(
			form,
			saved.version > strategy.version ? `Saved as v${saved.version}.` : 'Saved.'
		);
	},
	delete: async ({ params }) => {
		const strategy = await orErrorPage(getStrategy(params.slug));
		try {
			await deleteStrategy(strategy.id);
		} catch (e) {
			return failMessage(e);
		}
		redirect(303, '/strategies');
	}
};
