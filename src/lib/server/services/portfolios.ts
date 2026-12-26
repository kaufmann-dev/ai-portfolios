import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { PortfolioInput } from '#lib/schemas.js';
import { db, type Tx } from '../db';
import {
	corporateActions,
	marketSessions,
	portfolios,
	priceBars,
	rebalancePositions,
	rebalances,
	runs
} from '../db/schema';
import { closeAt, effectiveDateFor } from '../market/calendar';
import { BENCHMARK } from '../market/history';
import { capWeights, sharesFor } from '../portfolio/sizing';
import { diffOrders } from '../portfolio/trades';
import type { CorporateAction, Order, Position, Side } from '../portfolio/types';
import {
	valuePortfolio,
	type ClosedPosition,
	type Holding,
	type Metrics,
	type SeriesPoint
} from '../portfolio/valuation';
import { ServiceError } from './errors';
import { uniqueSlug } from './slugs';
import { assertListed, latestCloses, tickerNames } from './tickers';

export type Portfolio = typeof portfolios.$inferSelect;

/** A target position with the reasoning recorded for it. */
export interface TargetPosition extends Position {
	thesis: string;
	exit: string;
}

interface Reasoning {
	thesis: string;
	exit: string;
}

export type HeldPosition = Holding & Reasoning;
export type ClosedPositionView = ClosedPosition & Reasoning;

/** The S&P 500 fund over the same sessions, dividends included. */
export interface Benchmark {
	totalReturn: number;
	lastDayReturn: number;
	/** Growth of 1, one value per point of the portfolio's series. */
	index: number[];
}

export interface PendingRebalance {
	id: number;
	effectiveDate: string;
	/** The close the rebalance fills at. */
	closesAt: Date;
	/** `open` until the close; then `awaiting_prices` until closing prices are fetched. */
	state: 'open' | 'awaiting_prices';
	positions: TargetPosition[];
	orders: Order[];
}

export interface ExecutedOrder extends Order {
	price: number | null;
}

export interface ExecutedRebalanceView {
	id: number;
	effectiveDate: string;
	orders: ExecutedOrder[];
}

export interface PortfolioView {
	portfolio: Portfolio;
	metrics: Metrics;
	/** Null before the first fill and while the fund's prices are loading. */
	benchmark: Benchmark | null;
	holdings: HeldPosition[];
	closed: ClosedPositionView[];
	series: SeriesPoint[];
	pending: PendingRebalance[];
	history: ExecutedRebalanceView[];
	/** Tickers of the latest executed target that had no price and were not opened. */
	unpriced: string[];
	/** Company and fund names of every ticker above. */
	names: Record<string, string>;
}

export async function getPortfolio(slug: string): Promise<Portfolio> {
	const [portfolio] = await db.select().from(portfolios).where(eq(portfolios.slug, slug));
	if (!portfolio) throw new ServiceError('This portfolio does not exist.', 404);
	return portfolio;
}

/** Names and addresses of all portfolios, with the strategy each one follows. */
export function listPortfolios() {
	return db
		.select({ slug: portfolios.slug, name: portfolios.name, strategyId: portfolios.strategyId })
		.from(portfolios)
		.orderBy(asc(portfolios.name));
}

async function slugFor(name: string): Promise<string> {
	const taken = await db.select({ slug: portfolios.slug }).from(portfolios);
	return uniqueSlug(
		name,
		taken.map((p) => p.slug)
	);
}

export async function createPortfolio(input: PortfolioInput): Promise<Portfolio> {
	const [created] = await db
		.insert(portfolios)
		.values({ ...input, slug: await slugFor(input.name) })
		.returning();
	return created;
}

/** Saves the settings. A new name also changes the address. */
export async function updatePortfolio(
	portfolio: Portfolio,
	input: PortfolioInput
): Promise<Portfolio> {
	const slug = input.name === portfolio.name ? portfolio.slug : await slugFor(input.name);
	const [updated] = await db
		.update(portfolios)
		.set({ ...input, slug })
		.where(eq(portfolios.id, portfolio.id))
		.returning();
	return updated;
}

export async function deletePortfolio(id: number): Promise<void> {
	await db.delete(portfolios).where(eq(portfolios.id, id));
}

/** Deletes every rebalance and review, leaving an empty portfolio with no history. */
export async function resetPortfolio(id: number): Promise<void> {
	await db.transaction(async (tx) => {
		await tx.delete(runs).where(eq(runs.portfolioId, id));
		await tx.delete(rebalances).where(eq(rebalances.portfolioId, id));
	});
}

type RebalanceRow = {
	id: number;
	effectiveDate: string;
	status: 'pending' | 'executed';
	positions: TargetPosition[];
};

async function loadRebalances(portfolioIds: number[]): Promise<Map<number, RebalanceRow[]>> {
	const byPortfolio = new Map<number, RebalanceRow[]>(portfolioIds.map((id) => [id, []]));
	if (!portfolioIds.length) return byPortfolio;

	const rows = await db
		.select()
		.from(rebalances)
		.where(inArray(rebalances.portfolioId, portfolioIds))
		.orderBy(asc(rebalances.effectiveDate));
	const positions = rows.length
		? await db
				.select()
				.from(rebalancePositions)
				.where(
					inArray(
						rebalancePositions.rebalanceId,
						rows.map((r) => r.id)
					)
				)
				.orderBy(asc(rebalancePositions.ticker))
		: [];

	for (const row of rows) {
		byPortfolio.get(row.portfolioId)!.push({
			id: row.id,
			effectiveDate: row.effectiveDate,
			status: row.status,
			positions: positions
				.filter((p) => p.rebalanceId === row.id)
				.map((p) => ({
					ticker: p.ticker,
					side: p.side,
					shares: p.shares,
					thesis: p.thesis,
					exit: p.exit
				}))
		});
	}
	return byPortfolio;
}

interface MarketData {
	sessions: string[];
	bars: Map<string, Map<string, number>>;
	actions: CorporateAction[];
}

async function loadMarketData(tickers: string[], from: string | undefined): Promise<MarketData> {
	if (!from || !tickers.length) return { sessions: [], bars: new Map(), actions: [] };
	const [sessionRows, barRows, actionRows] = await Promise.all([
		db
			.select({ date: marketSessions.date })
			.from(marketSessions)
			.where(gte(marketSessions.date, from))
			.orderBy(asc(marketSessions.date)),
		db
			.select()
			.from(priceBars)
			.where(and(inArray(priceBars.ticker, tickers), gte(priceBars.date, from))),
		db
			.select()
			.from(corporateActions)
			.where(and(inArray(corporateActions.ticker, tickers), gte(corporateActions.date, from)))
	]);
	const bars = new Map<string, Map<string, number>>();
	for (const bar of barRows) {
		if (!bars.has(bar.ticker)) bars.set(bar.ticker, new Map());
		bars.get(bar.ticker)!.set(bar.date, bar.close);
	}
	return { sessions: sessionRows.map((s) => s.date), bars, actions: actionRows };
}

/** What the same money in the S&P 500 fund would have done from the first session on. */
function valueBenchmark(series: SeriesPoint[], market: MarketData): Benchmark | null {
	const closes = market.bars.get(BENCHMARK);
	if (!series.length || !series.every((p) => closes?.has(p.date))) return null;
	const { series: points, metrics } = valuePortfolio({
		rebalances: [
			{
				id: 0,
				effectiveDate: series[0].date,
				positions: [{ ticker: BENCHMARK, side: 'long', shares: 1000 }]
			}
		],
		bars: market.bars,
		actions: market.actions.filter((a) => a.ticker === BENCHMARK),
		sessions: series.map((p) => p.date)
	});
	return {
		totalReturn: metrics.totalReturn,
		lastDayReturn: metrics.lastDayReturn,
		index: points.map((p) => p.index)
	};
}

function buildView(
	portfolio: Portfolio,
	rows: RebalanceRow[],
	market: MarketData,
	allNames: Map<string, string>,
	now: Date
): PortfolioView {
	const executed = rows.filter((r) => r.status === 'executed');
	const valuation = valuePortfolio({
		rebalances: executed,
		bars: market.bars,
		actions: market.actions,
		sessions: market.sessions,
		benchmark: BENCHMARK
	});

	// The reasoning a position was last held under, from the latest target before `date`.
	const reasoning = (ticker: string, date: string): Reasoning => {
		const held = executed
			.filter((r) => r.effectiveDate < date)
			.findLast((r) => r.positions.some((p) => p.ticker === ticker))
			?.positions.find((p) => p.ticker === ticker);
		return { thesis: held?.thesis ?? '', exit: held?.exit ?? '' };
	};
	const holdings: HeldPosition[] = valuation.holdings.map((h) => ({
		...h,
		...reasoning(h.ticker, '9999-12-31')
	}));
	const closed: ClosedPositionView[] = valuation.closed.map((c) => ({
		...c,
		...reasoning(c.ticker, c.closedOn)
	}));

	let base: Position[] = valuation.holdings.map((h) => ({
		ticker: h.ticker,
		side: h.side,
		shares: h.shares
	}));
	const pending: PendingRebalance[] = rows
		.filter((r) => r.status === 'pending')
		.map((r) => {
			const orders = diffOrders(base, r.positions);
			base = r.positions;
			const closesAt = closeAt(r.effectiveDate);
			return {
				id: r.id,
				effectiveDate: r.effectiveDate,
				closesAt,
				state: now < closesAt ? 'open' : 'awaiting_prices',
				positions: r.positions,
				orders
			};
		});

	const history: ExecutedRebalanceView[] = executed
		.map((r) => ({
			id: r.id,
			effectiveDate: r.effectiveDate,
			orders: (valuation.orders.get(r.id) ?? []).map((o) => ({
				...o,
				price: valuation.fills.get(r.id)?.get(o.ticker) ?? null
			}))
		}))
		.reverse();

	const names: Record<string, string> = {};
	for (const { ticker } of rows.flatMap((r) => r.positions)) {
		const name = allNames.get(ticker);
		if (name) names[ticker] = name;
	}

	return {
		portfolio,
		metrics: valuation.metrics,
		benchmark: valueBenchmark(valuation.series, market),
		holdings,
		closed,
		series: valuation.series,
		pending,
		history,
		unpriced: valuation.unpriced,
		names
	};
}

async function loadViews(list: Portfolio[], now: Date): Promise<PortfolioView[]> {
	const rowsByPortfolio = await loadRebalances(list.map((p) => p.id));
	const rows = [...rowsByPortfolio.values()].flat();
	const executed = rows.filter((r) => r.status === 'executed');
	const held = new Set(executed.flatMap((r) => r.positions.map((p) => p.ticker)));
	const from = executed.map((r) => r.effectiveDate).sort()[0];
	const [market, names] = await Promise.all([
		loadMarketData([...held.add(BENCHMARK)], from),
		tickerNames([...new Set(rows.flatMap((r) => r.positions.map((p) => p.ticker)))])
	]);
	return list.map((p) => buildView(p, rowsByPortfolio.get(p.id) ?? [], market, names, now));
}

export async function viewPortfolio(
	portfolio: Portfolio,
	now = new Date()
): Promise<PortfolioView> {
	const [view] = await loadViews([portfolio], now);
	return view;
}

export async function listPortfolioViews(now = new Date()): Promise<PortfolioView[]> {
	return loadViews(await db.select().from(portfolios).orderBy(asc(portfolios.name)), now);
}

export interface TargetInput {
	ticker: string;
	side: Side;
	/** Percent of the portfolio's size; without it, the shares already held stay. */
	weight?: number;
	thesis?: string;
	exit?: string;
}

export interface SubmitInput {
	positions: TargetInput[];
	/** Largest stated weight; what exceeds it is spread over the other stated weights. */
	maxWeight?: number;
}

/** Positions may exceed the size a little, because kept shares grow with their price. */
const MAX_TOTAL = 110;

/**
 * Records a complete target portfolio that fills at the first close after `now`. It replaces a
 * pending submission for the same close. A position that stays on its side keeps its shares, thesis,
 * and exit plan unless they are stated again; a new or flipped position needs all three.
 */
export async function submitTarget(
	portfolio: Portfolio,
	input: SubmitInput,
	now = new Date()
): Promise<{ rebalance: PendingRebalance; total: number }> {
	const symbols = input.positions.map((p) => p.ticker);
	const duplicates = symbols.filter((s, i) => symbols.indexOf(s) !== i);
	if (duplicates.length) {
		throw new ServiceError(`Each ticker may appear once. Duplicates: ${duplicates.join(', ')}.`);
	}
	await assertListed(symbols);

	const view = await viewPortfolio(portfolio, now);
	const held = new Map<string, Position>(view.holdings.map((h) => [h.ticker, h]));
	for (const p of view.pending.at(-1)?.positions ?? []) held.set(p.ticker, p);
	const closes = await latestCloses(symbols);
	const weights = capWeights(
		new Map(input.positions.flatMap((p) => (p.weight ? [[p.ticker, p.weight]] : []))),
		input.maxWeight ?? Infinity
	);

	const problems: string[] = [];
	let total = 0;
	const sized = input.positions.map((p) => {
		const close = closes.get(p.ticker);
		const weight = weights.get(p.ticker);
		const kept = held.get(p.ticker);
		let shares = 0;
		if (close === undefined) {
			problems.push(`${p.ticker} has no closing price yet`);
		} else if (weight !== undefined) {
			shares = sharesFor(weight, portfolio.size, close);
			if (!shares) problems.push(`one share of ${p.ticker} costs more than its weight allows`);
		} else if (kept?.side === p.side) {
			shares = kept.shares;
		} else {
			problems.push(`${p.ticker} is new on this side and needs a weight`);
		}
		total += ((shares * (close ?? 0)) / portfolio.size) * 100;
		return { ticker: p.ticker, side: p.side, shares, thesis: p.thesis, exit: p.exit };
	});
	if (problems.length) throw new ServiceError(`Not submitted: ${problems.join('; ')}.`);
	if (total > MAX_TOTAL) {
		throw new ServiceError(
			`Not submitted: the positions add up to ${total.toFixed(1)}% of the portfolio's size. ` +
				`Lower the weights to about 100% in total.`
		);
	}

	const id = await replacePending(portfolio.id, sized, now);
	const updated = await viewPortfolio(portfolio, now);
	return { rebalance: updated.pending.find((p) => p.id === id)!, total };
}

type SizedPosition = Position & { thesis?: string; exit?: string };

async function replacePending(
	portfolioId: number,
	target: SizedPosition[],
	now: Date
): Promise<number> {
	const effectiveDate = effectiveDateFor(now);
	return db.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(1, ${portfolioId})`);
		const recorded = await recordedReasoning(tx, portfolioId);
		const positions = target.map((p) => {
			const before = recorded.get(p.ticker);
			const inherited = before?.side === p.side ? before : undefined;
			return {
				...p,
				thesis: p.thesis ?? inherited?.thesis ?? '',
				exit: p.exit ?? inherited?.exit ?? ''
			};
		});
		const missing = positions.filter((p) => !p.thesis || !p.exit).map((p) => p.ticker);
		if (missing.length) {
			throw new ServiceError(
				`Not submitted: new or flipped positions need a thesis and an exit plan: ${missing.join(', ')}.`
			);
		}

		await tx
			.delete(rebalances)
			.where(
				and(
					eq(rebalances.portfolioId, portfolioId),
					eq(rebalances.effectiveDate, effectiveDate),
					eq(rebalances.status, 'pending')
				)
			);
		const [created] = await tx
			.insert(rebalances)
			.values({ portfolioId, effectiveDate })
			.returning({ id: rebalances.id });
		if (positions.length) {
			await tx
				.insert(rebalancePositions)
				.values(positions.map((p) => ({ ...p, rebalanceId: created.id })));
		}
		return created.id;
	});
}

/** The reasoning of the two latest rebalances: a pending one and the target it replaces. */
async function recordedReasoning(
	tx: Tx,
	portfolioId: number
): Promise<Map<string, TargetPosition>> {
	const latest = await tx
		.select({ id: rebalances.id })
		.from(rebalances)
		.where(eq(rebalances.portfolioId, portfolioId))
		.orderBy(desc(rebalances.effectiveDate))
		.limit(2);
	const byTicker = new Map<string, TargetPosition>();
	for (const { id } of latest.reverse()) {
		const rows = await tx
			.select()
			.from(rebalancePositions)
			.where(eq(rebalancePositions.rebalanceId, id));
		for (const row of rows) byTicker.set(row.ticker, row);
	}
	return byTicker;
}

/** Deletes a pending rebalance whose close has not happened yet. */
export async function cancelPendingRebalance(
	portfolioId: number,
	rebalanceId: number,
	now = new Date()
): Promise<void> {
	const [row] = await db
		.select()
		.from(rebalances)
		.where(and(eq(rebalances.id, rebalanceId), eq(rebalances.portfolioId, portfolioId)));
	if (!row || row.status !== 'pending') throw new ServiceError('These orders do not exist.', 404);
	if (now >= closeAt(row.effectiveDate)) {
		throw new ServiceError(
			'The close has already happened, so these orders can no longer be cancelled.',
			409
		);
	}
	await db.delete(rebalances).where(eq(rebalances.id, rebalanceId));
}
