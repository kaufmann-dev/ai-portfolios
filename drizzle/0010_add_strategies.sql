WITH "added" AS (
	INSERT INTO "strategies" ("slug", "name", "cadence")
	VALUES ('winners-keep-winning', 'Winners Keep Winning', 'monthly')
	RETURNING "id"
)
INSERT INTO "strategy_versions" ("strategy_id", "version", "content")
SELECT "id", 1, $strategy$Own the two parts of the U.S. stock market that have done better than the rest for decades: the strongest large industries, and the largest of the most profitable companies. Long only, always fully invested, reviewed once a month. U.S.-listed common stocks only, never ETFs or other funds.

The rules decide. Do not replace them with a view on the market, a valuation, or a forecast. Since 1963 this mix has beaten the market by about two percentage points a year, but it has also lagged for years at a time, so a bad stretch is no reason to deviate from it.

1. STRONG INDUSTRIES, 50% of the portfolio
- Rank the 30 largest industries with rank_industries, three companies each.
- Hold eight industries. Keep one you already hold while it ranks in the top twelve, and fill the free places from the top of the ranking. A new portfolio takes the top eight.
- Each industry gets 6.25%, split among its three largest companies by their `share`.

2. PROFITABLE GIANTS, 50% of the portfolio
- Take the 15 largest companies of the most profitable fifth of the 500 largest: screen_companies with within_largest 500, most_profitable 20, sort_by size, limit 15.
- Split the 50% among them by their `share`.

3. TOGETHER
- A company that qualifies for both halves gets both weights.
- State every weight anew at each review, also when no name changes, and submit with max_weight 10.

4. WHAT PRICES AND ACCOUNTS DO NOT SHOW
Search the news about every company, new or held. Leave one out only if:
- its sale has been agreed, or it is about to be delisted or to go bankrupt;
- its accounts are being restated or investigated for fraud;
- it is a giant and most of its latest yearly profit came from a one-off gain, such as the sale of a business or a tax effect.
Take the next largest company of the industry, or the next giant, in its place. A high price, a weak quarter, a recent fall, or a gloomy forecast is no reason to leave a company out.

5. RECORD
- Thesis: the half or halves the company belongs to, with the rank and momentum of its industry or its own return on equity.
- Exit plan: what will remove it, which is its industry falling out of the top twelve, the company no longer being one of the three largest there, or its leaving the 15 giants.
- Rationale: the eight industries with rank and momentum, what came in and what left since the last review, and every company left out under rule 4 with the reason and the source.$strategy$ FROM "added";
--> statement-breakpoint
WITH "added" AS (
	INSERT INTO "strategies" ("slug", "name", "cadence")
	VALUES ('no-reason-to-fall', 'No Reason to Fall', 'daily')
	RETURNING "id"
)
INSERT INTO "strategy_versions" ("strategy_id", "version", "content")
SELECT "id", 1, $strategy$Buy shares of large companies that have just done far worse than their industry although the company published no results, and sell them after two weeks. Such falls often come from investors who had to sell, not from news about the company, and part of them tends to reverse. Falls with real news behind them recover less, so the work is to find out why a share fell. Long only, always fully invested, reviewed after every close.

This is an experiment. Studies of the U.S. market since the 1970s support the idea, but an advantage over the S&P 500 is not proven: tested without rule 4 and with costs of 0.1% per trade, these rules lagged it by 9 percentage points from February to December 2025 and beat it by 10 in the same months of 2026. Follow them exactly, so that the result says something about them.

1. PLACES
- The portfolio has 20 places of 5% each, one company per place.
- Places without a company are held in SPY, as one position with 5% for each of them.
- At most four places go to one industry. Other is not an industry and has no limit.

2. SELL
- Sell each company at the first review at which it was opened at least 10 sessions ago, whatever its price.
- Sell nothing earlier: no stop, no profit target, and no sale because of news. Only if a company is no longer traded does its place go to SPY.

3. BUY up to two companies per review while places are free, counting the places that this review frees
- Call screen_falls with min_sigma 2, least_traded 50, and limit 15. It lists the candidates, worst first.
- Go down the list. Skip a company you hold, even if this review sells it, one whose industry already has four places, and one that you passed over for the same fall in an earlier review. Check each other one under rule 4 and take the first two that pass.
- If fewer pass, leave the places in SPY. Do not lower the bar, and do not look for candidates elsewhere.

4. THE REASON FOR THE FALL
Find out why a candidate fell. Open the announcements in its entry, then search the news since the day before the fall began, above all about its worst day. Pass it over only for a new fact about the company itself that lowers its future profits or endangers it:
- a lowered or withdrawn forecast, weak preliminary figures, or a warning, also one given at a conference;
- a lost customer, contract, patent, or approval, a failed trial, or a recall;
- an investigation, a lawsuit, or a ruling against it, an accusation of false accounting, or the sudden departure of its chief executive, finance chief, or auditor;
- an accident, an outage, or an intrusion with lasting damage;
- new shares or convertible bonds that it sells, a takeover that it plans, or its own sale that was agreed or has failed;
- a special dividend or a spin-off, which lowers the price without a loss to its owners.
Everything else is no reason to pass a candidate over: opinions and price targets of analysts, worries about the industry, interest rates, tariffs, or new technology, the results of a competitor, sales by a shareholder, changes to an index, profit-taking, a weak chart, or finding no explanation at all. No explanation is the best case.

5. WEIGHTS
- A new company gets 5%. Leave out the weight of the companies you keep, so that their shares stay as they are.
- State the weight of SPY whenever you buy or sell. If there is nothing to buy or sell, keep the portfolio as it is.

6. RECORD
- Thesis: the industry, the fall in percent and in standard deviations, how the industry did, and what you found about the reason, with the source.
- Exit plan: sold at the first review at least 10 sessions after the purchase.
- Rationale: what is sold and bought, and every company passed over, with the fact, its date, and its source, so that these decisions can be judged later.$strategy$ FROM "added";
