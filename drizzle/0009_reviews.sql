CREATE TYPE "public"."cadence" AS ENUM('daily', 'weekly', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."run_decision" AS ENUM('rebalance', 'keep');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('queued', 'running', 'done', 'failed', 'stopped');--> statement-breakpoint
CREATE TYPE "public"."run_trigger" AS ENUM('schedule', 'manual');--> statement-breakpoint
CREATE TABLE "companies" (
	"ticker" text PRIMARY KEY NOT NULL,
	"cik" integer,
	"sic" integer,
	"market_cap" double precision,
	"priced_on" date NOT NULL,
	"year_end" date,
	"net_income" double precision,
	"equity" double precision,
	"refresh_after" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_closures" (
	"date" date PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"closes_at" text
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"portfolio_id" integer NOT NULL,
	"trigger" "run_trigger" NOT NULL,
	"status" "run_status" DEFAULT 'queued' NOT NULL,
	"session" date,
	"attempts" integer DEFAULT 0 NOT NULL,
	"not_before" timestamp with time zone DEFAULT now() NOT NULL,
	"model" text NOT NULL,
	"strategy_version_id" integer,
	"decision" "run_decision",
	"rationale" text,
	"rebalance_id" integer,
	"error" text,
	"prompt" text,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app_settings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "jwks" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_access_token" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_client" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_client_assertion" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_client_resource" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_consent" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_refresh_token" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oauth_resource" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "app_settings" CASCADE;--> statement-breakpoint
DROP TABLE "jwks" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_access_token" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_client" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_client_assertion" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_client_resource" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_consent" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_refresh_token" CASCADE;--> statement-breakpoint
DROP TABLE "oauth_resource" CASCADE;--> statement-breakpoint
ALTER TABLE "rebalances" DROP CONSTRAINT "rebalances_strategy_version_id_strategy_versions_id_fk";
--> statement-breakpoint
ALTER TABLE "portfolios" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolios" ADD COLUMN "strategy_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolios" ADD COLUMN "model" text NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolios" ADD COLUMN "size" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "portfolios" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "strategies" ADD COLUMN "cadence" "cadence" NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_strategy_version_id_strategy_versions_id_fk" FOREIGN KEY ("strategy_version_id") REFERENCES "public"."strategy_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_rebalance_id_rebalances_id_fk" FOREIGN KEY ("rebalance_id") REFERENCES "public"."rebalances"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "runs_portfolio_idx" ON "runs" USING btree ("portfolio_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "runs_one_open_idx" ON "runs" USING btree ("portfolio_id") WHERE "runs"."status" in ('queued', 'running');--> statement-breakpoint
ALTER TABLE "portfolios" ADD CONSTRAINT "portfolios_strategy_id_strategies_id_fk" FOREIGN KEY ("strategy_id") REFERENCES "public"."strategies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_sessions" DROP COLUMN "had_data";--> statement-breakpoint
ALTER TABLE "portfolios" DROP COLUMN "description";--> statement-breakpoint
ALTER TABLE "rebalances" DROP COLUMN "submitted_at";--> statement-breakpoint
ALTER TABLE "rebalances" DROP COLUMN "rationale";--> statement-breakpoint
ALTER TABLE "rebalances" DROP COLUMN "strategy_version_id";--> statement-breakpoint
DROP TYPE "public"."massive_plan";