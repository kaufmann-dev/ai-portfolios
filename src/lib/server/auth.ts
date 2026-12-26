import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import {
	BETTER_AUTH_SECRET,
	ORIGIN,
	POCKET_ID_CLIENT_ID,
	POCKET_ID_CLIENT_SECRET,
	POCKET_ID_ISSUER
} from '$app/env/private';
import { db } from './db';
import * as schema from './db/schema';

const POCKET_ID_PROVIDER = 'pocket-id';

function createAuth() {
	return betterAuth({
		baseURL: (ORIGIN ?? '').replace(/\/$/, ''),
		secret: BETTER_AUTH_SECRET,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		emailAndPassword: { enabled: false },
		// Browser sessions end seven days after sign-in and are never extended.
		session: { expiresIn: 60 * 60 * 24 * 7, disableSessionRefresh: true },
		// Coolify's proxy forwards the client address; rate limiting keys on it.
		advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
		plugins: [
			genericOAuth({
				config: [
					{
						providerId: POCKET_ID_PROVIDER,
						clientId: POCKET_ID_CLIENT_ID ?? '',
						clientSecret: POCKET_ID_CLIENT_SECRET,
						discoveryUrl: `${(POCKET_ID_ISSUER ?? '').replace(/\/$/, '')}/.well-known/openid-configuration`,
						scopes: ['openid', 'email', 'profile']
					}
				]
			}),
			sveltekitCookies(getRequestEvent)
		]
	});
}

/**
 * Better Auth fetches the provider's discovery document when it is created, so `initAuth` creates
 * it from the server `init` hook, never at import time, which also happens during `vite build`.
 */
export let auth: ReturnType<typeof createAuth>;

export async function initAuth(): Promise<void> {
	auth = createAuth();
	// Pocket ID's discovery document is read once. Refuse to start rather than serve a login that
	// can never work, so the platform restarts the app until Pocket ID is reachable.
	const context = await auth.$context;
	if (!context.socialProviders.some((p) => p.id === POCKET_ID_PROVIDER)) {
		throw new Error('Pocket ID discovery failed; check POCKET_ID_ISSUER and that Pocket ID is up.');
	}
}
