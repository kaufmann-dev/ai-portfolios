ALTER TABLE "portfolios" ADD COLUMN "effort" text DEFAULT 'high' NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "effort" text DEFAULT 'high' NOT NULL;