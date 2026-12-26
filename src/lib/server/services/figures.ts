import { fetchCompanyFigures, type CompanyFigures } from '../yahoo/client';

export type FiguresResult =
	(CompanyFigures & { ticker: string }) | { ticker: string; error: string };

/** Accounts, estimates, and valuation of each company, or why there are none. */
export function getCompanyFigures(symbols: string[]): Promise<FiguresResult[]> {
	return Promise.all(
		[...new Set(symbols)].map(async (ticker): Promise<FiguresResult> => {
			try {
				const figures = await fetchCompanyFigures(ticker);
				return figures
					? { ticker, ...figures }
					: { ticker, error: 'Yahoo Finance has no company figures for this ticker.' };
			} catch (error) {
				console.warn(`[figures] ${ticker}:`, error);
				return {
					ticker,
					error:
						'Yahoo Finance did not answer. Take the figures from the releases of the company and its SEC filings instead.'
				};
			}
		})
	);
}
