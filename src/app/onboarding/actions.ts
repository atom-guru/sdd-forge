"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { memberships, orgs, platformInvites } from "@/db/schema";
import { newId, slugify } from "@/lib/ids";
import { allowedSignupDomains, signupMode } from "@/lib/features";
import { defaultProjectQuota, isOperator } from "@/lib/operator";
import { logAction, requireUser } from "@/lib/tenant";

export type State = { error?: string };

export async function createOrg(_prev: State, form: FormData): Promise<State> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  const legalName = String(form.get("legalName") ?? "").trim() || null;
  const fullName = String(form.get("fullName") ?? "").trim() || null;
  const jobTitle = String(form.get("jobTitle") ?? "").trim() || null;

  if (name.length < 2) return { error: "Give the organisation a name." };

  // Who may start an organisation, and how many descriptions it gets.
  // The invitation is consumed here rather than when the link was opened, so a
  // half-finished sign-up can be resumed.
  const [invite] = await db.select().from(platformInvites)
    .where(and(
      eq(platformInvites.email, user.email),
      isNull(platformInvites.acceptedAt),
      isNull(platformInvites.revokedAt),
      gt(platformInvites.expiresAt, new Date()),
    )).limit(1);

  const domain = user.email.split("@")[1]?.toLowerCase() ?? "";
  const privileged = isOperator(user.email) || allowedSignupDomains().includes(domain);

  let quota: number | null;
  if (invite) quota = invite.projectQuota;
  else if (privileged || signupMode() !== "invite_only") quota = defaultProjectQuota();
  else {
    return {
      error: "You need an invitation to start a new organisation here. If you were invited " +
             "to help with a description that already exists, use the link in that email — " +
             "it will take you straight to it.",
    };
  }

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
  if (invite) {
    await db.update(platformInvites)
      .set({ acceptedAt: new Date(), acceptedOrgId: orgId })
      .where(eq(platformInvites.id, invite.id));
  }

  await logAction({
    orgId, actorId: user.id, action: "org_created", target: name,
    meta: { projectQuota: quota, fromInvite: invite?.id ?? null },
  });

  redirect(`/o/${slug}/new`);
}
