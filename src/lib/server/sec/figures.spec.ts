import { describe, expect, it } from 'vitest';
import { annualResult, recentFigures, type Fact } from './figures';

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

describe('annualResult', () => {
	it('takes the latest full year and the equity at its end', () => {
		const quarter: Fact = {
			start: '2026-01-01',
			end: '2026-09-30',
			val: 9,
			form: '10-Q',
			filed: '2026-10-20'
		};
		expect(
			annualResult({
				NetIncomeLoss: [year('2024-12-31', 5), year('2025-12-31', 7), quarter],
				StockholdersEquity: [balance('2025-12-31', 70), balance('2026-09-30', 90)]
			})
		).toEqual({ yearEnd: '2025-12-31', netIncome: 7, equity: 70 });
	});

	it('uses the other tag when a company stopped reporting the first one', () => {
		expect(
			annualResult({
				NetIncomeLoss: [year('2024-11-03', 6)],
				ProfitLoss: [year('2026-11-01', 45)],
				StockholdersEquity: [balance('2019-11-03', 25)],
				StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest: [
					balance('2026-11-01', 112)
				]
			})
		).toEqual({ yearEnd: '2026-11-01', netIncome: 45, equity: 112 });
	});

	it('prefers the first tag and the last filing of the same year', () => {
		expect(
			annualResult({
				NetIncomeLoss: [
					year('2025-12-31', 12, '2026-02-01'),
					year('2025-12-31', 11, '2026-05-01', '10-K/A')
				],
				ProfitLoss: [year('2025-12-31', 13)]
			})
		).toEqual({ yearEnd: '2025-12-31', netIncome: 11, equity: null });
	});

	it('is null without an annual report', () => {
		expect(annualResult({})).toBeNull();
	});
});

describe('recentFigures', () => {
	const part = (start: string, end: string, val: number, filed = end): Fact => ({
		start,
		end,
		val,
		form: '10-Q',
		filed
	});
	/** Nine months of 2025 and 2026 around the year 2025, and the same a year earlier. */
	const flow = (values: { y24: number; n24: number; y25: number; n25: number; n26: number }) => [
		part('2024-01-01', '2024-09-30', values.n24),
		year('2024-12-31', values.y24),
		part('2025-01-01', '2025-09-30', values.n25),
		year('2025-12-31', values.y25),
		part('2026-01-01', '2026-09-30', values.n26)
	];

	it('adds the new part of a year and subtracts the old one', () => {
		expect(
			recentFigures({
				NetIncomeLoss: flow({ y24: 100, n24: 70, y25: 120, n25: 80, n26: 110 }),
				NetCashProvidedByUsedInOperatingActivities: flow({
					y24: 0,
					n24: 0,
					y25: 200,
					n25: 150,
					n26: 160
				}),
				PaymentsToAcquirePropertyPlantAndEquipment: flow({
					y24: 0,
					n24: 0,
					y25: 40,
					n25: 30,
					n26: 50
				}),
				StockholdersEquity: [balance('2025-12-31', 1), balance('2026-09-30', 500)],
				Assets: [balance('2026-09-30', 900)]
			})
		).toEqual({
			end: '2026-09-30',
			sales: null,
			salesYearBefore: null,
			profit: 150,
			profitYearBefore: 110,
			freeCashFlow: 150,
			equity: 500,
			assets: 900
		});
	});

	it('takes a full year as it is, and the larger of two sales figures', () => {
		const result = recentFigures({
			Revenues: [year('2024-12-31', 900), year('2025-12-31', 1000)],
			RevenueFromContractWithCustomerExcludingAssessedTax: [year('2025-12-31', 800)]
		});
		expect(result).toMatchObject({ end: '2025-12-31', sales: 1000, salesYearBefore: 900 });
	});

	it('subtracts what the year contained, not a later correction', () => {
		const facts = flow({ y24: 0, n24: 0, y25: 120, n25: 80, n26: 60 });
		// A business was sold, so the old nine months were reported again without it.
		facts.push(part('2025-01-01', '2025-09-30', 50, '2026-10-20'));
		expect(recentFigures({ NetIncomeLoss: facts })?.profit).toBe(100);
	});

	it('follows a renamed figure only if both names had the same value', () => {
		const facts = flow({ y24: 0, n24: 0, y25: 120, n25: 80, n26: 110 });
		const renamed = (before: number) => ({
			Revenues: facts.slice(0, 4),
			RevenueFromContractWithCustomerExcludingAssessedTax: [
				part('2025-01-01', '2025-09-30', before),
				facts[4]
			]
		});
		expect(recentFigures(renamed(80))?.sales).toBe(150);
		expect(recentFigures(renamed(60))?.sales).toBeNull();
	});

	it('ignores figures from documents that are not reports', () => {
		const facts = [year('2025-12-31', 2000), year('2025-12-31', 2, '2026-04-01', 'DEF 14A')];
		expect(recentFigures({ NetIncomeLoss: facts })?.profit).toBe(2000);
	});

	it('adds the interest and the other income of a bank', () => {
		const result = recentFigures({
			RevenueFromContractWithCustomerExcludingAssessedTax: [year('2025-12-31', 5)],
			InterestIncomeExpenseNet: [year('2024-12-31', 60), year('2025-12-31', 70)],
			NoninterestIncome: [year('2024-12-31', 20), year('2025-12-31', 25)],
			NetIncomeLoss: [year('2025-12-31', 30)]
		});
		expect(result).toMatchObject({ sales: 95, salesYearBefore: 80 });
	});

	it('is null without reports', () => {
		expect(recentFigures({})).toBeNull();
	});
});
