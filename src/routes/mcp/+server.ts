import { requireMcpAuth } from '@better-auth/mcp';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { auth, MCP_RESOURCE } from '#lib/server/auth.js';
import { SCOPES, type Scope } from '#lib/server/mcp/scopes.js';
import { createMcpServer } from '#lib/server/mcp/tools.js';
import type { RequestHandler } from './$types';

/** Every request gets its own server, which has only the tools its access token allows. */
const handler = createMcpHandler(({ authInfo }) =>
	createMcpServer(new Set(authInfo?.scopes as Scope[]))
);

type Guard = (request: Request) => Promise<Response>;
let guard: Guard | undefined;

/** Answers requests without a valid access token with where to sign in. */
function createGuard(): Guard {
	return requireMcpAuth(
		auth,
		(request, claims) =>
			handler.fetch(request, {
				authInfo: {
					token: request.headers.get('authorization')?.replace(/^\S+\s+/, '') ?? '',
					clientId: String(claims.azp ?? claims.client_id ?? ''),
					scopes: typeof claims.scope === 'string' ? claims.scope.split(' ') : [],
					expiresAt: claims.exp,
					resource: new URL(MCP_RESOURCE)
				}
			}),
		{
			resource: MCP_RESOURCE,
			requiredScopes: [],
			challengeScopes: [...Object.keys(SCOPES), 'offline_access']
		}
	);
}

export const POST: RequestHandler = ({ request }) => (guard ??= createGuard())(request);

const methodNotAllowed: RequestHandler = () =>
	new Response(null, { status: 405, headers: { Allow: 'POST' } });
export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
