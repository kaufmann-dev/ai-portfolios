import { describe, expect, it } from 'vitest';
import { announcementsIn } from './client';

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
