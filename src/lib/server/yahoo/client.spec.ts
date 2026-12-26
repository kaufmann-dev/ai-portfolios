import { describe, expect, it } from 'vitest';
import { readFigures, type Series, type Summary } from './client';

/** Yahoo's answer for KLA on December 26, 2026, shortened. */
const summary: Summary = {
	price: { longName: 'KLA Corporation', currency: 'USD', marketCap: 180590608384 },
	summaryDetail: { trailingPE: 34.824123, forwardPE: 19.493261, dividendYield: 0.0066 },
	defaultKeyStatistics: {
		dateShortInterest: 1797292800,
		shortPercentOfFloat: 0.0229,
		shortRatio: 2.4
	},
	financialData: {
		financialCurrency: 'USD',
		targetMeanPrice: 206.8077,
		targetLowPrice: 145,
		targetHighPrice: 260,
		numberOfAnalystOpinions: 26
	},
	assetProfile: { industry: 'Semiconductor Equipment & Materials' },
	calendarEvents: { earnings: { earningsDate: [1801170000], isEarningsDateEstimate: true } },
	earningsTrend: {
		trend: [
			{
				period: '0q',
				endDate: '2026-12-31',
				earningsEstimate: {
					avg: { raw: 1.4492, fmt: '1.45' },
					low: { raw: 1.38 },
					high: { raw: 1.49 },
					yearAgoEps: { raw: 0.885 },
					numberOfAnalysts: { raw: 22 },
					earningsCurrency: 'USD'
				},
				revenueEstimate: { avg: { raw: 4720182520 }, yearAgoRevenue: {} },
				epsTrend: { '30daysAgo': { raw: 1.44921 }, '90daysAgo': { raw: 0 } }
			},
			{ period: '+5y', endDate: null, earningsEstimate: { avg: {} } }
		]
	},
	earningsHistory: {
		history: [
			{ quarter: { raw: 1790726400 }, epsActual: { raw: 1.22 }, epsEstimate: { raw: 1.17822 } }
		]
	}
};

const line = (type: string, values: Record<string, number>): Series => ({
	meta: { type: [type] },
	[type]: Object.entries(values).map(([asOfDate, raw]) => ({ asOfDate, reportedValue: { raw } }))
});
const series: Series[] = [
	line('annualOperatingRevenue', { '2026-06-30': 13579476000, '2025-06-30': 12156162000 }),
	line('annualNetIncomeCommonStockholders', { '2025-06-30': 4061643000 }),
	line('annualOperatingCashFlow', { '2022-06-30': 3312702000 }),
	line('quarterlyOperatingRevenue', { '2026-09-30': 4136015000 }),
	line('quarterlyTotalDebt', { '2026-06-30': 6151500000, '2026-09-30': 5992644000 }),
	// Yahoo answers like this for a line it no longer fills.
	{ meta: { type: ['quarterlyGrossProfit'] } }
];

describe('readFigures', () => {
	it('reads estimates, results, and dates', () => {
		const figures = readFigures(summary, [])!;
		expect(figures.estimates).toEqual([
			{
				period: 'quarter',
				end: '2026-12-31',
				eps: 1.4492,
				epsLow: 1.38,
				epsHigh: 1.49,
				epsYearAgo: 0.885,
				eps30DaysAgo: 1.44921,
				eps90DaysAgo: null,
				analysts: 22,
				revenue: 4720182520,
				revenueYearAgo: null
			}
		]);
		expect(figures.results).toEqual([{ end: '2026-09-30', eps: 1.22, expected: 1.17822 }]);
		expect(figures.nextResults).toEqual({ date: '2027-01-28', confirmed: false });
		expect(figures.shortInterest).toEqual({
			date: '2026-12-15',
			ofFloat: 0.0229,
			daysToCover: 2.4
		});
	});

	it('puts the lines of a period together, oldest first', () => {
		const figures = readFigures(summary, series)!;
		// 2022 has no revenue and no profit, only a leftover.
		expect(figures.years.map((y) => [y.end, y.revenue, y.netIncome])).toEqual([
			['2025-06-30', 12156162000, 4061643000],
			['2026-06-30', 13579476000, null]
		]);
		expect(figures.quarters).toMatchObject([
			{ end: '2026-09-30', revenue: 4136015000, grossProfit: null }
		]);
		expect(figures.balance).toEqual({
			end: '2026-09-30',
			cash: null,
			debt: 5992644000,
			equity: null
		});
	});

	it('has nothing for a fund', () => {
		expect(readFigures({ price: { longName: 'S&P 500 ETF' } }, [])).toBeNull();
	});
});
