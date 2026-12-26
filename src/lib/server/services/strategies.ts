import { and, asc, desc, eq, max, sql } from 'drizzle-orm';
import type { StrategyInput } from '#lib/schemas.js';
import { db } from '../db';
import { portfolios, strategies, strategyVersions } from '../db/schema';
import { ServiceError } from './errors';
import { uniqueSlug } from './slugs';

/** A strategy with the text of one version, the latest unless asked otherwise. */
export type Strategy = typeof strategies.$inferSelect & {
	/** Id of the strategy_versions row. */
	versionId: number;
	version: number;
	latestVersion: number;
	content: string;
	versionCreatedAt: Date;
};

export interface StrategyVersionSummary {
	version: number;
	createdAt: Date;
	length: number;
}

const latestVersions = db
	.select({
		strategyId: strategyVersions.strategyId,
		latest: max(strategyVersions.version).as('latest')
	})
	.from(strategyVersions)
	.groupBy(strategyVersions.strategyId)
	.as('latest_versions');

/** Strategies joined to one of their versions: the latest, or `version` when given. */
function selectWithVersion(version?: number) {
	return db
		.select({
			strategy: strategies,
			versionId: strategyVersions.id,
			version: strategyVersions.version,
			latestVersion: latestVersions.latest,
			content: strategyVersions.content,
			versionCreatedAt: strategyVersions.createdAt
		})
		.from(strategies)
		.innerJoin(latestVersions, eq(latestVersions.strategyId, strategies.id))
		.innerJoin(
			strategyVersions,
			and(
				eq(strategyVersions.strategyId, strategies.id),
				version === undefined
					? eq(strategyVersions.version, latestVersions.latest)
					: eq(strategyVersions.version, version)
			)
		);
}

type Row = Awaited<ReturnType<ReturnType<typeof selectWithVersion>['execute']>>[number];

function toStrategy(row: Row): Strategy {
	return {
		...row.strategy,
		versionId: row.versionId,
		version: row.version,
		latestVersion: Number(row.latestVersion),
		content: row.content,
		versionCreatedAt: row.versionCreatedAt
	};
}

export async function listStrategies(): Promise<Strategy[]> {
	return (await selectWithVersion().orderBy(asc(strategies.name))).map(toStrategy);
}

export async function getStrategy(slug: string, version?: number): Promise<Strategy> {
	const [row] = await selectWithVersion(version).where(eq(strategies.slug, slug));
	if (!row) {
		throw new ServiceError(
			`This strategy${version === undefined ? '' : ' version'} does not exist.`,
			404
		);
	}
	return toStrategy(row);
}

/** The current text of a portfolio's strategy. */
export async function getStrategyById(id: number): Promise<Strategy> {
	const [row] = await selectWithVersion().where(eq(strategies.id, id));
	if (!row) throw new ServiceError('This strategy does not exist.', 404);
	return toStrategy(row);
}

/** Every version of a strategy, newest first. */
export async function listVersions(strategyId: number): Promise<StrategyVersionSummary[]> {
	return db
		.select({
			version: strategyVersions.version,
			createdAt: strategyVersions.createdAt,
			length: sql<number>`length(${strategyVersions.content})::int`
		})
		.from(strategyVersions)
		.where(eq(strategyVersions.strategyId, strategyId))
		.orderBy(desc(strategyVersions.version));
}

async function slugFor(name: string): Promise<string> {
	const taken = await db.select({ slug: strategies.slug }).from(strategies);
	return uniqueSlug(
		name,
		taken.map((s) => s.slug)
	);
}

export async function createStrategy({ content, ...input }: StrategyInput): Promise<Strategy> {
	const slug = await slugFor(input.name);
	await db.transaction(async (tx) => {
		const [created] = await tx
			.insert(strategies)
			.values({ ...input, slug })
			.returning({ id: strategies.id });
		await tx.insert(strategyVersions).values({ strategyId: created.id, version: 1, content });
	});
	return getStrategy(slug);
}

/** Saves a strategy: a changed text as its next version, and a new name with a new address. */
export async function updateStrategy(
	strategy: Strategy,
	{ content, ...input }: StrategyInput
): Promise<Strategy> {
	const slug = input.name === strategy.name ? strategy.slug : await slugFor(input.name);
	await db.transaction(async (tx) => {
		await tx
			.update(strategies)
			.set({ ...input, slug })
			.where(eq(strategies.id, strategy.id));
		if (content !== strategy.content) {
			await tx
				.insert(strategyVersions)
				.values({ strategyId: strategy.id, version: strategy.latestVersion + 1, content });
		}
	});
	return getStrategy(slug);
}

export async function deleteStrategy(id: number): Promise<void> {
	const users = await db
		.select({ name: portfolios.name })
		.from(portfolios)
		.where(eq(portfolios.strategyId, id));
	if (users.length) {
		throw new ServiceError(
			`Still used by ${users.map((p) => p.name).join(', ')}. Give them another strategy first.`,
			409
		);
	}
	await db.delete(strategies).where(eq(strategies.id, id));
}
