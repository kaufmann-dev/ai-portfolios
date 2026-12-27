import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { genericOAuth, jwt } from 'better-auth/plugins';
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
import { SCOPES } from './mcp/scopes';
import { withInferredApplicationType } from './oauth-registration';

const POCKET_ID_PROVIDER = 'pocket-id';

const origin = (ORIGIN ?? '').replace(/\/$/, '');

/** Identifies the MCP endpoint (RFC 8707, RFC 9728). Access tokens carry it as their audience. */
export const MCP_RESOURCE = `${origin}/mcp`;

/** What an app may request: who the user is, staying connected, and the use of the tools. */
const OAUTH_SCOPES = ['openid', 'profile', 'email', 'offline_access', ...Object.keys(SCOPES)];

function createAuth() {
	return betterAuth({
		baseURL: origin,
		secret: BETTER_AUTH_SECRET,
		database: drizzleAdapter(db, { provider: 'pg', schema }),
		emailAndPassword: { enabled: false },
		// Browser sessions end seven days after sign-in and are never extended.
		session: { expiresIn: 60 * 60 * 24 * 7, disableSessionRefresh: true },
		// Coolify's proxy forwards the client address; rate limiting keys on it.
		advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
		// Apps get their tokens at /oauth2/token; the JWT plugin's own route is unused.
		disabledPaths: ['/token'],
		hooks: {
			before: createAuthMiddleware(async (ctx) => {
				if (ctx.path !== '/oauth2/register' || !ctx.body) return;
				return { context: { body: withInferredApplicationType(ctx.body) } };
			})
		},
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
			jwt(),
			// Lets apps such as claude.ai sign in to the MCP server.
			mcp({
				loginPage: '/login',
				consentPage: '/consent',
				resource: MCP_RESOURCE,
				scopes: OAUTH_SCOPES,
				clientRegistrationDefaultScopes: OAUTH_SCOPES,
				// Access tokens cannot be revoked, so they end soon after the user removes an app.
				accessTokenExpiresIn: 15 * 60,
				// For apps that do not support Client ID Metadata Documents yet.
				allowDynamicClientRegistration: true,
				allowUnauthenticatedClientRegistration: true
			}),
			cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
			sveltekitCookies(getRequestEvent)
		]
	});
}

/**
 * Better Auth fetches the provider's discovery document and writes to the database when it is created,
 * so `initAuth` creates it from the server `init` hook after the migrations, never at import time,
 * which also happens during `vite build`.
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
