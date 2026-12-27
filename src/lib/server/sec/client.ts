/** Reported figures and announcements from the SEC's free data. It allows ten requests a second. */
import type { Fact, Facts } from './figures';

const BASE_URL = 'https://data.sec.gov';
const TIMEOUT_MS = 30_000;

const fileName = (cik: number) => `CIK${String(cik).padStart(10, '0')}`;

/** Null if the SEC has nothing at that address. */
async function get<T>(path: string): Promise<T | null> {
	const response = await fetch(`${BASE_URL}/${path}`, {
		// The SEC refuses requests without a user agent.
		headers: { 'User-Agent': 'portfolio-research/1.0' },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (response.status === 404) return null;
	if (!response.ok) throw new Error(`The SEC responded ${response.status}`);
	return (await response.json()) as T;
}

/** Everything a company has reported in U.S. dollars, or null if the SEC has no such data. */
export async function fetchFacts(cik: number): Promise<Facts | null> {
	const company = await get<{
		facts: { 'us-gaap'?: Record<string, { units: { USD?: Fact[] } }> };
	}>(`api/xbrl/companyfacts/${fileName(cik)}.json`);
	const figures = company?.facts['us-gaap'];
	return figures
		? Object.fromEntries(Object.entries(figures).map(([tag, { units }]) => [tag, units.USD]))
		: null;
}

/** A Form 8-K, with which companies publish results and other important news. */
export interface Announcement {
	/** When it became public. */
	at: Date;
	/** Numbers of its items, such as 2.02 for results. */
	items: string[];
	url: string;
}

/** Columns of equal length, latest filing first. */
interface Filings {
	form: string[];
	items: string[];
	acceptanceDateTime: string[];
	accessionNumber: string[];
}

/** A company's announcements since `since`, latest first. */
export async function fetchAnnouncements(cik: number, since: Date): Promise<Announcement[]> {
	const company = await get<{ filings: { recent: Filings } }>(`submissions/${fileName(cik)}.json`);
	return company ? announcementsIn(cik, company.filings.recent, since) : [];
}

export function announcementsIn(cik: number, filings: Filings, since: Date): Announcement[] {
	return filings.form.flatMap((form, i) => {
		const at = new Date(filings.acceptanceDateTime[i]);
		if (form !== '8-K' || at < since) return [];
		const number = filings.accessionNumber[i];
		return [
			{
				at,
				items: filings.items[i].split(',').filter(Boolean),
				url: `https://www.sec.gov/Archives/edgar/data/${cik}/${number.replaceAll('-', '')}/${number}-index.htm`
			}
		];
	});
}
