/** Pure figures that help to judge a strategy: how its positions did, and each phase of it. */

export interface Outcome {
	/** Return of the position. */
	return: number;
	/** Return beyond the S&P 500 over the same time, or null while that is unknown. */
	excess: number | null;
}

export interface OutcomeSummary {
	count: number;
	/** Part of the positions with a gain. */
	won: number;
	averageReturn: number;
	/** Part of the positions that did better than the S&P 500, and by how much they did on average. */
	beatMarket: number | null;
	averageExcess: number | null;
}

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Null without positions. Each position counts the same, whatever its size. */
export function summarizeOutcomes(outcomes: Outcome[]): OutcomeSummary | null {
	if (!outcomes.length) return null;
	const excesses = outcomes.flatMap((o) => (o.excess === null ? [] : [o.excess]));
	return {
		count: outcomes.length,
		won: outcomes.filter((o) => o.return > 0).length / outcomes.length,
		averageReturn: average(outcomes.map((o) => o.return)),
		beatMarket: excesses.length ? excesses.filter((e) => e > 0).length / excesses.length : null,
		averageExcess: excesses.length ? average(excesses) : null
	};
}

export interface IndexPoint {
	date: string;
	/** Growth of 1. */
	index: number;
	marketIndex: number | null;
}

export interface Phase<T> {
	/** The reviews of the phase, oldest first. */
	reviews: T[];
	/** The close from which its decisions counted; null if that is still to come. */
	from: string | null;
	to: string | null;
	return: number | null;
	marketReturn: number | null;
}

/**
 * Splits a portfolio's reviews, oldest first, into phases with the same `key`, such as the strategy
 * version and the model, and measures each one. A review counts from the first close after `session`,
 * at which its orders filled, until that of the next phase.
 */
export function measurePhases<T extends { session: string }>(
	reviews: T[],
	key: (review: T) => string,
	series: IndexPoint[]
): Phase<T>[] {
	const groups: T[][] = [];
	for (const review of reviews) {
		const latest = groups.at(-1);
		if (latest && key(latest[0]) === key(review)) latest.push(review);
		else groups.push([review]);
	}
	const starts = groups.map(([first]) => series.find((p) => p.date > first.session));
	return groups.map((group, i) => {
		const start = starts[i];
		const end = starts[i + 1] ?? series.at(-1);
		if (!start || !end) {
			return { reviews: group, from: null, to: null, return: null, marketReturn: null };
		}
		return {
			reviews: group,
			from: start.date,
			to: end.date,
			return: end.index / start.index - 1,
			marketReturn:
				start.marketIndex === null || end.marketIndex === null
					? null
					: end.marketIndex / start.marketIndex - 1
		};
	});
}

/** The last point of each calendar week. */
export function lastOfWeeks<T extends { date: string }>(series: T[]): T[] {
	const week = (date: string) => Math.floor((Date.parse(date) / 86_400_000 + 3) / 7);
	return series.filter(
		(p, i) => i === series.length - 1 || week(p.date) !== week(series[i + 1].date)
	);
}
