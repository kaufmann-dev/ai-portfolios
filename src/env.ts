import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: { schema: (input) => input },
	ORIGIN: { schema: (input) => input },
	BETTER_AUTH_SECRET: { schema: (input) => input },
	POCKET_ID_ISSUER: { schema: (input) => input },
	POCKET_ID_CLIENT_ID: { schema: (input) => input },
	POCKET_ID_CLIENT_SECRET: { schema: (input) => input },
	MASSIVE_API_KEY: { schema: (input) => input },
	CLAUDE_CODE_OAUTH_TOKEN: { schema: (input) => input },
	ANTHROPIC_API_KEY: { schema: (input) => input }
});
