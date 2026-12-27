import { SCOPES } from '#lib/server/mcp/scopes.js';
import { MCP_RESOURCE } from '#lib/server/auth.js';
import { listConnectedApps, revokeConnectedApp } from '#lib/server/services/connected-apps.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	url: MCP_RESOURCE,
	apps: (await listConnectedApps(locals.user.id)).map(({ scopes, ...app }) => ({
		...app,
		access: Object.entries(SCOPES).flatMap(([scope, text]) => (scopes.includes(scope) ? text : []))
	}))
});

export const actions: Actions = {
	disconnect: async ({ locals, request }) => {
		const clientId = String((await request.formData()).get('clientId'));
		await revokeConnectedApp(locals.user.id, clientId);
	}
};
