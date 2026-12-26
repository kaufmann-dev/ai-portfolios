import { fail, redirect } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { portfolioSchema } from '#lib/schemas.js';
import { wake } from '#lib/server/jobs/worker.js';
import { createPortfolio } from '#lib/server/services/portfolios.js';
import { listStrategies } from '#lib/server/services/strategies.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const strategies = await listStrategies();
	const chosen = strategies.find((s) => s.slug === url.searchParams.get('strategy'));
	return {
		strategies: strategies.map(({ id, name, cadence }) => ({ id, name, cadence })),
		form: await superValidate(
			{ strategyId: chosen?.id ?? 0, name: chosen?.name ?? '' },
			zod4(portfolioSchema),
			{ errors: false }
		)
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const form = await superValidate(request, zod4(portfolioSchema));
		if (!form.valid) return fail(400, { form });
		const { slug } = await createPortfolio({ ...form.data, active: true });
		void wake();
		redirect(303, `/portfolios/${slug}`);
	}
};
