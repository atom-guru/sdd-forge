/**
 * What has been happening on the installation, as counts and times only.
 *
 * This answers operational questions — has that organisation sent an invitation
 * yet, is anybody working in there — without the operator reading over a
 * customer's shoulder. So it aggregates, and it selects no column that
 * identifies a person: not `target`, which holds the invited email address; not
 * `actorId`; not `meta`; not `ip`. Those stay in audit_log for the
 * organisation's own people, who see them in their own log inside the project.
 *
 * Counts and timestamps answer the question that gets asked. Addresses would
 * answer a different one that nobody asked, on a platform whose operator is an
 * audit firm and whose tenants are its clients.
 *
 * The columns are listed explicitly rather than taken from a `select()`, so
 * adding a field to audit_log can never quietly widen what an operator sees.
 */
import { desc, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

export const ACTIVITY_DAYS = 30;

export type ActivityRow = {
  orgId: string;
  action: string;
  n: number;
  first: Date;
  last: Date;
};

/** Exactly the keys an activity row may carry. Asserted by check:activity-privacy. */
export const ACTIVITY_FIELDS = ["orgId", "action", "n", "first", "last"] as const;

export function loadActivity(days: number = ACTIVITY_DAYS) {
  const since = new Date(Date.now() - days * 24 * 3600 * 1000);
  return db.select({
    orgId: auditLog.orgId,
    action: auditLog.action,
    n: sql<number>`count(*)::int`,
    // mapWith, or these come back as strings while the type above claims Date —
    // which compiles happily and then throws the first time somebody calls a
    // Date method on one.
    first: sql<Date>`min(${auditLog.createdAt})`.mapWith(auditLog.createdAt),
    last: sql<Date>`max(${auditLog.createdAt})`.mapWith(auditLog.createdAt),
  })
    .from(auditLog)
    .where(gt(auditLog.createdAt, since))
    .groupBy(auditLog.orgId, auditLog.action)
    .orderBy(desc(sql`max(${auditLog.createdAt})`))
    .limit(400);
}
