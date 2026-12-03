CREATE TYPE "public"."quote_status" AS ENUM('new', 'contacted', 'won', 'lost');--> statement-breakpoint
ALTER TYPE "public"."plan_tier" ADD VALUE 'growth';--> statement-breakpoint
CREATE TABLE "quote_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"company" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"billing" text NOT NULL,
	"events_per_month" integer NOT NULL,
	"attendees_per_event" integer NOT NULL,
	"hours_per_event_x10" integer NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"quoted_inr" integer,
	"source" text DEFAULT 'website' NOT NULL,
	"status" "quote_status" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspaces" ALTER COLUMN "max_events" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "workspaces" ALTER COLUMN "max_attendees_per_event" SET DEFAULT 50;