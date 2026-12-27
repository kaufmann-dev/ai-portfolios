import { redirect } from '@sveltejs/kit';
import { safeReturnTo } from '#lib/return-to.js';
import { auth } from '#lib/server/auth.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, url }) => {
	const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
	// A signed address means that an app wants to connect; signing in continues that.
	const connecting = url.searchParams.has('sig');
	if (!connecting && (await auth.api.getSession({ headers: request.headers }))) {
		redirect(303, returnTo);
	}
	return { returnTo, connecting, failed: url.searchParams.has('error') };
};
