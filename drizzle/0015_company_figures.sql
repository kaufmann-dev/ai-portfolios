ALTER TABLE "companies" ADD COLUMN "recent" jsonb;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "figures_refresh_after" timestamp with time zone;