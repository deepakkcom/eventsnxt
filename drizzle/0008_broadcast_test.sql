ALTER TABLE "sessions" ADD COLUMN "broadcast_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "test_asset_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;