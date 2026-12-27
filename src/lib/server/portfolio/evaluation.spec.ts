import { describe, expect, it } from 'vitest';
import { lastOfWeeks, measurePhases, summarizeOutcomes } from './evaluation';

describe('summarizeOutcomes', () => {
	it('averages positions and leaves out unknown comparisons', () => {
		const summary = summarizeOutcomes([
			{ return: 0.1, excess: 0.04 },
			{ return: -0.02, excess: -0.02 },
			{ return: 0.04, excess: null },
			{ return: 0, excess: 0.01 }
		])!;
		expect(summary.count).toBe(4);
		expect(summary.won).toBe(0.5);
		expect(summary.averageReturn).toBeCloseTo(0.03, 10);
		expect(summary.beatMarket).toBeCloseTo(2 / 3, 10);
		expect(summary.averageExcess).toBeCloseTo(0.01, 10);
	});

	it('has nothing to say without positions', () => {
		expect(summarizeOutcomes([])).toBeNull();
	});
});

describe('measurePhases', () => {
	const series = [
		{ date: '2026-12-01', index: 1, marketIndex: 1 },
		{ date: '2026-12-02', index: 1.1, marketIndex: 1.02 },
		{ date: '2026-12-03', index: 1.21, marketIndex: 1.02 },
		{ date: '2026-12-04', index: 1.089, marketIndex: 1.0404 }
	];
	const review = (session: string, version: number) => ({ session, version });
	const measure = (reviews: { session: string; version: number }[]) =>
		measurePhases(reviews, (r) => String(r.version), series);

	it('measures each version from its first fill to that of the next one', () => {
		const phases = measure([
			review('2026-11-30', 1),
			review('2026-12-01', 1),
			review('2026-12-02', 2)
		]);
		expect(phases.map((p) => [p.from, p.to, p.reviews.length])).toEqual([
			['2026-12-01', '2026-12-03', 2],
			['2026-12-03', '2026-12-04', 1]
		]);
		expect(phases[0].return).toBeCloseTo(0.21, 10);
		expect(phases[0].marketReturn).toBeCloseTo(0.02, 10);
		expect(phases[1].return).toBeCloseTo(-0.1, 10);
	});

	it('keeps a version apart that returns later', () => {
		expect(
			measure([review('2026-11-30', 1), review('2026-12-01', 2), review('2026-12-02', 1)])
		).toHaveLength(3);
	});

	it('does not measure a phase whose orders have not filled', () => {
		const phases = measure([review('2026-11-30', 1), review('2026-12-04', 2)]);
		expect(phases[0].to).toBe('2026-12-04');
		expect(phases[1]).toMatchObject({ from: null, return: null });
	});
});

describe('lastOfWeeks', () => {
	it('takes the last trading day of each week and the latest one', () => {
		// December 4 and 11 are Fridays, December 7 and 14 Mondays.
		const days = ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-11', '2026-12-14'];
		expect(lastOfWeeks(days.map((date) => ({ date }))).map((p) => p.date)).toEqual([
			'2026-12-04',
			'2026-12-11',
			'2026-12-14'
		]);
	});
});
