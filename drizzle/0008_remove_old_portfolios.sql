-- From here on the app runs Claude itself and starts over with two new strategies. This removes the
-- three portfolios that were managed from outside, with their strategies and prices. Anything else
-- would go along with them, so other portfolios or strategies stop the update.
DO $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "portfolios" WHERE "slug" NOT IN (
			'drift-or-fade-opus-5-5', 'nothing-ever-happens-opus-5-5', 'swing-repricing-opus-5-5'
		)
	) OR EXISTS (
		SELECT 1 FROM "strategies" WHERE "slug" NOT IN (
			'drift-or-fade', 'nothing-ever-happens', 'swing-repricing'
		)
	) THEN
		RAISE EXCEPTION 'This update deletes Drift or Fade, Nothing Ever Happens, and Swing Repricing with their portfolios, but there are other portfolios or strategies too. Delete those first if you no longer need them.';
	END IF;
END $$;
--> statement-breakpoint
DELETE FROM "portfolios";
--> statement-breakpoint
DELETE FROM "strategies";
--> statement-breakpoint
-- Prices that only the old positions needed. The price history of all shares stays.
TRUNCATE "price_bars", "corporate_actions";
--> statement-breakpoint
-- Days on which the exchange did not open.
DELETE FROM "market_sessions" WHERE NOT "had_data";
