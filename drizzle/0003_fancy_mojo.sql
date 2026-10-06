ALTER TABLE "platform_invites" ADD COLUMN "org_quota" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_invites" ADD COLUMN "orgs_created" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Invitations accepted before this column existed have already produced their
-- one organisation. Without this they would read as nought-of-one used, and
-- every past invitation would silently grant a second organisation.
UPDATE "platform_invites" SET "orgs_created" = 1 WHERE "accepted_at" IS NOT NULL;
