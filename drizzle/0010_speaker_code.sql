ALTER TABLE "sessions" ADD COLUMN "speaker_code" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_speaker_code_unique" UNIQUE("speaker_code");