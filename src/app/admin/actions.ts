"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { orgs, platformInvites, projects } from "@/db/schema";
import { newId, newToken } from "@/lib/ids";
import { ACTIVITY_DAYS, loadActivity } from "@/lib/activity";
import { raiseOrgAllowance } from "@/lib/invites";
import { platformInviteEmail, sendMail } from "@/lib/mail";
import { isOperator } from "@/lib/operator";
import { logAction, requireUser } from "@/lib/tenant";

async function requireOperator() {
  const user = await requireUser();
  if (!isOperator(user.email)) {
    // Not "forbidden": somebody who is not an operator has no business knowing
    // this screen exists.
    const { notFound } = await import("next/navigation");
    notFound();
  }
  return user;
}

export type InviteState = { error?: string; ok?: string; link?: string };

export async function issueInvite(_prev: InviteState, form: FormData): Promise<InviteState> {
  const user = await requireOperator();

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "That does not look like an email address." };
  }

  const rawQuota = String(form.get("projectQuota") ?? "").trim();
  const quota = rawQuota === "" || rawQuota === "unlimited" ? null : Number(rawQuota);
  if (quota !== null && (!Number.isInteger(quota) || quota < 1 || quota > 100)) {
    return { error: "The number of descriptions has to be between 1 and 100, or left blank for no limit." };
  }

  // One organisation per company they write a description for. More than one is
  // for somebody working across several unrelated companies, which has to mean
  // separate organisations: the organisation is the confidentiality boundary,
  // and everybody inside one can read everything in it.
  const rawOrgs = String(form.get("orgQuota") ?? "").trim();
  const orgQuota = rawOrgs === "" ? 1 : Number(rawOrgs);
  if (!Number.isInteger(orgQuota) || orgQuota < 1 || orgQuota > 50) {
    return { error: "The number of organisations has to be a whole number between 1 and 50." };
  }

  const [existing] = await db.select({ id: platformInvites.id }).from(platformInvites)
    .where(and(
      eq(platformInvites.email, email),
      isNull(platformInvites.acceptedAt),
      isNull(platformInvites.revokedAt),
    )).limit(1);
  if (existing) {
    return { error: `${email} already has an invitation waiting. Revoke it first to issue another.` };
  }

  const { raw, hash } = newToken();
  await db.insert(platformInvites).values({
    id: newId("pinv"), email,
    organisationName: String(form.get("organisationName") ?? "").trim() || null,
    projectQuota: quota,
    orgQuota,
    note: String(form.get("note") ?? "").trim() || null,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    invitedBy: user.id,
  });

  const base = process.env.APP_URL ?? "http://localhost:3100";
  const url = `${base}/join/${raw}`;
  const mail = platformInviteEmail({
    url, inviterName: user.name ?? user.email, quota,
    note: String(form.get("note") ?? "").trim() || null,
  });
  const res = await sendMail(email, mail.subject, mail.text);

  await logAction({
    orgId: "platform", actorId: user.id, action: "platform_invite_issued",
    target: email, meta: { projectQuota: quota, orgQuota },
  });
  revalidatePath("/admin");

  // Returned whether or not the mail went. See the note on the project invite:
  // a link in hand beats an email nobody can trace.
  return {
    ok: res.delivered
      ? `Invitation emailed to ${email}.`
      : `The invitation is ready, but the email could not be sent to ${email}.`,
    link: url,
  };
}

/**
 * Issue a fresh link for a platform invitation that has not been used up.
 *
 * Only the hash is stored, so the original cannot be shown again. Rotating
 * gives the operator something to paste without keeping a usable secret in the
 * database, which after an environment dump is the point.
 */
export async function newPlatformInviteLink(_prev: InviteState, form: FormData): Promise<InviteState> {
  const user = await requireOperator();
  const id = String(form.get("id"));

  const [inv] = await db.select().from(platformInvites)
    .where(eq(platformInvites.id, id)).limit(1);
  if (!inv) return { error: "That invitation no longer exists." };
  if (inv.revokedAt) return { error: "That invitation was revoked. Issue a new one instead." };
  if (inv.orgsCreated >= inv.orgQuota) {
    return { error: "That invitation has no organisations left on it. Raise its allowance first." };
  }

  const { raw, hash } = newToken();
  await db.update(platformInvites)
    .set({ tokenHash: hash, expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000) })
    .where(eq(platformInvites.id, id));

  await logAction({
    orgId: "platform", actorId: user.id, action: "platform_invite_link_reissued", target: inv.email,
  });
  revalidatePath("/admin");

  const base = process.env.APP_URL ?? "http://localhost:3100";
  return { ok: `A new link for ${inv.email}. The previous one no longer works.`, link: `${base}/join/${raw}` };
}

export async function revokeInvite(form: FormData) {
  const user = await requireOperator();
  const id = String(form.get("id"));
  await db.update(platformInvites).set({ revokedAt: new Date() })
    .where(eq(platformInvites.id, id));
  await logAction({ orgId: "platform", actorId: user.id, action: "platform_invite_revoked", target: id });
  revalidatePath("/admin");
}

export async function setOrgQuota(form: FormData) {
  const user = await requireOperator();
  const orgId = String(form.get("orgId"));
  const raw = String(form.get("projectQuota") ?? "").trim();
  const quota = raw === "" ? null : Number(raw);
  if (quota !== null && (!Number.isInteger(quota) || quota < 0 || quota > 100)) return;

  await db.update(orgs).set({ projectQuota: quota }).where(eq(orgs.id, orgId));
  await logAction({
    orgId, actorId: user.id, action: "org_quota_changed", meta: { projectQuota: quota },
  });
  revalidatePath("/admin");
}

/**
 * Give an invitation room for another organisation, rather than revoking it and
 * inviting again — which would hand somebody a fresh link for an account they
 * already hold. The rules live in lib/invites.ts beside the rest of the
 * allowance arithmetic, so a check can exercise them without an operator.
 */
export async function setInviteOrgQuota(form: FormData) {
  const user = await requireOperator();
  const id = String(form.get("id"));
  const wanted = Number(String(form.get("orgQuota") ?? "").trim());
  if (!Number.isInteger(wanted) || wanted < 1 || wanted > 50) return;

  const result = await raiseOrgAllowance(id, wanted);
  if (!result) return;

  await logAction({
    orgId: "platform", actorId: user.id, action: "platform_invite_org_quota_changed",
    target: result.email, meta: { orgQuota: result.orgQuota, orgsCreated: result.orgsCreated },
  });
  revalidatePath("/admin");
}

export async function loadAdminData() {
  await requireOperator();
  const [invites, orgRows, projectRows, activity] = await Promise.all([
    db.select().from(platformInvites).orderBy(desc(platformInvites.createdAt)).limit(100),
    db.select().from(orgs).orderBy(desc(orgs.createdAt)).limit(200),
    db.select({ orgId: projects.orgId, id: projects.id, archivedAt: projects.archivedAt })
      .from(projects),
    loadActivity(),
  ]);
  const used = new Map<string, number>();
  for (const p of projectRows) {
    if (p.archivedAt) continue;
    used.set(p.orgId, (used.get(p.orgId) ?? 0) + 1);
  }
  return { invites, orgs: orgRows, used, activity, activityDays: ACTIVITY_DAYS };
}
