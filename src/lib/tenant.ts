/**
 * The only door into tenant data.
 *
 * Every page and action starts by calling one of these. They return the org and
 * project already checked against the caller's membership, so no route ever has
 * to remember to add `where org_id = ...` itself.
 */
import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/db";
import { auditLog, memberships, orgs, projects, users } from "@/db/schema";
import { readSession } from "./session";
import { newId } from "./ids";
import { atLeast as rank, ROLE_LABEL as LABEL, type Role } from "./roles";

export type { Role } from "./roles";
export { ROLE_RANK, ROLE_LABEL, ROLE_HELP, atLeast } from "./roles";

export async function currentUser() {
  const s = await readSession();
  if (!s) return null;
  const [u] = await db.select().from(users).where(eq(users.id, s.uid)).limit(1);
  if (!u || u.tokenVersion !== s.tv) return null;
  return u;
}

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export type OrgContext = {
  user: Awaited<ReturnType<typeof requireUser>>;
  org: typeof orgs.$inferSelect;
  membership: typeof memberships.$inferSelect;
  role: Role;
};

export async function requireOrg(slug: string): Promise<OrgContext> {
  const user = await requireUser();
  const [org] = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);
  if (!org) notFound();
  const [membership] = await db.select().from(memberships)
    .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, user.id))).limit(1);
  // A non-member must not be able to tell an org apart from a typo.
  if (!membership) notFound();
  return { user, org, membership, role: membership.role as Role };
}

export async function requireProject(orgSlug: string, projectSlug: string) {
  const ctx = await requireOrg(orgSlug);
  const [project] = await db.select().from(projects)
    .where(and(eq(projects.orgId, ctx.org.id), eq(projects.slug, projectSlug))).limit(1);
  if (!project) notFound();
  return { ...ctx, project };
}

export function assertRole(role: Role, min: Role, what = "do that") {
  if (!rank(role, min)) throw new Error(`Your role (${LABEL[role]}) cannot ${what}.`);
}

/** Contributors are scoped to named sections; everyone else with edit rights is not. */
export function canEditSection(ctx: { role: Role; membership: { sectionKeys: string[] | null } },
                               sectionKey: string) {
  if (ctx.role === "auditor" || ctx.role === "reviewer") return false;
  if (ctx.role === "contributor") {
    const keys = ctx.membership.sectionKeys;
    return Array.isArray(keys) ? keys.includes(sectionKey) : false;
  }
  return rank(ctx.role, "editor");
}

export function canComment(role: Role) {
  return true; // every role that can see the project can raise a point on it
}

export async function logAction(input: {
  orgId: string; projectId?: string | null; actorId?: string | null;
  action: string; target?: string | null; meta?: Record<string, unknown>;
}) {
  let ip: string | null = null;
  try {
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  } catch { /* outside a request */ }
  await db.insert(auditLog).values({
    id: newId("log"),
    orgId: input.orgId,
    projectId: input.projectId ?? null,
    actorId: input.actorId ?? null,
    action: input.action,
    target: input.target ?? null,
    meta: input.meta ?? null,
    ip,
  });
}
