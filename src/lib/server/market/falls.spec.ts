import { describe, expect, it } from 'vitest';
import { FALL_SESSIONS, measureFalls, USUAL_SESSIONS, type Share } from './falls';

/** Closes that follow daily changes, starting at 100. */
function closesOf(changes: number[]): number[] {
	const closes = [100];
	for (const change of changes) closes.push(closes[closes.length - 1] * (1 + change));
	return closes;
}
const usual = Array.from({ length: USUAL_SESSIONS }, (_, i) => (i % 2 ? 0.01 : -0.01));
const flat = usual.map(() => 0);
const last = (change: number) => new Array<number>(FALL_SESSIONS).fill(change);

const share = (ticker: string, changes: number[], industry = 'Software'): Share => ({
	ticker,
	industry,
	closes: closesOf(changes)
});
const peers = (count: number, change: number, industry = 'Software') =>
	Array.from({ length: count }, (_, i) =>
		share(`${industry}${i}`, [...flat, ...last(change)], industry)
	);
const find = (shares: Share[], ticker = 'FELL') =>
	measureFalls(shares, 'Other').find((f) => f.share.ticker === ticker);

describe('measureFalls', () => {
	it('measures a fall in standard deviations of the usual distance from the industry', () => {
		const fall = find([share('FELL', [...usual, ...last(-0.02)]), ...peers(6, 0)])!;
		expect(fall.change).toBeCloseTo(0.98 ** 5 - 1, 10);
		expect(fall.industryChange).toBeCloseTo(0, 10);
		const deviation = 0.01 * Math.sqrt(60 / 59);
		expect(fall.sigma).toBeCloseTo(-0.1 / (deviation * Math.sqrt(5)), 6);
	});

	it('names the session that fell furthest behind the industry', () => {
		const recent = [-0.01, -0.02, -0.08, 0.01, -0.02];
		const fall = find([share('FELL', [...usual, ...recent]), ...peers(6, 0)])!;
		expect(fall.worst.index).toBe(USUAL_SESSIONS + 3);
		expect(fall.worst.change).toBeCloseTo(-0.08, 10);
	});

	it('does not count a fall that the whole industry shares', () => {
		const fall = find([share('FELL', [...usual, ...last(-0.02)]), ...peers(6, -0.02)])!;
		expect(fall.industryChange).toBeCloseTo(fall.change, 10);
		expect(fall.sigma).toBeCloseTo(0, 10);
	});

	it('compares with all companies if the industry is too small or a mixed bag', () => {
		const rest = peers(6, -0.02, 'Banks');
		const all = (-0.02 * 6 + -0.02) / 7;
		for (const industry of ['Coal', 'Other']) {
			const fall = find([share('FELL', [...usual, ...last(-0.02)], industry), ...rest])!;
			expect(fall.industryChange).toBeCloseTo((1 + all) ** 5 - 1, 10);
		}
	});

	it('leaves out shares without a price in the latest sessions or without enough history', () => {
		const halted = share('FELL', [...usual, ...last(-0.02)]);
		halted.closes[halted.closes.length - 1] = null;
		expect(find([halted, ...peers(6, 0)])).toBeUndefined();
		const listed = share('FELL', [...usual, ...last(-0.02)]);
		listed.closes.fill(null, 0, 50);
		expect(find([listed, ...peers(6, 0)])).toBeUndefined();
	});
});
