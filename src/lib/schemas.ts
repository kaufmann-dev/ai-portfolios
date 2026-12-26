import { z } from 'zod';
import { DEFAULT_EFFORT, DEFAULT_MODEL, EFFORTS, MODELS } from './models.js';

export const TICKER_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;

export const CADENCES = ['daily', 'weekly', 'monthly'] as const;
export type Cadence = (typeof CADENCES)[number];

const name = z.string().trim().min(1, 'Enter a name.').max(100);

export const portfolioSchema = z.object({
	name,
	strategyId: z.number({ error: 'Choose a strategy.' }).int().positive('Choose a strategy.'),
	model: z.enum(MODELS.map((m) => m.id)).default(DEFAULT_MODEL),
	effort: z.enum(EFFORTS.map((e) => e.id)).default(DEFAULT_EFFORT),
	size: z
		.number({ error: 'Enter an amount.' })
		.int('Enter whole dollars.')
		.min(1000, 'Use at least $1,000.')
		.max(1_000_000_000)
		.default(100_000),
	notes: z.string().trim().max(4000).default(''),
	/** Never with a default: a switch that is off is missing from the form and has to mean false. */
	active: z.boolean()
});

export type PortfolioInput = z.infer<typeof portfolioSchema>;

export const strategySchema = z.object({
	name,
	cadence: z.enum(CADENCES).default('daily'),
	content: z.string().trim().min(1, 'Describe the strategy.').max(100_000)
});

export type StrategyInput = z.infer<typeof strategySchema>;
