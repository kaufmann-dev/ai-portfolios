import { sql } from 'drizzle-orm';
import type { Effort } from '../../models';
import type { RunStep } from '../../runs';
import type { RecentFigures } from '../sec/figures';
import {
	boolean,
	check,
	date,
	doublePrecision,
	index,
	integer,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	primaryKey,
	serial,
	text,
	timestamp,
	uniqueIndex
} from 'drizzle-orm/pg-core';

export * from './auth-schema';

const timestamps = {
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
};

export const cadence = pgEnum('cadence', ['daily', 'weekly', 'monthly']);

export const strategies = pgTable('strategies', {
	id: serial('id').primaryKey(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	/** How often the portfolios that follow the strategy are reviewed. */
	cadence: cadence('cadence').notNull(),
	...timestamps
});

/** Every text of a strategy, numbered from 1; the highest version is the current text. */
export const strategyVersions = pgTable(
	'strategy_versions',
	{
		id: serial('id').primaryKey(),
		strategyId: integer('strategy_id')
			.notNull()
			.references(() => strategies.id, { onDelete: 'cascade' }),
		version: integer('version').notNull(),
		content: text('content').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => [uniqueIndex('strategy_versions_strategy_version_idx').on(t.strategyId, t.version)]
);

export const portfolios = pgTable('portfolios', {
	id: serial('id').primaryKey(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	/** What the owner wants Claude to know beyond the strategy. */
	notes: text('notes').notNull().default(''),
	strategyId: integer('strategy_id')
		.notNull()
		.references(() => strategies.id, { onDelete: 'restrict' }),
	/** Claude model that manages the portfolio. */
	model: text('model').notNull(),
	/** How much the model thinks. */
	effort: text('effort').$type<Effort>().notNull().default('high'),
	/** Dollars that a weight of 100% stands for. */
	size: integer('size').notNull(),
	/** Whether scheduled runs happen. */
	active: boolean('active').notNull().default(true),
	...timestamps
});

export const rebalanceStatus = pgEnum('rebalance_status', ['pending', 'executed']);
export const positionSide = pgEnum('position_side', ['long', 'short']);

export const rebalances = pgTable(
	'rebalances',
	{
		id: serial('id').primaryKey(),
		portfolioId: integer('portfolio_id')
			.notNull()
			.references(() => portfolios.id, { onDelete: 'cascade' }),
		effectiveDate: date('effective_date').notNull(),
		status: rebalanceStatus('status').notNull().default('pending'),
		executedAt: timestamp('executed_at', { withTimezone: true })
	},
	(t) => [
		// A new submission replaces the pending one for the same close; an earlier close keeps its own.
		uniqueIndex('rebalances_portfolio_date_idx').on(t.portfolioId, t.effectiveDate),
		index('rebalances_status_idx').on(t.status, t.effectiveDate)
	]
);

export const rebalancePositions = pgTable(
	'rebalance_positions',
	{
		rebalanceId: integer('rebalance_id')
			.notNull()
			.references(() => rebalances.id, { onDelete: 'cascade' }),
		ticker: text('ticker').notNull(),
		side: positionSide('side').notNull(),
		shares: integer('shares').notNull(),
		/** Why the position is held; carried forward from the previous target when not restated. */
		thesis: text('thesis').notNull(),
		/** When or under what conditions the position should be closed; carried forward like `thesis`. */
		exit: text('exit').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.rebalanceId, t.ticker] }),
		check('rebalance_positions_shares_positive', sql`${t.shares} > 0`)
	]
);

export const runTrigger = pgEnum('run_trigger', ['schedule', 'manual']);
export const runStatus = pgEnum('run_status', [
	'queued',
	'running',
	'done',
	'failed',
	/** Ended by the owner before a decision. */
	'stopped'
]);
export const runDecision = pgEnum('run_decision', ['rebalance', 'keep']);

/** One review of a portfolio by Claude, including its retries. Every rebalance comes from one. */
export const runs = pgTable(
	'runs',
	{
		id: serial('id').primaryKey(),
		portfolioId: integer('portfolio_id')
			.notNull()
			.references(() => portfolios.id, { onDelete: 'cascade' }),
		trigger: runTrigger('trigger').notNull(),
		status: runStatus('status').notNull().default('queued'),
		/** The latest session with closing prices when the run last started. */
		session: date('session'),
		attempts: integer('attempts').notNull().default(0),
		/** Earliest start of the next attempt while queued. */
		notBefore: timestamp('not_before', { withTimezone: true }).defaultNow().notNull(),
		model: text('model').notNull(),
		effort: text('effort').$type<Effort>().notNull().default('high'),
		/** The strategy text the review followed. */
		strategyVersionId: integer('strategy_version_id').references(() => strategyVersions.id, {
			onDelete: 'set null'
		}),
		decision: runDecision('decision'),
		/** Why Claude traded, or why it did not. */
		rationale: text('rationale'),
		/** Null after a trade if its orders were cancelled or replaced before they filled. */
		rebalanceId: integer('rebalance_id').references(() => rebalances.id, { onDelete: 'set null' }),
		/** Why the latest attempt failed; kept while the run waits for the next one. */
		error: text('error'),
		/** What Claude was given and what it did in the latest attempt. */
		prompt: text('prompt'),
		steps: jsonb('steps').$type<RunStep[]>().notNull().default([]),
		/** What all attempts together cost at API prices. */
		costUsd: doublePrecision('cost_usd').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		startedAt: timestamp('started_at', { withTimezone: true }),
		finishedAt: timestamp('finished_at', { withTimezone: true })
	},
	(t) => [
		index('runs_portfolio_idx').on(t.portfolioId, t.id),
		uniqueIndex('runs_one_open_idx')
			.on(t.portfolioId)
			.where(sql`${t.status} in ('queued', 'running')`)
	]
);

/** Unadjusted daily closing prices. */
export const priceBars = pgTable(
	'price_bars',
	{
		ticker: text('ticker').notNull(),
		date: date('date').notNull(),
		close: numeric('close', { precision: 18, scale: 6, mode: 'number' }).notNull()
	},
	(t) => [primaryKey({ columns: [t.ticker, t.date] })]
);

export const corporateActionKind = pgEnum('corporate_action_kind', ['split', 'dividend']);

export const corporateActions = pgTable(
	'corporate_actions',
	{
		ticker: text('ticker').notNull(),
		date: date('date').notNull(),
		kind: corporateActionKind('kind').notNull(),
		splitFrom: numeric('split_from', { precision: 18, scale: 6, mode: 'number' }),
		splitTo: numeric('split_to', { precision: 18, scale: 6, mode: 'number' }),
		cashAmount: numeric('cash_amount', { precision: 18, scale: 6, mode: 'number' })
	},
	(t) => [primaryKey({ columns: [t.ticker, t.date, t.kind] })]
);

/** Trading sessions whose market-wide closes and corporate actions have been fetched. */
export const marketSessions = pgTable('market_sessions', {
	date: date('date').primaryKey(),
	fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull()
});

/**
 * Weekdays on which the exchange is closed or closes early: announced ones from Massive, and
 * unannounced ones once a session has had no prices for long enough.
 */
export const marketClosures = pgTable('market_closures', {
	date: date('date').primaryKey(),
	name: text('name').notNull(),
	/** New York closing time of a shortened session; null when the exchange is closed. */
	closesAt: text('closes_at')
});

/** Active U.S.-listed stocks and ETFs, mirrored from Massive once per trading day. */
export const tickers = pgTable('tickers', {
	ticker: text('ticker').primaryKey(),
	name: text('name').notNull(),
	type: text('type'),
	syncedAt: timestamp('synced_at', { withTimezone: true }).notNull()
});

/**
 * Daily bars of every U.S. ticker over the last year of sessions, from the market-wide grouped
 * bars. Split-adjusted: earlier bars are rescaled when a split takes effect.
 */
export const dailyBars = pgTable(
	'daily_bars',
	{
		ticker: text('ticker').notNull(),
		date: date('date').notNull(),
		open: doublePrecision('open').notNull(),
		high: doublePrecision('high').notNull(),
		low: doublePrecision('low').notNull(),
		close: doublePrecision('close').notNull(),
		volume: doublePrecision('volume').notNull()
	},
	(t) => [primaryKey({ columns: [t.ticker, t.date] }), index('daily_bars_date_idx').on(t.date)]
);

/** Size, industry, and latest annual results of the most traded U.S. companies, by ticker. */
export const companies = pgTable('companies', {
	ticker: text('ticker').primaryKey(),
	/** SEC company number; the share classes of a company have the same one. */
	cik: integer('cik'),
	/** SEC industry code. */
	sic: integer('sic'),
	/** Value of the whole company at the close of `pricedOn`; later closes scale it. */
	marketCap: doublePrecision('market_cap'),
	pricedOn: date('priced_on').notNull(),
	/** Last day of the latest fiscal year with published results. */
	yearEnd: date('year_end'),
	/** Profit of that year and shareholders' equity at its end, in dollars. */
	netIncome: doublePrecision('net_income'),
	equity: doublePrecision('equity'),
	/** The last twelve months it has reported. */
	recent: jsonb('recent').$type<RecentFigures>(),
	/** When Massive's part of the row is due to be fetched again. */
	refreshAfter: timestamp('refresh_after', { withTimezone: true }).notNull(),
	/** The same for the SEC's part: the annual result and the last twelve months. */
	figuresRefreshAfter: timestamp('figures_refresh_after', { withTimezone: true })
});
