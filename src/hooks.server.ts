import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { building } from '$app/env';
import { auth, initAuth } from '#lib/server/auth.js';
import { db } from '#lib/server/db/index.js';
import { assertEnv } from '#lib/server/env.js';
import { startWorker } from '#lib/server/jobs/worker.js';

export const init: ServerInit = async () => {
	assertEnv();
	await migrate(db, { migrationsFolder: 'drizzle' });
	await initAuth();
	await startWorker();
};

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname, search } = event.url;
	if (pathname !== '/login' && !pathname.startsWith('/api/auth/')) {
		const session = await auth.api.getSession({ headers: event.request.headers });
		if (!session) redirect(303, `/login?returnTo=${encodeURIComponent(pathname + search)}`);
		event.locals.user = session.user;
	}
	return svelteKitHandler({ event, resolve, auth, building });
};
