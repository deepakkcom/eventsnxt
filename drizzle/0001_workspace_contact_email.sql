ALTER TABLE "workspaces" ADD COLUMN "contact_email" text;--> statement-breakpoint
UPDATE "workspaces" w SET "contact_email" = u."email"
FROM "memberships" m JOIN "users" u ON u."id" = m."user_id"
WHERE m."workspace_id" = w."id" AND m."role" = 'owner' AND w."contact_email" IS NULL;
