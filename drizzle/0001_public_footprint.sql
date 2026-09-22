CREATE TABLE "public_claims" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"project_id" text NOT NULL,
	"source_id" text,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"quote" text,
	"occurred_on" date,
	"source" text DEFAULT 'rule' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"fingerprint" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "public_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"project_id" text NOT NULL,
	"url" text NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"title" text,
	"status" text DEFAULT 'ok' NOT NULL,
	"http_status" integer,
	"bytes" integer,
	"text" text,
	"error" text,
	"discovered_by" text DEFAULT 'probe' NOT NULL,
	"include_in_checks" boolean DEFAULT true NOT NULL,
	"fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "public_domains" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "public_claims" ADD CONSTRAINT "public_claims_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_claims" ADD CONSTRAINT "public_claims_source_id_public_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."public_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_sources" ADD CONSTRAINT "public_sources_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "public_claims_project_fingerprint" ON "public_claims" USING btree ("project_id","fingerprint");--> statement-breakpoint
CREATE INDEX "public_claims_project_kind_idx" ON "public_claims" USING btree ("project_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "public_sources_project_url" ON "public_sources" USING btree ("project_id","url");