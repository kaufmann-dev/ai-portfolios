import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { db } from '../db';
import { companies, dailyBars, tickers } from '../db/schema';
import { addDays } from '../market/calendar';
import { BENCHMARK, LIQUIDITY_SESSIONS, YEAR_SESSIONS } from '../market/history';
import { industryOf } from '../market/industries';
import { MONTH_SESSIONS, onePerCompany, type Company } from '../market/ranking';
import { ServiceError } from './errors';

/** Some companies report only once a year, and some have stopped. */
const OUTDATED_DAYS = 400;
/** Older yearly results belong to a company that now reports in another way. */
const OUTDATED_YEAR_DAYS = 730;

/** The tracked companies at the latest close, largest first, one share class each. */
export async function loadCompanies(): Promise<{ asOf: string; companies: Company[] }> {
	const sessions = (
		await db
			.select({ date: dailyBars.date })
			.from(dailyBars)
			.where(eq(dailyBars.ticker, BENCHMARK))
			.orderBy(desc(dailyBars.date))
			.limit(YEAR_SESSIONS + 1)
	).map((s) => s.date);
	if (sessions.length <= YEAR_SESSIONS) {
		throw new ServiceError('A year of price history is still loading. Try again later.', 503);
	}

	const latest = alias(dailyBars, 'latest');
	const monthAgo = alias(dailyBars, 'month_ago');
	const yearAgo = alias(dailyBars, 'year_ago');
	/** The close Massive's market value belongs to. */
	const priced = alias(dailyBars, 'priced');
	const volume = db
		.select({
			ticker: dailyBars.ticker,
			average: sql<number>`avg(${dailyBars.close} * ${dailyBars.volume})`.as('average')
		})
		.from(dailyBars)
		.where(inArray(dailyBars.date, sessions.slice(0, LIQUIDITY_SESSIONS)))
		.groupBy(dailyBars.ticker)
		.as('volume');
	const year = db
		.select({ ticker: dailyBars.ticker, high: sql<number>`max(${dailyBars.high})`.as('year_high') })
		.from(dailyBars)
		.innerJoin(companies, eq(companies.ticker, dailyBars.ticker))
		.where(gte(dailyBars.date, sessions[YEAR_SESSIONS - 1]))
		.groupBy(dailyBars.ticker)
		.as('year');
	const at = (bars: { ticker: AnyPgColumn; date: AnyPgColumn }, date: string) =>
		and(eq(bars.ticker, companies.ticker), eq(bars.date, date));
	const rows = await db
		.select({
			ticker: companies.ticker,
			name: tickers.name,
			cik: companies.cik,
			sic: companies.sic,
			marketCap: companies.marketCap,
			pricedClose: priced.close,
			close: latest.close,
			closeMonthAgo: monthAgo.close,
			closeYearAgo: yearAgo.close,
			high: year.high,
			dollarVolume: volume.average,
			yearEnd: companies.yearEnd,
			netIncome: companies.netIncome,
			equity: companies.equity,
			recent: companies.recent
		})
		.from(companies)
		.innerJoin(tickers, eq(tickers.ticker, companies.ticker))
		.innerJoin(latest, at(latest, sessions[0]))
		.innerJoin(volume, eq(volume.ticker, companies.ticker))
		.innerJoin(year, eq(year.ticker, companies.ticker))
		.leftJoin(priced, and(eq(priced.ticker, companies.ticker), eq(priced.date, companies.pricedOn)))
		.leftJoin(monthAgo, at(monthAgo, sessions[MONTH_SESSIONS]))
		.leftJoin(yearAgo, at(yearAgo, sessions[YEAR_SESSIONS]));

	const outdated = addDays(sessions[0], -OUTDATED_DAYS);
	const outdatedYear = addDays(sessions[0], -OUTDATED_YEAR_DAYS);
	const list = rows.flatMap(({ sic, marketCap, pricedClose, recent, ...row }): Company[] =>
		marketCap === null
			? []
			: [
					{
						...row,
						...(row.yearEnd && row.yearEnd < outdatedYear
							? { yearEnd: null, netIncome: null, equity: null }
							: {}),
						recent: recent && recent.end >= outdated ? recent : null,
						industry: industryOf(sic),
						marketCap: marketCap * (pricedClose ? row.close / pricedClose : 1)
					}
				]
	);
	return { asOf: sessions[0], companies: onePerCompany(list) };
}
