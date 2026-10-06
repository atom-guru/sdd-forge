/**
 * One schema, every table tenant-scoped.
 *
 * Rule of the house: anything that belongs to a customer carries `orgId`, and
 * every query filters on it. Multi-tenancy that depends on remembering a join
 * condition is multi-tenancy that leaks, so the column is not nullable and the
 * data layer in src/lib/tenant.ts is the only place allowed to supply it.
 */
import {
  pgTable, text, timestamp, boolean, integer, jsonb, uniqueIndex, index, date,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const now = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull(),
  name: text("name"),
  title: text("title"),                       // printed on sign-offs
  tokenVersion: integer("token_version").default(0).notNull(), // bump to sign out everywhere
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => [uniqueIndex("users_email_key").on(t.email)]);

export const orgs = pgTable("orgs", {
  id: id(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  legalName: text("legal_name"),
  aiKey: text("ai_key"),                      // per-tenant Anthropic key, optional
  aiEnabled: boolean("ai_enabled").default(false).notNull(),
  /** How many descriptions this organisation may hold. Null means no limit. */
  projectQuota: integer("project_quota"),
  createdAt: now(),
}, (t) => [uniqueIndex("orgs_slug_key").on(t.slug)]);

/** Org-wide role. Section-level access is narrowed further by `invitations`. */
export const memberships = pgTable("memberships", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull(),               // owner|admin|editor|contributor|reviewer|auditor
  sectionKeys: jsonb("section_keys").$type<string[] | null>(),  // null = all sections
  createdAt: now(),
}, (t) => [uniqueIndex("memberships_org_user_key").on(t.orgId, t.userId)]);

/** Passwordless sign-in. The raw token is only ever in the email. */
export const loginTokens = pgTable("login_tokens", {
  id: id(),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  invitationId: text("invitation_id"),
  createdAt: now(),
}, (t) => [index("login_tokens_hash_idx").on(t.tokenHash)]);

export const invitations = pgTable("invitations", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  projectId: text("project_id"),
  email: text("email").notNull(),
  role: text("role").notNull(),
  sectionKeys: jsonb("section_keys").$type<string[] | null>(),
  message: text("message"),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  invitedBy: text("invited_by").notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => [index("invitations_org_idx").on(t.orgId), index("invitations_hash_idx").on(t.tokenHash)]);

/**
 * An invitation to bring a whole new organisation onto a shared installation.
 *
 * The `invitations` table above is for colleagues joining a description that
 * already exists. This is the other direction: the operator of a hosted instance
 * inviting a company that has nothing yet, with a cap on how many descriptions
 * they may create.
 */
export const platformInvites = pgTable("platform_invites", {
  id: id(),
  email: text("email").notNull(),
  organisationName: text("organisation_name"),
  projectQuota: integer("project_quota"),      // null = no limit
  /**
   * How many organisations this one invitation may start, and how many it has.
   *
   * Somebody writing descriptions for several companies needs an organisation
   * each, because the organisation is the confidentiality boundary: two
   * unrelated clients sharing one would let either side read the other's
   * description and see the other's people. Rather than issue such a person a
   * separate invitation per client, the invitation says how many organisations
   * they may open. It is spent when the count reaches the allowance, which is
   * why acceptedAt is set then rather than on the first one.
   */
  orgQuota: integer("org_quota").default(1).notNull(),
  orgsCreated: integer("orgs_created").default(0).notNull(),
  note: text("note"),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  invitedBy: text("invited_by").notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  acceptedOrgId: text("accepted_org_id"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => [
  index("platform_invites_email_idx").on(t.email),
  index("platform_invites_hash_idx").on(t.tokenHash),
]);

/** One SDD. Everything below hangs off this. */
export const projects = pgTable("projects", {
  id: id(),
  orgId: text("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  legalEntityName: text("legal_entity_name"),
  profile: text("profile").notNull(),          // saas_multitenant | fintech | healthcare | ...
  reportType: text("report_type").notNull(),   // type1 | type2
  periodStart: date("period_start"),
  periodEnd: date("period_end"),
  asOfDate: date("as_of_date"),                // type 1
  tscCategories: jsonb("tsc_categories").$type<string[]>().notNull(),
  subserviceMethod: text("subservice_method").default("carve_out").notNull(),
  auditFirmName: text("audit_firm_name"),
  /** Domains we are allowed to read publicly. Nothing is fetched without one. */
  publicDomains: jsonb("public_domains").$type<string[]>().default([]).notNull(),
  serviceAuditorContact: text("service_auditor_contact"),
  status: text("status").default("draft").notNull(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdBy: text("created_by").notNull(),
  createdAt: now(),
}, (t) => [uniqueIndex("projects_org_slug_key").on(t.orgId, t.slug)]);

export const sections = pgTable("sections", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  key: text("key").notNull(),                  // stable across roll-forwards
  title: text("title").notNull(),
  position: integer("position").notNull(),
  dcRefs: jsonb("dc_refs").$type<string[]>().notNull(),   // which DC 200 criteria this answers
  focus: text("focus").default("standard").notNull(),     // light | standard | deep | excluded
  guidance: text("guidance"),
  prompts: jsonb("prompts").$type<string[]>(),
  contentMd: text("content_md").default("").notNull(),
  status: text("status").default("not_started").notNull(),
  ownerId: text("owner_id"),
  wordTarget: integer("word_target"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: text("updated_by"),
  createdAt: now(),
}, (t) => [uniqueIndex("sections_project_key").on(t.projectId, t.key)]);

export const sectionVersions = pgTable("section_versions", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull(),
  sectionId: text("section_id").notNull().references(() => sections.id, { onDelete: "cascade" }),
  contentMd: text("content_md").notNull(),
  note: text("note"),
  authorId: text("author_id").notNull(),
  createdAt: now(),
}, (t) => [index("section_versions_section_idx").on(t.sectionId, t.createdAt)]);

export const comments = pgTable("comments", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull(),
  sectionId: text("section_id"),
  parentId: text("parent_id"),
  authorId: text("author_id").notNull(),
  body: text("body").notNull(),
  kind: text("kind").default("internal").notNull(),  // internal | auditor
  status: text("status").default("open").notNull(),
  quote: text("quote"),
  resolvedBy: text("resolved_by"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => [index("comments_section_idx").on(t.sectionId)]);

/** An immutable snapshot of the whole document, hashed so a sign-off means something. */
export const documentVersions = pgTable("document_versions", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  versionNo: integer("version_no").notNull(),
  label: text("label"),
  snapshot: jsonb("snapshot").$type<unknown>().notNull(),
  hash: text("hash").notNull(),
  status: text("status").default("draft").notNull(),  // draft | circulated | final | superseded
  createdBy: text("created_by").notNull(),
  createdAt: now(),
}, (t) => [uniqueIndex("document_versions_project_no").on(t.projectId, t.versionNo)]);

export const signoffs = pgTable("signoffs", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull(),
  documentVersionId: text("document_version_id").notNull()
    .references(() => documentVersions.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull(),
  stage: text("stage").notNull(),              // preparer | reviewer | approver | management
  decision: text("decision").notNull(),        // approved | rejected
  signerName: text("signer_name").notNull(),
  signerTitle: text("signer_title"),
  statement: text("statement").notNull(),      // exact wording the signer agreed to
  note: text("note"),
  hashSigned: text("hash_signed").notNull(),   // the document hash at signing time
  ip: text("ip"),
  userAgent: text("user_agent"),
  signedAt: now(),
});

export const controlImports = pgTable("control_imports", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  sheet: text("sheet"),
  mapping: jsonb("mapping").$type<Record<string, number>>().notNull(),
  rowCount: integer("row_count").default(0).notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: now(),
});

export const controls = pgTable("controls", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  importId: text("import_id"),
  ref: text("ref").notNull(),
  description: text("description").notNull(),
  owner: text("owner"),
  frequency: text("frequency"),
  isAutomated: text("is_automated"),
  criteria: jsonb("criteria").$type<string[]>().notNull(),
  naReason: text("na_reason"),
  createdAt: now(),
}, (t) => [index("controls_project_idx").on(t.projectId)]);

/** Which criteria are in scope, and why any are not. DC 200 wants the reason stated. */
export const criteriaScope = pgTable("criteria_scope", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  criterionId: text("criterion_id").notNull(),
  applicable: boolean("applicable").default(true).notNull(),
  naReason: text("na_reason"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("criteria_scope_project_criterion").on(t.projectId, t.criterionId)]);

export const vendors = pgTable("vendors", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  servicesProvided: text("services_provided"),
  method: text("method").default("carve_out").notNull(), // carve_out | inclusive | vendor_only
  criteriaRelied: jsonb("criteria_relied").$type<string[]>().notNull(),
  csocs: jsonb("csocs").$type<{ text: string; criteria: string[] }[]>().notNull(),
  dataShared: text("data_shared"),
  location: text("location"),
  reportObtained: text("report_obtained"),     // e.g. "SOC 2 Type 2, 2025-01-01 to 2025-12-31"
  notes: text("notes"),
  createdAt: now(),
});

export const cuecs = pgTable("cuecs", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  ref: text("ref").notNull(),
  text: text("text").notNull(),
  criteria: jsonb("criteria").$type<string[]>().notNull(),
  relatedControlRefs: jsonb("related_control_refs").$type<string[]>().notNull(),
  source: text("source").default("manual").notNull(),   // manual | extracted | rolled_forward
  createdAt: now(),
});

/** Kept during the period, not reconstructed at year end. */
export const systemChanges = pgTable("system_changes", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  occurredOn: date("occurred_on").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  impact: text("impact"),
  significant: boolean("significant").default(false).notNull(),
  criteria: jsonb("criteria").$type<string[]>().notNull(),
  recordedBy: text("recorded_by").notNull(),
  createdAt: now(),
});

export const incidents = pgTable("incidents", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  occurredOn: date("occurred_on").notNull(),
  detectedOn: date("detected_on"),
  resolvedOn: date("resolved_on"),
  title: text("title").notNull(),
  description: text("description"),
  impact: text("impact"),
  severity: text("severity").default("low").notNull(),
  disclosedToUserEntities: boolean("disclosed_to_user_entities").default(false).notNull(),
  discloseInDescription: boolean("disclose_in_description").default(false).notNull(),
  correctiveActions: text("corrective_actions"),
  criteria: jsonb("criteria").$type<string[]>().notNull(),
  recordedBy: text("recorded_by").notNull(),
  createdAt: now(),
});

/** Anything uploaded for comparison: policies, last year's SDD, the assertion. */
export const documents = pgTable("documents", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  docType: text("doc_type").default("policy").notNull(), // policy | prior_sdd | assertion | other
  filename: text("filename").notNull(),
  storageKey: text("storage_key").notNull(),
  mime: text("mime"),
  bytes: integer("bytes"),
  text: text("text"),
  effectiveDate: date("effective_date"),
  uploadedBy: text("uploaded_by").notNull(),
  createdAt: now(),
});

/**
 * A page of the company's own public footprint: trust page, privacy notice,
 * subprocessor list, SLA, status page. What customers can already read.
 */
export const publicSources = pgTable("public_sources", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  kind: text("kind").default("other").notNull(),   // trust|security|privacy|terms|sla|subprocessors|status|dpa|about|other
  title: text("title"),
  status: text("status").default("ok").notNull(),  // ok|not_found|blocked|error
  httpStatus: integer("http_status"),
  bytes: integer("bytes"),
  text: text("text"),
  error: text("error"),
  discoveredBy: text("discovered_by").default("probe").notNull(), // probe|search|manual
  includeInChecks: boolean("include_in_checks").default(true).notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => [uniqueIndex("public_sources_project_url").on(t.projectId, t.url)]);

/** One testable statement found on a public page. */
export const publicClaims = pgTable("public_claims", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  sourceId: text("source_id").references(() => publicSources.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),          // uptime|notification|retention|encryption|certification|subprocessor|region|rto|rpo|incident|headcount|other
  value: text("value").notNull(),
  quote: text("quote"),
  occurredOn: date("occurred_on"),       // for publicly disclosed incidents
  source: text("source").default("rule").notNull(),   // rule | ai
  status: text("status").default("new").notNull(),    // new | accepted | dismissed
  fingerprint: text("fingerprint").notNull(),
  createdAt: now(),
}, (t) => [
  uniqueIndex("public_claims_project_fingerprint").on(t.projectId, t.fingerprint),
  index("public_claims_project_kind_idx").on(t.projectId, t.kind),
]);

export const checkRuns = pgTable("check_runs", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  mode: text("mode").notNull(),                 // rules | rules_ai
  summary: jsonb("summary").$type<Record<string, number>>(),
  error: text("error"),
  startedAt: now(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  createdBy: text("created_by").notNull(),
});

export const findings = pgTable("findings", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  runId: text("run_id"),
  ruleId: text("rule_id").notNull(),
  kind: text("kind").notNull(),                 // coverage | contradiction | language | scope | ...
  severity: text("severity").notNull(),         // high | medium | low | info
  title: text("title").notNull(),
  detail: text("detail"),
  left: jsonb("left").$type<{ label: string; where?: string; quote?: string } | null>(),
  right: jsonb("right").$type<{ label: string; where?: string; quote?: string } | null>(),
  fingerprint: text("fingerprint").notNull(),   // stable, so a re-run keeps your triage
  status: text("status").default("open").notNull(),  // open | accepted | dismissed | fixed
  note: text("note"),
  source: text("source").default("rule").notNull(),  // rule | ai
  resolvedBy: text("resolved_by"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => [
  uniqueIndex("findings_project_fingerprint").on(t.projectId, t.fingerprint),
  index("findings_project_status_idx").on(t.projectId, t.status),
]);

export const auditLog = pgTable("audit_log", {
  id: id(),
  orgId: text("org_id").notNull(),
  projectId: text("project_id"),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  target: text("target"),
  meta: jsonb("meta").$type<Record<string, unknown>>(),
  ip: text("ip"),
  createdAt: now(),
}, (t) => [index("audit_log_org_idx").on(t.orgId, t.createdAt)]);
