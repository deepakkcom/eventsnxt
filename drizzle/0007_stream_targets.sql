CREATE TYPE "public"."stream_platform" AS ENUM('youtube', 'linkedin', 'facebook', 'custom');--> statement-breakpoint
CREATE TABLE "stream_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"platform" "stream_platform" NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"url" text NOT NULL,
	"stream_key" text NOT NULL,
	"mux_target_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "quote_requests" ADD COLUMN "stream_platforms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "max_stream_targets" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "stream_targets" ADD CONSTRAINT "stream_targets_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stream_targets_session_idx" ON "stream_targets" USING btree ("session_id");--> statement-breakpoint
UPDATE "workspaces" SET "max_stream_targets" = CASE "plan"::text WHEN 'growth' THEN 1 WHEN 'one_time' THEN 1 WHEN 'pro' THEN 3 WHEN 'enterprise' THEN 6 ELSE 0 END;
