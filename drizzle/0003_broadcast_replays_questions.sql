CREATE TABLE "session_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"registration_id" uuid,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"answered" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "quote_requests" ADD COLUMN "recording_months" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "quote_requests" ADD COLUMN "replay_percent" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "egress_id" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "broadcast_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "replay_asset_id" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "replay_playback_id" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "replay_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "replay_months" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_questions" ADD CONSTRAINT "session_questions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "questions_session_idx" ON "session_questions" USING btree ("session_id");