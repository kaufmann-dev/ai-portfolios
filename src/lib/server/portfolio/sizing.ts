/** Turns weights into whole shares. Weights are in percent of a portfolio's size. */

/** Spreads what exceeds `max` over the smaller weights in proportion to them. */
export function capWeights(weights: Map<string, number>, max: number): Map<string, number> {
	const result = new Map(weights);
	for (;;) {
		const over = [...result].filter(([, w]) => w > max + 1e-9);
		const under = [...result].filter(([, w]) => w < max - 1e-9);
		if (!over.length) return result;
		const excess = over.reduce((sum, [, w]) => sum + w - max, 0);
		const base = under.reduce((sum, [, w]) => sum + w, 0);
		for (const [key] of over) result.set(key, max);
		for (const [key, w] of under) result.set(key, w + (excess * w) / base);
	}
}

/** The whole number of shares closest to a weight. */
export function sharesFor(weight: number, size: number, price: number): number {
	return Math.round(((weight / 100) * size) / price);
}
