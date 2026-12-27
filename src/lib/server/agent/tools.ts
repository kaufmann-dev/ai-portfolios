/** The tools Claude has during a review, next to web search. */
import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import type { RunStep } from '#lib/runs.js';
import { TICKER_PATTERN } from '#lib/schemas.js';
import { newYorkDate } from '../market/calendar';
import { FALL_SESSIONS } from '../market/falls';
import { INDUSTRY_NAMES, OTHER_INDUSTRY } from '../market/industries';
import {
	FIGURES,
	rankIndustries,
	screenCompanies,
	type Figure,
	type Filter
} from '../market/ranking';
import { loadCompanies } from '../services/companies';
import { ServiceError } from '../services/errors';
import { screenFalls } from '../services/falls';
import { getCompanyFigures, type FiguresResult } from '../services/figures';
import { getPriceHistory, screenMovers, type PriceHistory } from '../services/history';
import { submitTarget, type PendingRebalance, type Portfolio } from '../services/portfolios';
import { tickerNames } from '../services/tickers';
import type { Statement } from '../yahoo/client';

const SERVER = 'portfolio';

/** What a review ends with: a new portfolio, or none. */
export interface Decision {
	rebalance: PendingRebalance | null;
	rationale: string;
}

const round = (value: number | null, digits: number) =>
	value === null ? null : Number(value.toFixed(digits));
const price = (value: number | null) => round(value, 4);
/** A fraction as percent. */
const percent = (value: number | null) => round(value === null ? null : value * 100, 2);
const billions = (value: number | null) => round(value === null ? null : value / 1e9, 2);
const millions = (value: number) => round(value / 1e6, 1);
const wholeMillions = (value: number | null) => round(value === null ? null : value / 1e6, 0);

async function answer(fn: () => Promise<unknown>) {
	try {
		return { content: [{ type: 'text' as const, text: JSON.stringify(await fn()) }] };
	} catch (error) {
		if (!(error instanceof ServiceError)) console.error('[review] tool failed:', error);
		const text =
			error instanceof ServiceError
				? error.message
				: 'This failed inside the app, not because of your input. Try it once more. If it fails again, end the review.';
		return { isError: true, content: [{ type: 'text' as const, text }] };
	}
}

function historyOut(h: PriceHistory, name: string | undefined) {
	if ('error' in h) return h;
	return {
		ticker: h.ticker,
		name,
		asOf: h.asOf,
		dataFrom: h.historyFrom,
		close: price(h.close),
		changePct: percent(h.change),
		high52w: price(h.high52w),
		high52wDate: h.high52wDate,
		low52w: price(h.low52w),
		low52wDate: h.low52wDate,
		fromHigh52wPct: percent(h.fromHigh52w),
		average20: price(h.sma20),
		average50: price(h.sma50),
		average200: price(h.sma200),
		dailyVolatility20Pct: percent(h.volatility20),
		dailyVolatility60Pct: percent(h.volatility60),
		dollarVolume20Millions: millions(h.avgDollarVolume20),
		bars: {
			columns: ['date', 'open', 'high', 'low', 'close', 'volume'],
			rows: h.bars.map((b) => [
				b.date,
				price(b.open),
				price(b.high),
				price(b.low),
				price(b.close),
				Math.round(b.volume)
			])
		}
	};
}

function figuresOut(f: FiguresResult) {
	if ('error' in f) return f;
	const statement = (s: Statement) => [
		s.end,
		wholeMillions(s.revenue),
		wholeMillions(s.grossProfit),
		wholeMillions(s.operatingIncome),
		wholeMillions(s.netIncome),
		wholeMillions(s.operatingCashFlow),
		wholeMillions(s.capitalExpenditure),
		wholeMillions(s.stockCompensation)
	];
	return {
		ticker: f.ticker,
		name: f.name,
		industry: f.industry,
		marketValueBillionsUsd: billions(f.marketValue),
		priceToEarnings: {
			lastFourQuarters: round(f.priceToEarnings.past, 1),
			nextFiscalYear: round(f.priceToEarnings.expected, 1)
		},
		dividendYieldPct: percent(f.dividendYield),
		statements: {
			currency: f.currency,
			unit: 'millions',
			columns: [
				'end',
				'revenue',
				'grossProfit',
				'operatingIncome',
				'netIncome',
				'operatingCashFlow',
				'capitalExpenditure',
				'stockCompensation'
			],
			years: f.years.map(statement),
			quarters: f.quarters.map(statement),
			balance: f.balance && {
				end: f.balance.end,
				cash: wholeMillions(f.balance.cash),
				debt: wholeMillions(f.balance.debt),
				equity: wholeMillions(f.balance.equity)
			}
		},
		estimates: {
			epsCurrency: f.epsCurrency,
			columns: [
				'period',
				'end',
				'eps',
				'epsLow',
				'epsHigh',
				'epsYearAgo',
				'eps30DaysAgo',
				'eps90DaysAgo',
				'analysts',
				'revenueMillions',
				'revenueYearAgoMillions'
			],
			rows: f.estimates.map((e) => [
				e.period,
				e.end,
				round(e.eps, 2),
				round(e.epsLow, 2),
				round(e.epsHigh, 2),
				round(e.epsYearAgo, 2),
				round(e.eps30DaysAgo, 2),
				round(e.eps90DaysAgo, 2),
				e.analysts,
				wholeMillions(e.revenue),
				wholeMillions(e.revenueYearAgo)
			])
		},
		results: {
			columns: ['quarterEnd', 'eps', 'epsExpected'],
			rows: f.results.map((r) => [r.end, round(r.eps, 2), round(r.expected, 2)])
		},
		nextResults: f.nextResults,
		shortInterest: f.shortInterest && {
			date: f.shortInterest.date,
			percentOfFloat: percent(f.shortInterest.ofFloat),
			daysToCover: round(f.shortInterest.daysToCover, 1)
		},
		priceTargets: f.priceTargets && {
			average: price(f.priceTargets.average),
			low: price(f.priceTargets.low),
			high: price(f.priceTargets.high),
			analysts: f.priceTargets.analysts
		}
	};
}

/** What the items of a Form 8-K stand for. Item 9.01 only lists the attached files. */
const FORM_8K_ITEMS: Record<string, string> = {
	'1.01': 'material agreement signed',
	'1.02': 'material agreement ended',
	'1.03': 'bankruptcy',
	'1.05': 'cybersecurity incident',
	'2.01': 'acquisition or sale completed',
	'2.02': 'results',
	'2.03': 'new debt',
	'2.04': 'debt due early',
	'2.05': 'restructuring',
	'2.06': 'impairment',
	'3.01': 'possible delisting',
	'3.02': 'sale of new shares',
	'3.03': 'change to shareholder rights',
	'4.01': 'change of auditor',
	'4.02': 'earlier accounts no longer reliable',
	'5.01': 'change of control',
	'5.02': 'change of directors or officers',
	'5.03': 'change of bylaws or fiscal year',
	'5.07': 'votes of shareholders',
	'7.01': 'information for investors',
	'8.01': 'other event'
};

const ticker = z
	.string()
	.trim()
	.transform((t) => t.toUpperCase())
	.pipe(z.string().regex(TICKER_PATTERN, 'Not a valid ticker symbol.'));

const readOnly = { annotations: { readOnlyHint: true } };

/** What Claude can look up during a review. */
export const researchTools = [
	tool(
		'get_price_history',
		'Prices of up to 20 U.S. stocks or ETFs through the latest close, adjusted for splits: ' +
			'the close, the 52-week high and low, average closes over 20, 50, and 200 sessions, ' +
			'the standard deviation of daily returns, the average daily dollar volume, and daily bars.',
		{
			tickers: z.array(ticker).min(1).max(20),
			sessions: z
				.number()
				.int()
				.min(0)
				.max(260)
				.default(20)
				.describe('How many of the latest daily bars to include; 0 for the summary only.')
		},
		({ tickers, sessions }) =>
			answer(async () => {
				const names = await tickerNames(tickers);
				const histories = await getPriceHistory(tickers, sessions);
				return histories.map((h) => historyOut(h, names.get(h.ticker)));
			}),
		readOnly
	),
	tool(
		'get_company_figures',
		'Figures of up to 5 companies from Yahoo Finance: revenue, profit, and cash flow of the ' +
			'last fiscal years and quarters, cash and debt, estimates and how they changed, the ' +
			'last results against them, the date of the next ones, short interest, and price ' +
			'targets. Statements and estimates of foreign companies are often in another currency ' +
			'than the share price. A figure can be missing or wrong: confirm those a decision ' +
			'rests on in a release or filing of the company.',
		{ tickers: z.array(ticker).min(1).max(5) },
		({ tickers }) => answer(async () => (await getCompanyFigures(tickers)).map(figuresOut)),
		readOnly
	),
	tool(
		'screen_movers',
		'Finds unusually large recent moves among all U.S.-listed common stocks and ADRs, ' +
			'through the latest close. A move is a return over one or two sessions beyond that of ' +
			"the benchmark, in standard deviations of the stock's daily returns beyond the " +
			'benchmark over the 60 sessions before. Each stock appears once, with its largest ' +
			'move, strongest first.',
		{
			sessions: z
				.number()
				.int()
				.min(1)
				.max(20)
				.default(10)
				.describe('Only moves that ended within this many of the latest sessions.'),
			min_sigma: z.number().min(1).max(20).default(2).describe('Smallest move to list.'),
			direction: z.enum(['up', 'down', 'both']).default('both'),
			benchmark: ticker
				.default('SPY')
				.describe('ETF the moves are measured against: SPY, or a sector ETF.'),
			min_price: z.number().min(0).default(5).describe('Smallest latest close.'),
			min_dollar_volume: z
				.number()
				.min(0)
				.default(10_000_000)
				.describe('Smallest average daily dollar volume over 20 sessions.'),
			limit: z.number().int().min(1).max(200).default(50)
		},
		(input) =>
			answer(async () => {
				const result = await screenMovers({
					sessions: input.sessions,
					minSigma: input.min_sigma,
					direction: input.direction,
					benchmark: input.benchmark,
					minPrice: input.min_price,
					minDollarVolume: input.min_dollar_volume,
					limit: input.limit
				});
				return {
					asOf: result.asOf,
					benchmark: result.benchmark,
					movesSince: result.windowFrom,
					matches: result.matches,
					movers: result.movers.map((m) => ({
						ticker: m.ticker,
						name: m.name,
						moveEnded: m.eventDate,
						moveSessions: m.eventSessions,
						movePct: percent(m.move),
						beyondBenchmarkPct: percent(m.excess),
						sigma: round(m.sigma, 2),
						dailyVolatilityPct: percent(m.dailyVolatility),
						moveHigh: price(m.eventHigh),
						moveLow: price(m.eventLow),
						moveClose: price(m.eventClose),
						close: price(m.close),
						sinceMovePct: percent(m.sinceEvent),
						dollarVolume20Millions: millions(m.avgDollarVolume20)
					}))
				};
			}),
		readOnly
	),
	tool(
		'rank_industries',
		'Ranks the largest U.S. industries by momentum: the return of all their companies ' +
			'together, weighted by market value, from twelve months ago to one month ago. For ' +
			'each industry it lists the largest companies with `share`, their part in percent of ' +
			'the market value of the companies listed.',
		{
			industries: z
				.number()
				.int()
				.min(5)
				.max(48)
				.default(30)
				.describe('How many of the largest industries to rank.'),
			companies: z
				.number()
				.int()
				.min(1)
				.max(10)
				.default(3)
				.describe('How many of the largest companies to list per industry.')
		},
		(input) =>
			answer(async () => {
				const { asOf, companies } = await loadCompanies();
				const ranked = rankIndustries(companies, {
					count: input.industries,
					members: input.companies,
					exclude: OTHER_INDUSTRY
				});
				return {
					asOf,
					industries: ranked.map((r) => ({
						rank: r.rank,
						industry: r.industry,
						momentumPct: percent(r.momentum),
						companies: r.companies,
						marketValueBillions: billions(r.marketCap),
						largest: withShares(r.largest).map((c) => ({
							ticker: c.ticker,
							name: c.name,
							marketValueBillions: billions(c.marketCap),
							share: c.share
						}))
					}))
				};
			}),
		readOnly
	),
	tool(
		'screen_companies',
		'Finds companies by their figures among the 1,000 most traded U.S. companies. Return on ' +
			"equity is the profit of the latest fiscal year per dollar of shareholders' equity at " +
			'its end; none if the equity is negative. Momentum is the return from twelve months ago ' +
			'to one month ago. Sales, profit, and free cash flow are those of the twelve months to ' +
			'`reportedTo`, growth is against the twelve months before, and ratios of the price to a ' +
			'loss are missing. The figures come from SEC reports without a check by hand, and ' +
			"one-off gains and purchases of companies distort them. `share` is a company's part in " +
			'percent of the market value of the companies listed.',
		{
			within_largest: z
				.number()
				.int()
				.min(10)
				.max(900)
				.default(500)
				.describe('Only the this many largest companies.'),
			most_profitable: z
				.number()
				.min(1)
				.max(100)
				.optional()
				.describe(
					'Only this percentage of them, those with the highest return on equity. 20 keeps a fifth.'
				),
			industry: z.enum(INDUSTRY_NAMES).optional(),
			filters: z
				.array(
					z.object({
						figure: z.enum(FIGURES),
						min: z.number().optional(),
						max: z.number().optional()
					})
				)
				.max(FIGURES.length)
				.default([])
				.describe(
					'Limits in the unit the name says. All must hold, and a company without the figure ' +
						'is left out. belowHighPct is the distance from the 52-week high, 30 for 30% below it.'
				),
			sort_by: z.enum(['size', ...FIGURES]).default('size'),
			order: z.enum(['highest', 'lowest']).default('highest').describe('Which come first.'),
			limit: z.number().int().min(1).max(200).default(30)
		},
		(input) =>
			answer(async () => {
				const { asOf, companies } = await loadCompanies();
				const result = screenCompanies(companies, {
					withinLargest: input.within_largest,
					mostProfitable: input.most_profitable && input.most_profitable / 100,
					industry: input.industry,
					filters: input.filters,
					sortBy: input.sort_by === 'size' ? 'marketValueBillions' : input.sort_by,
					lowestFirst: input.order === 'lowest',
					limit: input.limit
				});
				return {
					asOf,
					matches: result.matches,
					companies: withShares(result.companies).map((c) => ({
						ticker: c.ticker,
						name: c.name,
						industry: c.industry,
						sizeRank: c.sizeRank,
						share: c.share,
						profitabilityRank: c.profitabilityRank,
						fiscalYearEnd: c.yearEnd,
						profitBillions: billions(c.netIncome),
						reportedTo: c.recent?.end ?? null,
						...Object.fromEntries(FIGURES.map((name) => [name, round(c.figures[name], 2)]))
					}))
				};
			}),
		readOnly
	),
	tool(
		'screen_falls',
		`Finds companies whose shares did much worse than the rest of their industry over the ` +
			`latest ${FALL_SESSIONS} sessions although they published no results, worst first. It ` +
			'covers the 1,000 most traded U.S. companies. `sigma` is the difference from the other ' +
			'companies of the industry in standard deviations of the usual difference, and ' +
			'`worstDay` the day on which the share fell furthest behind them. ' +
			'`announcements` are the Forms 8-K the company filed since the last session before the fall.',
		{
			min_sigma: z.number().min(1).max(10).default(2).describe('Smallest fall to list.'),
			limit: z.number().int().min(1).max(30).default(10)
		},
		(input) =>
			answer(async () => {
				const { asOf, companies } = await screenFalls({
					minSigma: input.min_sigma,
					limit: input.limit
				});
				return {
					asOf,
					companies: companies.map(({ share: c, ...fall }) => ({
						ticker: c.ticker,
						name: c.name,
						industry: c.industry,
						sigma: round(fall.sigma, 2),
						changePct: percent(fall.change),
						industryChangePct: percent(fall.industryChange),
						worstDay: { date: fall.worstDay, changePct: percent(fall.worst.change) },
						close: price(c.close),
						marketValueBillions: billions(c.marketCap),
						dollarVolume20Millions: millions(c.dollarVolume),
						lastResults: newYorkDate(fall.lastResults),
						announcements: fall.announcements.map((a) => ({
							date: newYorkDate(a.at),
							about: a.items.flatMap((item) => FORM_8K_ITEMS[item] ?? []),
							url: a.url
						}))
					}))
				};
			}),
		readOnly
	)
];

/** The tools for one review. `decide` records each decision; a later one replaces an earlier. */
export function reviewTools(portfolio: Portfolio, decide: (decision: Decision) => Promise<void>) {
	return createSdkMcpServer({
		name: SERVER,
		alwaysLoad: true,
		tools: [
			...researchTools,
			tool(
				'submit_portfolio',
				'Submits the complete new portfolio. Holdings you leave out are closed. It fills at the ' +
					'close named in the task and replaces an earlier submission for that close. The ' +
					'answer shows the resulting orders and the total in percent of the size.',
				{
					positions: z
						.array(
							z.object({
								ticker,
								side: z.enum(['long', 'short']).default('long'),
								weight: z
									.number()
									.positive()
									.max(100)
									.optional()
									.describe(
										"Percent of the portfolio's size. Omit it to keep the shares already held."
									),
								thesis: z
									.string()
									.trim()
									.min(1)
									.max(4000)
									.optional()
									.describe(
										'Why the position is held. Required for a new position; omit it to keep the recorded one.'
									),
								exit: z
									.string()
									.trim()
									.min(1)
									.max(2000)
									.optional()
									.describe('When the position will be closed. Required and kept like the thesis.')
							})
						)
						.max(200),
					max_weight: z
						.number()
						.min(1)
						.max(100)
						.optional()
						.describe(
							'Largest weight of one position. The app spreads what exceeds it over the other ' +
								'stated weights in proportion to them.'
						),
					rationale: z
						.string()
						.trim()
						.min(1)
						.max(20_000)
						.describe('What changed and why, and the state of the portfolio as a whole.')
				},
				(input) =>
					answer(async () => {
						const { rebalance, total } = await submitTarget(portfolio, {
							positions: input.positions,
							maxWeight: input.max_weight
						});
						await decide({ rebalance, rationale: input.rationale });
						return {
							fillsAtCloseOf: rebalance.effectiveDate,
							totalPct: round(total, 1),
							positions: rebalance.positions.map((p) => `${p.ticker} ${p.side} ${p.shares}`),
							orders: rebalance.orders.map((o) => `${o.action} ${o.shares} ${o.ticker}`)
						};
					})
			),
			tool(
				'keep_portfolio',
				'Ends the review without a trade. A submission already waiting for the close stays.',
				{
					rationale: z
						.string()
						.trim()
						.min(1)
						.max(20_000)
						.describe('What you checked and why nothing changes.')
				},
				({ rationale }) =>
					answer(async () => {
						await decide({ rebalance: null, rationale });
						return 'Recorded.';
					})
			)
		]
	});
}

/** Adds each company's part, in percent, of the market value of all in the list. */
function withShares<T extends { marketCap: number }>(companies: T[]): (T & { share: number })[] {
	const total = companies.reduce((sum, c) => sum + c.marketCap, 0);
	return companies.map((c) => ({ ...c, share: Number(((c.marketCap / total) * 100).toFixed(2)) }));
}

const FIGURE_NAMES: Record<Figure, string> = {
	marketValueBillions: 'market value in billions',
	returnOnEquityPct: 'return on equity in %',
	momentumPct: 'momentum in %',
	priceToEarnings: 'price to earnings',
	priceToSales: 'price to sales',
	priceToFreeCashFlow: 'price to free cash flow',
	salesGrowthPct: 'sales growth in %',
	profitGrowthPct: 'profit growth in %',
	profitMarginPct: 'profit margin in %',
	equityToAssetsPct: 'equity to assets in %',
	belowHighPct: 'distance from the 52-week high in %'
};

function describeFilter({ figure, min, max }: Filter): string {
	const name = FIGURE_NAMES[figure] ?? figure;
	if (min !== undefined && max !== undefined) return `${name} ${min} to ${max}`;
	return max !== undefined ? `${name} up to ${max}` : `${name} from ${min ?? 0}`;
}

/** A tool call in words, for the page of the run. */
export function describeStep(
	name: string,
	input: Record<string, unknown>
): Pick<RunStep, 'kind' | 'text'> {
	switch (name.replace(`mcp__${SERVER}__`, '')) {
		case 'WebSearch':
			return { kind: 'search', text: String(input.query ?? '') };
		case 'WebFetch':
			return { kind: 'page', text: String(input.url ?? '') };
		case 'get_price_history':
			return { kind: 'data', text: `Prices of ${[input.tickers ?? []].flat().join(', ')}` };
		case 'get_company_figures':
			return { kind: 'data', text: `Figures of ${[input.tickers ?? []].flat().join(', ')}` };
		case 'screen_movers':
			return { kind: 'data', text: 'Unusually large moves' };
		case 'rank_industries':
			return { kind: 'data', text: 'Industries by momentum' };
		case 'screen_companies':
			return {
				kind: 'data',
				text: [
					`Companies by ${FIGURE_NAMES[input.sort_by as Figure] ?? 'size'}`,
					input.order === 'lowest' && 'lowest first',
					input.industry,
					input.most_profitable && `most profitable ${input.most_profitable}%`,
					...(Array.isArray(input.filters) ? (input.filters as Filter[]).map(describeFilter) : [])
				]
					.filter(Boolean)
					.join(', ')
			};
		case 'screen_falls':
			return { kind: 'data', text: 'Falls against the industry without results' };
		case 'submit_portfolio':
			return { kind: 'decision', text: 'New portfolio' };
		case 'keep_portfolio':
			return { kind: 'decision', text: 'No change' };
		default:
			return { kind: 'data', text: name };
	}
}
