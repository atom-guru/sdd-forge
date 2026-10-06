"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { memberships, orgs } from "@/db/schema";
import { newId, slugify } from "@/lib/ids";
import { orgAllowanceFor, spendOrgAllowance } from "@/lib/invites";
import { logAction, requireUser } from "@/lib/tenant";

export type State = { error?: string };

export async function createOrg(_prev: State, form: FormData): Promise<State> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  const legalName = String(form.get("legalName") ?? "").trim() || null;
  const fullName = String(form.get("fullName") ?? "").trim() || null;
  const jobTitle = String(form.get("jobTitle") ?? "").trim() || null;

  if (name.length < 2) return { error: "Give the organisation a name." };

  // Who may start an organisation, and how many descriptions it gets. The
  // allowance is drawn on here rather than when the link was opened, so a
  // half-finished sign-up can be resumed — and so an invitation that permits
  // several organisations is spent one at a time.
  const allowance = await orgAllowanceFor(user.email);
  const invite = allowance.invite;

  if (allowance.remaining === 0) {
    const [held] = await db.select({ id: memberships.id }).from(memberships)
      .where(eq(memberships.userId, user.id)).limit(1);
    return {
      error: held
        ? "Your invitation does not cover another organisation. Each company you write a " +
          "description for needs one of its own, so ask whoever invited you to raise the " +
          "allowance or send a second invitation."
        : "You need an invitation to start a new organisation here. If you were invited " +
          "to help with a description that already exists, use the link in that email — " +
          "it will take you straight to it.",
    };
  }
  const quota = allowance.projectQuota;

  let slug = slugify(name);
  const [clash] = await db.select({ id: orgs.id }).from(orgs).where(eq(orgs.slug, slug)).limit(1);
  if (clash) slug = `${slug}-${newId("x").slice(2, 6)}`;

  const orgId = newId("org");
  await db.insert(orgs).values({ id: orgId, slug, name, legalName, projectQuota: quota });
  await db.insert(memberships).values({
    id: newId("mem"), orgId, userId: user.id, role: "owner", sectionKeys: null,
  });
  if (fullName || jobTitle) {
    const { users } = await import("@/db/schema");
    await db.update(users).set({ name: fullName, title: jobTitle }).where(eq(users.id, user.id));
  }
  if (invite) await spendOrgAllowance(invite, orgId);

  await logAction({
    orgId, actorId: user.id, action: "org_created", target: name,
    meta: { projectQuota: quota, fromInvite: invite?.id ?? null },
  });

  redirect(`/o/${slug}/new`);
}
