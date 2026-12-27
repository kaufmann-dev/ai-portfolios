import { describe, expect, it } from 'vitest';
import { industryOf } from './industries';
import { onePerCompany, rankIndustries, screenCompanies, type Company } from './ranking';

function company(ticker: string, values: Partial<Company> = {}): Company {
	return {
		ticker,
		name: ticker,
		cik: null,
		industry: 'Software',
		marketCap: 100,
		close: 10,
		closeMonthAgo: 10,
		closeYearAgo: 10,
		high: 10,
		dollarVolume: 1,
		yearEnd: '2025-12-31',
		netIncome: 10,
		equity: 100,
		recent: null,
		...values
	};
}

describe('industryOf', () => {
	it('maps SEC codes to the published industries', () => {
		expect(industryOf(3674)).toBe('Semiconductors and electronics');
		expect(industryOf(2911)).toBe('Oil and gas');
		expect(industryOf(6021)).toBe('Banks');
		expect(industryOf(4991)).toBe('Other');
		expect(industryOf(null)).toBe('Other');
	});
});

describe('onePerCompany', () => {
	it('keeps the most traded share class, largest company first', () => {
		const list = onePerCompany([
			company('GOOG', { cik: 1, marketCap: 300, dollarVolume: 5 }),
			company('GOOGL', { cik: 1, marketCap: 301, dollarVolume: 9 }),
			company('MSFT', { cik: 2, marketCap: 400 })
		]);
		expect(list.map((c) => c.ticker)).toEqual(['MSFT', 'GOOGL']);
	});
});

describe('rankIndustries', () => {
	const companies = [
		// Doubled from a year ago to a month ago; the latest month does not count.
		company('BIG', { industry: 'Chips', marketCap: 900, close: 5 }),
		company('BIG2', { industry: 'Chips', marketCap: 100, closeYearAgo: 5 }),
		company('OIL', { industry: 'Oil', marketCap: 500, closeYearAgo: 8 }),
		company('NEW', { industry: 'Oil', marketCap: 400, closeYearAgo: null }),
		company('TINY', { industry: 'Coal', marketCap: 1, closeYearAgo: 1 }),
		company('ODD', { industry: 'Other', marketCap: 5000, closeYearAgo: 1 })
	];

	it('weights members by size and leaves out those without a full year', () => {
		const ranked = rankIndustries(companies, { count: 2, members: 1, exclude: 'Other' });
		expect(ranked.map((r) => r.industry)).toEqual(['Oil', 'Chips']);
		expect(ranked[0].momentum).toBeCloseTo(0.25);
		// 900/5*10 + 100/10*10 = 1900 a month ago; 900/5*10 + 100/10*5 = 1850 a year ago.
		expect(ranked[1].momentum).toBeCloseTo(1900 / 1850 - 1);
		expect(ranked[0]).toMatchObject({ rank: 1, companies: 2, marketCap: 900 });
		expect(ranked[1].largest).toEqual([{ ticker: 'BIG', name: 'BIG', marketCap: 900 }]);
	});
});

describe('screenCompanies', () => {
	const companies = [
		company('A', { marketCap: 500, netIncome: 10 }),
		company('B', { marketCap: 400, netIncome: 40 }),
		company('C', { marketCap: 300, netIncome: 30 }),
		company('D', { marketCap: 200, equity: -5 }),
		company('E', { marketCap: 100, netIncome: 90, industry: 'Banks' })
	];

	it('ranks within the largest companies only', () => {
		const { companies: found } = screenCompanies(companies, {
			withinLargest: 4,
			sortBy: 'returnOnEquityPct',
			limit: 10
		});
		expect(found.map((c) => [c.ticker, c.sizeRank, c.profitabilityRank])).toEqual([
			['B', 2, 1],
			['C', 3, 2],
			['A', 1, 3]
		]);
	});

	it('keeps the most profitable fraction and sorts it by size', () => {
		const { matches, companies: found } = screenCompanies(companies, {
			withinLargest: 5,
			mostProfitable: 0.4,
			sortBy: 'marketValueBillions',
			limit: 1
		});
		expect(matches).toBe(2);
		expect(found.map((c) => c.ticker)).toEqual(['B']);
	});

	it('filters by industry', () => {
		const { companies: found } = screenCompanies(companies, {
			withinLargest: 5,
			industry: 'Banks',
			sortBy: 'momentumPct',
			limit: 5
		});
		expect(found.map((c) => c.ticker)).toEqual(['E']);
	});

	it('filters by figures, leaves out unknown ones, and sorts from the lowest', () => {
		const recent = (sales: number, salesYearBefore: number, profit: number) => ({
			end: '2026-09-30',
			sales,
			salesYearBefore,
			profit,
			profitYearBefore: null,
			freeCashFlow: null,
			equity: 40,
			assets: 100
		});
		const { matches, companies: found } = screenCompanies(
			[
				company('CHEAP', { recent: recent(120, 100, 10), close: 7 }),
				company('CHEAPER', { recent: recent(150, 100, 20) }),
				company('SLOW', { recent: recent(101, 100, 25) }),
				company('LOSS', { recent: recent(200, 100, -5) }),
				company('UNKNOWN')
			],
			{
				withinLargest: 10,
				filters: [
					{ figure: 'salesGrowthPct', min: 15 },
					{ figure: 'priceToEarnings', max: 20 }
				],
				sortBy: 'priceToEarnings',
				lowestFirst: true,
				limit: 10
			}
		);
		expect(matches).toBe(2);
		expect(found.map((c) => c.ticker)).toEqual(['CHEAPER', 'CHEAP']);
		expect(found[1].figures.belowHighPct).toBeCloseTo(30);
		expect(found[1].figures).toMatchObject({ priceToEarnings: 10, equityToAssetsPct: 40 });
		expect(found[1].figures.profitGrowthPct).toBeNull();
	});
});
