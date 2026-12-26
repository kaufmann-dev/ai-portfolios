import { MASSIVE_API_KEY } from '$app/env/private';
import { newYorkTime } from '../market/calendar';

const BASE_URL = 'https://api.massive.com';
const PAGE_LIMIT = 5000;
const MAX_PAGES = 20;
const TIMEOUT_MS = 30_000;
/** Time between requests once Massive has refused one: the free plan allows five a minute. */
const PACED_MS = 12_500;
/** How long a refused request waits before it is sent again, and how often. */
const REFUSED_WAIT_MS = 15_000;
const MAX_ATTEMPTS = 20;

export class MassiveError extends Error {
	constructor(
		message: string,
		readonly status: number | null
	) {
		super(message);
	}
}

type Json = Record<string, unknown>;

let spacing = 0;
let nextStart = 0;

/** Waits for this request's place in line. Unpaced until the first 429, so paid plans run freely. */
async function takeTurn(): Promise<void> {
	const start = Math.max(Date.now(), nextStart);
	nextStart = start + spacing;
	if (start > Date.now()) await new Promise((r) => setTimeout(r, start - Date.now()));
}

async function getJson(url: string): Promise<Json> {
	for (let attempt = 1; ; attempt++) {
		await takeTurn();
		let response: Response;
		try {
			response = await fetch(url, {
				headers: { Authorization: `Bearer ${MASSIVE_API_KEY}` },
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});
		} catch (error) {
			throw new MassiveError(`Massive could not be reached: ${(error as Error).message}`, null);
		}
		if (response.status === 429 && attempt < MAX_ATTEMPTS) {
			spacing = PACED_MS;
			nextStart = Math.max(nextStart, Date.now() + REFUSED_WAIT_MS);
			continue;
		}
		if (!response.ok) {
			const refused = response.status === 401 || response.status === 403;
			throw new MassiveError(
				refused
					? `Massive did not accept the API key for ${new URL(url).pathname}.`
					: `Massive ${new URL(url).pathname} responded ${response.status}.`,
				response.status
			);
		}
		return (await response.json()) as Json;
	}
}

function buildUrl(path: string, params: Record<string, string | number> = {}): string {
	const url = new URL(path, BASE_URL);
	for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
	return url.toString();
}

/** Every page of a listing. Throws rather than return a truncated listing. */
async function paginate(path: string, params: Record<string, string | number>): Promise<Json[]> {
	const results: Json[] = [];
	let url: string | undefined = buildUrl(path, params);
	for (let page = 0; url; page++) {
		if (page === MAX_PAGES) throw new MassiveError(`Massive ${path} has too many pages`, null);
		const body = await getJson(url);
		results.push(...((body.results as Json[] | undefined) ?? []));
		url = typeof body.next_url === 'string' ? body.next_url : undefined;
	}
	return results;
}

function positive(value: unknown): number | null {
	return typeof value === 'number' && value > 0 ? value : null;
}

export interface DailyBar {
	open: number;
	high: number;
	low: number;
	close: number;
	volume: number;
}

/**
 * Unadjusted daily bars of every U.S. stock on one session. Empty when Massive has no data for the
 * session; null while the account's plan does not serve it yet (the free plan has a delay).
 */
export async function fetchGroupedBars(date: string): Promise<Map<string, DailyBar> | null> {
	let body: Json;
	try {
		body = await getJson(
			buildUrl(`/v2/aggs/grouped/locale/us/market/stocks/${date}`, { adjusted: 'false' })
		);
	} catch (error) {
		if (error instanceof MassiveError && error.status === 403) return null;
		throw error;
	}
	const bars = new Map<string, DailyBar>();
	for (const bar of (body.results as Json[] | undefined) ?? []) {
		const close = positive(bar.c);
		if (typeof bar.T !== 'string' || close === null) continue;
		bars.set(bar.T, {
			open: positive(bar.o) ?? close,
			high: positive(bar.h) ?? close,
			low: positive(bar.l) ?? close,
			close,
			volume: positive(bar.v) ?? 0
		});
	}
	return bars;
}

export interface SplitEvent {
	ticker: string;
	/** The first session that trades at the split-adjusted price. */
	date: string;
	splitFrom: number;
	splitTo: number;
}

/** Splits and stock dividends that take effect before the open of a session from `from` to `to`. */
export async function fetchSplits(from: string, to = from): Promise<SplitEvent[]> {
	const rows = await paginate('/stocks/v1/splits', {
		'execution_date.gte': from,
		'execution_date.lte': to,
		limit: PAGE_LIMIT
	});
	return rows.flatMap((row) => {
		const splitFrom = positive(row.split_from);
		const splitTo = positive(row.split_to);
		return typeof row.ticker === 'string' &&
			typeof row.execution_date === 'string' &&
			splitFrom !== null &&
			splitTo !== null
			? [{ ticker: row.ticker, date: row.execution_date, splitFrom, splitTo }]
			: [];
	});
}

export interface DividendEvent {
	ticker: string;
	/** The ex-dividend date. */
	date: string;
	cashAmount: number;
}

/** USD cash dividends of every ticker with an ex-dividend date of `date`. */
export async function fetchDividends(date: string): Promise<DividendEvent[]> {
	const rows = await paginate('/stocks/v1/dividends', {
		ex_dividend_date: date,
		limit: PAGE_LIMIT
	});
	return rows.flatMap((row) => {
		const cashAmount = positive(row.cash_amount);
		return typeof row.ticker === 'string' &&
			typeof row.ex_dividend_date === 'string' &&
			cashAmount !== null &&
			(row.currency === undefined || row.currency === 'USD')
			? [{ ticker: row.ticker, date: row.ex_dividend_date, cashAmount }]
			: [];
	});
}

export interface ListedTicker {
	ticker: string;
	name: string;
	type: string | null;
}

/** Every active U.S.-listed stock and ETF (about a dozen pages). */
export async function fetchTickerList(): Promise<ListedTicker[]> {
	const rows = await paginate('/v3/reference/tickers', {
		market: 'stocks',
		active: 'true',
		limit: 1000
	});
	return rows.flatMap((r) =>
		typeof r.ticker === 'string'
			? [
					{
						ticker: r.ticker,
						name: typeof r.name === 'string' ? r.name : r.ticker,
						type: typeof r.type === 'string' ? r.type : null
					}
				]
			: []
	);
}

export interface CompanyDetails {
	/** SEC company number. */
	cik: number | null;
	/** SEC industry code. */
	sic: number | null;
	/** Value of all the company's shares, across share classes. */
	marketCap: number | null;
}

/** Size and industry of the company behind a ticker, or null when Massive does not know it. */
export async function fetchCompany(ticker: string): Promise<CompanyDetails | null> {
	let body: Json;
	try {
		body = await getJson(buildUrl(`/v3/reference/tickers/${encodeURIComponent(ticker)}`));
	} catch (error) {
		if (error instanceof MassiveError && error.status === 404) return null;
		throw error;
	}
	const row = (body.results ?? {}) as Json;
	return {
		cik: Number(row.cik) || null,
		sic: Number(row.sic_code) || null,
		marketCap: positive(row.market_cap)
	};
}

export interface MarketClosure {
	date: string;
	name: string;
	/** New York closing time of a shortened session, or null when the exchange is closed. */
	closesAt: string | null;
}

/** The holidays and early closes the NYSE has announced for about the next year. */
export async function fetchMarketClosures(): Promise<MarketClosure[]> {
	const rows = (await getJson(buildUrl('/v1/marketstatus/upcoming'))) as unknown as Json[];
	return rows.flatMap((row): MarketClosure[] => {
		if (row.exchange !== 'NYSE' || typeof row.date !== 'string') return [];
		const name = typeof row.name === 'string' ? row.name : 'Holiday';
		if (row.status === 'closed') return [{ date: row.date, name, closesAt: null }];
		if (row.status !== 'early-close' || typeof row.close !== 'string') return [];
		return [{ date: row.date, name, closesAt: newYorkTime(new Date(row.close)) }];
	});
}
