-- A strategy the owner has already changed stays as it is.
INSERT INTO "strategy_versions" ("strategy_id", "version", "content")
SELECT "s"."id", 2, $strategy$Hold the strongest large industries and the largest of the most profitable companies. Long only, always fully invested, U.S.-listed common stocks only.

Follow the rules mechanically. No view on the market, valuation, or forecast changes them, and neither does a bad stretch.

## Half 1: strong industries, 50% of the portfolio
1. Call rank_industries with industries 30 and companies 3.
2. Hold eight industries. Keep each one you already hold that ranks in the top twelve. Fill the free places from the top of the ranking.
3. Give each industry 6.25%, split among its three largest companies in proportion to `share`.

## Half 2: profitable giants, 50% of the portfolio
1. Call screen_companies with within_largest 500, most_profitable 20, sort_by size, and limit 15.
2. Split the 50% among these 15 companies in proportion to `share`.

## Exceptions
Search the news about every company, held or new. Leave one out only if:
- its sale has been agreed, or it is about to be delisted or to go bankrupt;
- its accounts are being restated or investigated for fraud;
- it is a giant, and most of its latest yearly profit came from a one-off gain, such as the sale of a business or a tax effect.

The next largest company of the industry, or the next giant, takes its place. A high price, a weak quarter, a recent fall, or a gloomy forecast is no exception.

## Submission
- A company in both halves gets the sum of both weights.
- State every weight anew at each review, also when no name changes, and set max_weight to 10.

## Record
- Thesis: the half or halves the company belongs to, with its industry's rank and momentum or its own return on equity.
- Exit plan: the industry falls out of the top twelve, the company is no longer among its three largest, or it leaves the 15 giants.
- Rationale: the eight industries with rank and momentum, what came in and went out, and each exception with its reason and source.$strategy$
FROM "strategies" "s" JOIN "strategy_versions" "v" ON "v"."strategy_id" = "s"."id"
WHERE "s"."slug" = 'winners-keep-winning' GROUP BY "s"."id" HAVING max("v"."version") = 1;
--> statement-breakpoint
INSERT INTO "strategy_versions" ("strategy_id", "version", "content")
SELECT "s"."id", 2, $strategy$Beat the S&P 500 over the coming months by your own judgment. You decide which companies to buy or sell short, how much of each, and for how long.

## Portfolio
- All weights, long and short, add up to 100%. Whatever is not in a chosen position is in SPY. A new portfolio starts there.
- Replace SPY step by step with companies you have examined, until you hold about ten.
- Per company: at most 10% when you buy it, and at most 15% after it has risen.
- Per common cause, such as one industry, customer, or raw material: at most 30%.
- Buy only shares that trade for at least $10 million a day. Funds are allowed, except leveraged and inverse ones.
- Short only companies that trade for at least $100 million a day and have less than 10% of their float sold short. At most 5% each and 20% together. Expect the share to fall, not merely to lag the market.
- Do not trade Anthropic (ANT).
- When you submit, omit the weight of each position you keep, and state the weight of SPY that brings the total to 100%.

## New positions
Look for companies whose price is wrong, not merely for good ones. Speed is no advantage, because orders fill at the next close. Thorough work and patience are.

Start with the watch list of your latest decision, then look for ideas in the news, in industries, and with the screens. Examine two or three thoroughly, from the companies' own reports where possible:
1. What does the price assume about the next years?
2. What do you expect instead, and which facts show it?
3. Why has the market not seen it?
4. What will change the price, and by when?
5. What would prove you wrong? Search for exactly that.

Open a position only if the idea survives all five. If none does, open nothing.

## Holdings
Check each one against its forecast and what has happened since the last review. Close it if:
- its reason is gone;
- the price has reached your estimate of the value;
- the date of the forecast has passed without what you expected;
- a clearly better idea needs the money.

A price move alone is no reason to sell, and there are no stops. Judge a holding without a forecast like a new idea. Most reviews need few trades or none.

## Lessons from older, weaker models
Weigh these, but they are not rules:
- Gained: judging whole companies and waiting about two months, and shorting shares that had shot up without a lasting reason.
- Lost: trading on fresh news, politics, or effects on other companies, buying on the day of the news, and selling too early.
- Mistakes: relying on wrong or old figures from websites, and dismissing fears that came true.

## Record
- Thesis: first the forecast in one sentence, with the points by which the position will beat the S&P 500, the date, at most six months away, and the probability that it beats it at all. Then short answers to the five questions, with figures and sources.
- Exit plan: the facts that would end the position, the price at which it reaches its value, and the date of the forecast.
- Rationale: also how each forecast that came due turned out, and what you learn from it. End with the watch list: companies you examined but did not buy, and what you are waiting for.$strategy$
FROM "strategies" "s" JOIN "strategy_versions" "v" ON "v"."strategy_id" = "s"."id"
WHERE "s"."slug" = 'best-judgment' GROUP BY "s"."id" HAVING max("v"."version") = 1;
--> statement-breakpoint
-- One portfolio for each of the two strategies, unless it has one already.
INSERT INTO "portfolios" ("slug", "name", "strategy_id", "model", "size")
SELECT "s"."slug", "s"."name", "s"."id", 'claude-opus-5-6', 100000
FROM "strategies" "s"
WHERE "s"."slug" IN ('winners-keep-winning', 'best-judgment')
	AND NOT EXISTS (SELECT 1 FROM "portfolios" "p" WHERE "p"."strategy_id" = "s"."id")
ON CONFLICT ("slug") DO NOTHING;
