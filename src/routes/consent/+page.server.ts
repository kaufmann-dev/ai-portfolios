import { error } from '@sveltejs/kit';
import { auth } from '#lib/server/auth.js';
import { SCOPES } from '#lib/server/mcp/scopes.js';
import type { PageServerLoad } from './$types';

const IDENTITY_SCOPES: Record<string, string> = {
	openid: 'Confirm your identity',
	profile: 'See your name',
	email: 'See your email address',
	offline_access: 'Stay connected without asking you to sign in again'
};

export const load: PageServerLoad = async ({ url, request }) => {
	const clientId = url.searchParams.get('client_id');
	if (!clientId || !url.searchParams.has('sig') || !url.searchParams.has('redirect_uri'))
		error(400, 'This request is incomplete or has expired. Start again from the app.');
	const client = await auth.api
		.getOAuthClientPublic({ query: { client_id: clientId }, headers: request.headers })
		.catch(() => null);
	if (!client) error(400, 'Unknown application.');

	const descriptions: Record<string, string> = { ...IDENTITY_SCOPES, ...SCOPES };
	const scopes = (url.searchParams.get('scope') ?? '')
		.split(' ')
		.filter(Boolean)
		.map((scope) => ({ scope, description: descriptions[scope] ?? scope }));
	return {
		client: client.client_name ?? clientId,
		/** An app can call itself anything, but only this address gets the access. */
		returnsTo: new URL(url.searchParams.get('redirect_uri') ?? '').host,
		scopes
	};
};
