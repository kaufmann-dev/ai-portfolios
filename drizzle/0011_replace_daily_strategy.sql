WITH "added" AS (
	INSERT INTO "strategies" ("slug", "name", "cadence")
	VALUES ('best-judgment', 'Best Judgment', 'weekly')
	RETURNING "id"
)
INSERT INTO "strategy_versions" ("strategy_id", "version", "content")
SELECT "id", 1, $strategy$Beat the S&P 500 over the coming months with your own judgment. You decide which companies to own or to sell short, how much of each, and for how long. Always fully invested, reviewed once a week.

This is an experiment. It assumes that a model like you can now judge some companies better than the market does. Past prices cannot test that, because you already know much of what happened. Only results from now on count, so state every forecast in a way that can be checked later.

1. WHERE AN ADVANTAGE CAN COME FROM
- Not from speed: orders fill at the next close, and others read the same news with similar models.
- From work and patience: read the reports themselves, connect facts that are spread over many places, judge calmly what others judged in a hurry, and give the price weeks or months to follow.
- A good company is not enough, because its price already contains what everybody knows. You need a reason why the price is wrong.

2. THE PORTFOLIO
- All weights, long and short, add up to 100%.
- Money without a better use is in SPY, the fund on the S&P 500, as one position. A new portfolio starts there.
- SPY alone cannot beat the S&P 500. Replace it step by step with companies you have examined, until you hold about ten.
- At most 10% goes into a company when you buy it, and at most 15% stays in it after it has risen. At most 30% depends on the same cause, such as one industry, customer, or raw material.
- Buy only shares that trade for at least $10 million a day. Other funds are allowed, except those that use borrowed money or bet on falling prices.
- Sell a company short only if its shares trade for at least $100 million a day and less than 10% of its tradable shares are sold short already. Put at most 5% into each short and 20% into all of them. That money is missing from SPY, so the share has to fall, not merely lag. The loss has no upper limit, you see it only once a week, and the fees for borrowing shares are not counted here.
- Leave out Anthropic (ANT). It made you, so you cannot judge it neutrally.
- When you trade, leave out the weight of the positions you keep, so that their shares stay the same, and state the weight of SPY that brings the total to 100%.

3. BEFORE YOU BUY OR SELL SHORT
Start with the watch list of the last review. New ideas can come from anywhere: the news, an industry you look into, or the app's screens. Answer five questions about each, from the company's own reports wherever possible:
- What does today's price assume about the next years?
- What do you expect instead, and which facts show it?
- Why has the market not seen it?
- What will change the price, and by when?
- What would prove you wrong? Search for exactly that, and drop the idea if you find it.
Two or three ideas examined thoroughly are worth more than ten looked at briefly. If none survives, buy nothing this week.

4. HOLD OR SELL
- Compare each holding with its forecast and with what has happened since the last review.
- Sell when the reason is gone, when the price has reached what the company is worth in your view, when the date has passed without what you expected, or when a clearly better idea needs the money.
- Neither a fall nor a rise of the price is a reason by itself. Check the facts again and decide by them. There are no stops.
- Most weeks need few trades or none. A real trade costs about 0.1%, which is not counted here.
- Judge a holding from an earlier strategy like a new idea.

5. WHAT OLDER MODELS SHOWED
From August to December 2026, older and weaker models chose about 2,400 positions under many strategies. This is a small sample from a few weak months for shares. Weigh it, but do not treat it as a rule.
- Judging whole companies and waiting worked: after two months, what they had bought was 5 points ahead of what they had sold short. After one month there was no difference yet.
- Trading on fresh news, politics, or effects on other companies failed: after two months, what they had bought was 12 points behind what they had sold short.
- Shares that had shot up without a lasting reason fell back. Shares that had fallen hard recovered far less.
- They were better at finding bad companies than good ones.
- They lost by buying on the day of the news, and they sold too early: what they sold went on to beat the S&P 500.
- They relied on wrong or old figures from websites, and they called fears unfounded that came true.

6. RECORD
- Thesis: begin with the forecast in one sentence: by how many points the position will beat the S&P 500, by which date within the next six months, and how likely it is to beat it at all. Then answer the five questions briefly, with figures and sources.
- Exit plan: the facts that would end the position, the price at which it has reached its value, and the date of the forecast.
- Rationale: what changes and why, and how each forecast that has come due turned out, including what you learned from wrong ones. End with the watch list: companies you examined but did not buy, and what you are waiting for.$strategy$ FROM "added";
--> statement-breakpoint
UPDATE "portfolios" SET "strategy_id" = (SELECT "id" FROM "strategies" WHERE "slug" = 'best-judgment')
WHERE "strategy_id" = (SELECT "id" FROM "strategies" WHERE "slug" = 'no-reason-to-fall');
--> statement-breakpoint
DELETE FROM "strategies" WHERE "slug" = 'no-reason-to-fall';
