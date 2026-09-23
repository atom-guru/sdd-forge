CREATE TABLE "platform_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"organisation_name" text,
	"project_quota" integer,
	"note" text,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"invited_by" text NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_org_id" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "project_quota" integer;--> statement-breakpoint
CREATE INDEX "platform_invites_email_idx" ON "platform_invites" USING btree ("email");--> statement-breakpoint
CREATE INDEX "platform_invites_hash_idx" ON "platform_invites" USING btree ("token_hash");