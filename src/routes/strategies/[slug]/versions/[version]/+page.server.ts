import { error } from '@sveltejs/kit';
import { orErrorPage } from '#lib/server/responses.js';
import { getStrategy } from '#lib/server/services/strategies.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const version = Number(params.version);
	if (!Number.isInteger(version) || version < 1) error(404, 'This version does not exist.');
	return { strategy: await orErrorPage(getStrategy(params.slug, version)) };
};
