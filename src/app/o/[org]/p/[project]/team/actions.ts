"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { invitations, memberships, sections, users } from "@/db/schema";
import { newId, newToken } from "@/lib/ids";
import { inviteEmail, sendMail } from "@/lib/mail";
import { assertRole, logAction, requireProject, ROLE_RANK, type Role } from "@/lib/tenant";

export type InviteState = { error?: string; ok?: string; link?: string };

export async function invite(
  orgSlug: string, projectSlug: string, _prev: InviteState, form: FormData,
): Promise<InviteState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "invite people");
  } catch (e) { return { error: (e as Error).message }; }

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "contributor") as Role;
  const sectionKeys = form.getAll("sectionKeys").map(String);
  const message = String(form.get("message") ?? "").trim() || null;

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That does not look like an email address." };
  if (!ROLE_RANK[role]) return { error: "Unknown role." };
  // Nobody can hand out more than they hold.
  if (ROLE_RANK[role] > ROLE_RANK[ctx.role]) {
    return { error: `You cannot invite somebody at a level above your own.` };
  }
  if (role === "contributor" && !sectionKeys.length) {
    return { error: "A contributor needs at least one section, or they will see a document they cannot touch." };
  }

  const { raw, hash } = newToken();
  await db.insert(invitations).values({
    id: newId("inv"), orgId: ctx.org.id, projectId: ctx.project.id, email, role,
    sectionKeys: role === "contributor" ? sectionKeys : null,
    message, tokenHash: hash,
    expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000),
    invitedBy: ctx.user.id,
  });

  const titles = sectionKeys.length
    ? (await db.select({ key: sections.key, title: sections.title }).from(sections)
        .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id))))
        .filter((s) => sectionKeys.includes(s.key)).map((s) => s.title)
    : null;

  const base = process.env.APP_URL ?? "http://localhost:3100";
  const url = `${base}/invite/${raw}`;
  const mail = inviteEmail({
    url, orgName: ctx.org.name, projectName: ctx.project.name,
    inviterName: ctx.user.name ?? ctx.user.email, role, sections: titles, message,
  });
  const res = await sendMail(email, mail.subject, mail.text);

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "invitation_sent", target: email, meta: { role, sections: sectionKeys },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/team`);

  // The link comes back whether or not the mail went, because mail failing
  // quietly is the common case: a filter, a quarantine, a sender the receiving
  // end does not trust. Somebody inviting a colleague cannot diagnose any of
  // that, and should not have to wait for a support thread to find out.
  return {
    ok: res.delivered
      ? `Invitation emailed to ${email}.`
      : `The invitation is ready, but the email could not be sent to ${email}.`,
    link: url,
  };
}

/**
 * Issue a fresh link for an invitation that has not been accepted.
 *
 * Only the hash of a token is stored, so the original link cannot be shown
 * again — there is nothing to show. Rotating is the honest answer: the new link
 * works, the old one stops, and the person who lost the first is not left
 * waiting for an email that may never arrive.
 */
export async function newInviteLink(
  orgSlug: string, projectSlug: string, _prev: InviteState, form: FormData,
): Promise<InviteState> {
  let ctx;
  try {
    ctx = await requireProject(orgSlug, projectSlug);
    assertRole(ctx.role, "editor", "issue an invitation link");
  } catch (e) { return { error: (e as Error).message }; }

  const id = String(form.get("id"));
  const [inv] = await db.select().from(invitations)
    .where(and(eq(invitations.orgId, ctx.org.id), eq(invitations.id, id))).limit(1);
  if (!inv) return { error: "That invitation no longer exists." };
  if (inv.acceptedAt) return { error: "That invitation has already been accepted." };
  if (inv.revokedAt) return { error: "That invitation was revoked. Invite them again instead." };

  const { raw, hash } = newToken();
  await db.update(invitations)
    .set({ tokenHash: hash, expiresAt: new Date(Date.now() + 14 * 24 * 3600 * 1000) })
    .where(eq(invitations.id, id));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "invitation_link_reissued", target: inv.email,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/team`);

  const base = process.env.APP_URL ?? "http://localhost:3100";
  return { ok: `A new link for ${inv.email}. The previous one no longer works.`, link: `${base}/invite/${raw}` };
}

export async function revokeInvite(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "revoke an invitation");
  await db.update(invitations).set({ revokedAt: new Date() })
    .where(and(eq(invitations.orgId, ctx.org.id), eq(invitations.id, String(form.get("id")))));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/team`);
}

export async function changeMember(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "admin", "change somebody's role");
  const id = String(form.get("id"));
  const role = String(form.get("role")) as Role;
  const sectionKeys = form.getAll("sectionKeys").map(String);

  const [target] = await db.select().from(memberships)
    .where(and(eq(memberships.orgId, ctx.org.id), eq(memberships.id, id))).limit(1);
  if (!target) throw new Error("That person is not in this organisation.");
  if (target.userId === ctx.user.id && target.role === "owner") {
    throw new Error("You cannot change your own owner role. Ask another owner to do it.");
  }
  if (ROLE_RANK[role] > ROLE_RANK[ctx.role]) throw new Error("You cannot promote somebody above your own level.");

  await db.update(memberships)
    .set({ role, sectionKeys: role === "contributor" ? sectionKeys : null })
    .where(eq(memberships.id, id));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "member_role_changed", target: target.userId, meta: { role },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/team`);
}

export async function removeMember(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "admin", "remove somebody");
  const id = String(form.get("id"));
  const [target] = await db.select().from(memberships)
    .where(and(eq(memberships.orgId, ctx.org.id), eq(memberships.id, id))).limit(1);
  if (!target) return;
  if (target.role === "owner") throw new Error("Remove the owner role first.");
  await db.delete(memberships).where(eq(memberships.id, id));

  const [who] = await db.select({ email: users.email }).from(users).where(eq(users.id, target.userId)).limit(1);
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "member_removed", target: who?.email ?? target.userId,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/team`);
}
