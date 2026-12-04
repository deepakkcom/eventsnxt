ALTER TABLE "sessions" ADD COLUMN "stage_layout" text DEFAULT 'speaker' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "spotlight_identity" text;