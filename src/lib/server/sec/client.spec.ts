import { describe, expect, it } from 'vitest';
import { announcementsIn, latestResult, type Fact } from './client';

const year = (end: string, val: number, filed = end, form = '10-K'): Fact => ({
	start: `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`,
	end,
	val,
	form,
	filed
});
const balance = (end: string, val: number, filed = end): Fact => ({
	end,
	val,
	form: '10-K',
	filed
});

describe('latestResult', () => {
	it('takes the latest full year and the equity at its end', () => {
		const quarter: Fact = {
			start: '2026-01-01',
			end: '2026-09-30',
			val: 9,
			form: '10-Q',
			filed: '2026-10-20'
		};
		expect(
			latestResult(
				[[year('2024-12-31', 5), year('2025-12-31', 7), quarter]],
				[[balance('2025-12-31', 70), balance('2026-09-30', 90)]]
			)
		).toEqual({ yearEnd: '2025-12-31', netIncome: 7, equity: 70 });
	});

	it('uses the other tag when a company stopped reporting the first one', () => {
		expect(
			latestResult(
				[[year('2024-11-03', 6)], [year('2026-11-01', 45)]],
				[[balance('2019-11-03', 25)], [balance('2026-11-01', 112)]]
			)
		).toEqual({ yearEnd: '2026-11-01', netIncome: 45, equity: 112 });
	});

	it('prefers the first tag and the last filing of the same year', () => {
		expect(
			latestResult(
				[
					[year('2025-12-31', 12, '2026-02-01'), year('2025-12-31', 11, '2026-05-01', '10-K/A')],
					[year('2025-12-31', 13)]
				],
				[[], []]
			)
		).toEqual({ yearEnd: '2025-12-31', netIncome: 11, equity: null });
	});

	it('is null without an annual report', () => {
		expect(latestResult([[], []], [[], []])).toBeNull();
	});
});

describe('announcementsIn', () => {
	it('lists the Forms 8-K since a time with their items and address', () => {
		const filings = {
			form: ['4', '8-K', '10-Q', '8-K'],
			items: ['', '2.02,9.01', '', '5.02'],
			acceptanceDateTime: [
				'2026-11-03T21:00:00.000Z',
				'2026-11-02T21:30:23.000Z',
				'2026-11-02T21:40:00.000Z',
				'2026-08-01T12:00:00.000Z'
			],
			accessionNumber: ['a-1', '0000320193-26-000024', 'a-3', 'a-4']
		};
		expect(announcementsIn(320193, filings, new Date('2026-10-01T00:00:00Z'))).toEqual([
			{
				at: new Date('2026-11-02T21:30:23.000Z'),
				items: ['2.02', '9.01'],
				url: 'https://www.sec.gov/Archives/edgar/data/320193/000032019326000024/0000320193-26-000024-index.htm'
			}
		]);
	});
});
