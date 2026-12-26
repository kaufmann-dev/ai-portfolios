import { describe, expect, it } from 'vitest';
import { capWeights, sharesFor } from './sizing';

describe('capWeights', () => {
	it('spreads the excess in proportion until every weight fits', () => {
		const capped = capWeights(new Map(Object.entries({ A: 50, B: 28, C: 20, D: 2 })), 30);
		expect(capped.get('A')).toBe(30);
		expect(capped.get('B')).toBe(30);
		// 20 and 2 share the remaining 40.
		expect(capped.get('C')).toBeCloseTo(30);
		expect(capped.get('D')).toBeCloseTo(10);
	});

	it('leaves weights that fit alone', () => {
		const weights = new Map([
			['A', 10],
			['B', 5]
		]);
		expect(capWeights(weights, 10)).toEqual(weights);
	});

	it('leaves the total lower when nothing can take the excess', () => {
		expect(capWeights(new Map([['A', 60]]), 20)).toEqual(new Map([['A', 20]]));
	});
});

describe('sharesFor', () => {
	it('rounds to the nearest whole share', () => {
		expect(sharesFor(10, 30_000, 181)).toBe(17);
		expect(sharesFor(5, 30_000, 8_000)).toBe(0);
	});
});
