CREATE TYPE "public"."question_kind" AS ENUM('question', 'help');--> statement-breakpoint
CREATE TYPE "public"."question_status" AS ENUM('pending', 'approved', 'answered', 'hidden');--> statement-breakpoint
ALTER TYPE "public"."member_role" ADD VALUE 'producer';--> statement-breakpoint
ALTER TYPE "public"."member_role" ADD VALUE 'helpdesk';--> statement-breakpoint
ALTER TYPE "public"."member_role" ADD VALUE 'analyst';--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "member_role" NOT NULL,
	"token" text NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "invitations_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "question_votes" (
	"question_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_votes_question_id_registration_id_pk" PRIMARY KEY("question_id","registration_id")
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "kind" "question_kind" DEFAULT 'question' NOT NULL;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "status" "question_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "anonymous" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "votes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "answer_text" text;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "answered_by" text;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "on_stage_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "merged_into_id" uuid;--> statement-breakpoint
ALTER TABLE "session_questions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "max_seats" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_votes" ADD CONSTRAINT "question_votes_question_id_session_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."session_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitations_workspace_idx" ON "invitations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "questions_registration_idx" ON "session_questions" USING btree ("registration_id");--> statement-breakpoint
UPDATE "session_questions" SET "status" = CASE WHEN "answered" THEN 'answered'::question_status ELSE 'approved'::question_status END;--> statement-breakpoint
UPDATE "workspaces" SET "max_seats" = CASE "plan"::text
  WHEN 'starter' THEN 2 WHEN 'growth' THEN 5 WHEN 'pro' THEN 10 WHEN 'one_time' THEN 3 WHEN 'enterprise' THEN 100 ELSE 1 END;
