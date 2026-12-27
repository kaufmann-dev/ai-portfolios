import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// Public origin behind the reverse proxy; used for CSRF checks and request URLs.
			paths: { origin: process.env.ORIGIN || undefined },
			// hooks.server.ts does the same check, except for the sign-in of connected apps.
			csrf: { trustedOrigins: ['*'] }
		})
	],
	// Better Auth itself is bundled. Its plugins have to share that copy, or an app that connects is
	// forgotten while the user signs in.
	ssr: { noExternal: [/^@better-auth\//] },
	test: {
		expect: { requireAssertions: true },
		environment: 'node',
		include: ['src/**/*.{test,spec}.{js,ts}']
	}
});
