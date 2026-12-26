import { redirect } from '@sveltejs/kit';
import { safeReturnTo } from '#lib/return-to.js';
import { auth } from '#lib/server/auth.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, url }) => {
	const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
	if (await auth.api.getSession({ headers: request.headers })) redirect(303, returnTo);
	return { returnTo, failed: url.searchParams.has('error') };
};
