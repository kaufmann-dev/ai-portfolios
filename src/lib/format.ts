import type { Order } from './server/portfolio/types.js';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wholeUsd = new Intl.NumberFormat('en-US', {
	style: 'currency',
	currency: 'USD',
	maximumFractionDigits: 0
});
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const price = new Intl.NumberFormat('en-US', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 2
});
const pennyPrice = new Intl.NumberFormat('en-US', {
	minimumFractionDigits: 2,
	maximumFractionDigits: 4
});

export function formatMoney(value: number): string {
	return usd.format(value);
}

/** Money without cents: `$30,000`. */
export function formatDollars(value: number): string {
	return wholeUsd.format(value).replace('-', '−');
}

/** Money with an explicit sign, for profits and losses. */
export function formatSignedMoney(value: number, cents = true): string {
	const format = cents ? usd : wholeUsd;
	const text = format.format(Math.abs(value));
	if (text === format.format(0)) return text;
	return `${value > 0 ? '+' : '−'}${text}`;
}

export function formatPrice(value: number): string {
	return (value < 1 ? pennyPrice : price).format(value);
}

export function formatNumber(value: number): string {
	return integer.format(value);
}

/** Percentage with an explicit sign, from a fraction (0.0123 -> +1.23%). */
export function formatSignedPct(value: number): string {
	const pct = Math.round(value * 10_000) / 100;
	if (pct === 0) return '0.00%';
	return `${pct > 0 ? '+' : '−'}${Math.abs(pct).toFixed(2)}%`;
}

export function formatPct(value: number): string {
	return `${(value * 100).toFixed(2)}%`.replace('-', '−');
}

/** `2026-09-25` -> `Sep 25, 2026`. */
export function formatDate(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'UTC'
	});
}

/** For days close to today: `2026-09-25` -> `Fri, Sep 25`. */
export function formatDay(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** Times are shown in market time, so that server and browser render the same text. */
function inNewYork(value: Date, options: Intl.DateTimeFormatOptions): string {
	return value.toLocaleString('en-US', {
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'America/New_York',
		...options
	});
}

export function formatDateTime(value: Date): string {
	return `${inNewYork(value, { month: 'short', day: 'numeric', year: 'numeric' })} ET`;
}

/** For moments close to now: `Fri, Sep 25, 4:30 PM ET`. */
export function formatMoment(value: Date): string {
	return `${inNewYork(value, { weekday: 'short', month: 'short', day: 'numeric' })} ET`;
}

export function formatClock(value: Date): string {
	return inNewYork(value, {});
}

export function formatDuration(from: Date, to: Date): string {
	const seconds = Math.round((to.getTime() - from.getTime()) / 1000);
	return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
	return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

/** Text color of a signed value; always paired with a +/− sign in the text. */
export function toneClass(value: number): string {
	if (value > 0.000_05) return 'text-success';
	if (value < -0.000_05) return 'text-destructive';
	return '';
}

export const ORDER_LABELS = {
	buy: 'Buy',
	sell: 'Sell',
	sell_short: 'Sell short',
	buy_to_cover: 'Buy to cover'
} as const;

const FILLED_LABELS = {
	buy: 'Bought',
	sell: 'Sold',
	sell_short: 'Sold short',
	buy_to_cover: 'Covered'
} as const;

const TICKERS_SHOWN = 4;

/** Orders in one line, such as `Bought CRDO, TLN · Sold HUT`. */
export function summarizeOrders(orders: Order[], filled: boolean): string {
	const labels = filled ? FILLED_LABELS : ORDER_LABELS;
	return [...Map.groupBy(orders, (o) => o.action)]
		.map(([action, list]) => {
			const more = list.length - TICKERS_SHOWN;
			const tickers = list.slice(0, more > 1 ? TICKERS_SHOWN : undefined).map((o) => o.ticker);
			return `${labels[action]} ${tickers.join(', ')}${more > 1 ? ` and ${more} more` : ''}`;
		})
		.join(' · ');
}
