/** What a connected app may be allowed to do, as the consent page words it. */
export const SCOPES = {
	read: 'See your strategies, portfolios, and reviews',
	manage: 'Create, change, and delete strategies and portfolios, and start reviews'
} as const;

export type Scope = keyof typeof SCOPES;
