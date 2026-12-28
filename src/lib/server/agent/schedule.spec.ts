import { describe, expect, it } from 'vitest';
import { canStart, isDue, isReviewTime, nextReview, periodEnd } from './schedule';

describe('periodEnd', () => {
	it('finds the last session of the week or month, also around holidays', () => {
		expect(periodEnd('2026-12-16', 'daily')).toBe('2026-12-16');
		expect(periodEnd('2026-12-16', 'weekly')).toBe('2026-12-11');
		expect(periodEnd('2026-12-18', 'weekly')).toBe('2026-12-18');
		// Christmas Day 2026 is a Friday.
		expect(periodEnd('2026-12-24', 'weekly')).toBe('2026-12-24');
		// The first Mondays are December 7, January 4, February 1, and March 1.
		expect(periodEnd('2026-12-24', 'monthly')).toBe('2026-12-04');
		expect(periodEnd('2026-12-31', 'monthly')).toBe('2026-12-31');
		expect(periodEnd('2027-02-03', 'monthly')).toBe('2027-01-29');
		expect(periodEnd('2027-03-01', 'monthly')).toBe('2027-02-26');
		// The first Monday of September 2027 is Labor Day.
		expect(periodEnd('2027-09-02', 'monthly')).toBe('2027-07-30');
		expect(periodEnd('2027-09-03', 'monthly')).toBe('2027-09-03');
	});
});

describe('isDue', () => {
	it('always includes a new portfolio', () => {
		expect(isDue('monthly', '2026-12-16', { done: null, failed: null })).toBe(true);
	});

	it('runs once per period and catches up when a session was missed', () => {
		expect(isDue('daily', '2026-12-16', { done: '2026-12-15', failed: null })).toBe(true);
		expect(isDue('daily', '2026-12-16', { done: '2026-12-16', failed: null })).toBe(false);
		expect(isDue('monthly', '2026-12-31', { done: '2026-12-16', failed: null })).toBe(true);
		expect(isDue('monthly', '2027-01-06', { done: '2026-12-16', failed: null })).toBe(true);
		expect(isDue('monthly', '2027-01-06', { done: '2027-01-04', failed: null })).toBe(false);
	});

	it('repeats a failed run after the next session', () => {
		const failed = { done: '2026-11-30', failed: '2026-12-31' };
		expect(isDue('monthly', '2026-12-31', failed)).toBe(false);
		expect(isDue('monthly', '2027-01-04', failed)).toBe(true);
	});
});

describe('nextReview', () => {
	it('names the session that ends the current period', () => {
		const last = { done: '2026-12-24', failed: null };
		expect(nextReview('daily', '2026-12-24', last)).toBe('2026-12-28');
		expect(nextReview('weekly', '2026-12-24', last)).toBe('2026-12-31');
		expect(nextReview('monthly', '2026-12-24', last)).toBe('2026-12-31');
		expect(nextReview('monthly', '2026-12-31', { done: '2026-12-31', failed: null })).toBe(
			'2027-01-29'
		);
	});

	it('names the latest session when a review is due, and the next one after a failure', () => {
		expect(nextReview('monthly', '2026-12-24', { done: null, failed: null })).toBe('2026-12-24');
		expect(nextReview('monthly', '2026-12-24', { done: null, failed: '2026-12-24' })).toBe(
			'2026-12-28'
		);
	});
});

describe('isReviewTime', () => {
	it('waits for the day on which the orders fill', () => {
		// Friday evening, Sunday, and Monday at 12:59 and 13:00 in New York.
		expect(isReviewTime(new Date('2026-12-18T22:00:00Z'))).toBe(false);
		expect(isReviewTime(new Date('2026-12-20T15:00:00Z'))).toBe(false);
		expect(isReviewTime(new Date('2026-12-21T17:59:00Z'))).toBe(false);
		expect(isReviewTime(new Date('2026-12-21T18:00:00Z'))).toBe(true);
		// After the close, the next day counts.
		expect(isReviewTime(new Date('2026-12-21T21:30:00Z'))).toBe(false);
	});

	it('skips closed days', () => {
		expect(isReviewTime(new Date('2027-01-01T19:00:00Z'))).toBe(false);
		expect(isReviewTime(new Date('2027-01-04T18:00:00Z'))).toBe(true);
	});

	it('comes earlier on short days', () => {
		// December 24 closes at 13:00.
		expect(isReviewTime(new Date('2026-12-24T14:59:00Z'))).toBe(false);
		expect(isReviewTime(new Date('2026-12-24T15:00:00Z'))).toBe(true);
	});
});

describe('canStart', () => {
	it('waits for the closing prices of the last session', () => {
		// 17:00 in New York, an hour after the close of December 16.
		const evening = new Date('2026-12-16T22:00:00Z');
		expect(canStart(evening, '2026-12-15')).toBe(false);
		expect(canStart(evening, '2026-12-16')).toBe(true);
		expect(canStart(evening, null)).toBe(false);
	});

	it('leaves enough time before the close, also on short days', () => {
		expect(canStart(new Date('2026-12-16T20:10:00Z'), '2026-12-15')).toBe(true);
		expect(canStart(new Date('2026-12-16T20:20:00Z'), '2026-12-15')).toBe(false);
		// December 24 closes at 13:00.
		expect(canStart(new Date('2026-12-24T17:10:00Z'), '2026-12-23')).toBe(true);
		expect(canStart(new Date('2026-12-24T17:20:00Z'), '2026-12-23')).toBe(false);
	});

	it('runs on closed days for the next session', () => {
		expect(canStart(new Date('2026-12-25T18:00:00Z'), '2026-12-24')).toBe(true);
	});
});
