/**
 * Whether somebody may still start an organisation, and on what terms.
 *
 * Asked in two places that must agree: the onboarding action, which creates the
 * organisation, and the organisation switcher, which decides whether to offer
 * the option at all. Offering a door that the action then refuses is worse than
 * not offering it, so both read this.
 */
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { platformInvites } from "@/db/schema";
import { allowedSignupDomains, signupMode } from "@/lib/features";
import { defaultProjectQuota, isOperator } from "@/lib/operator";

export type OrgAllowance = {
  /** The invitation being drawn on, when it is an invitation that permits this. */
  invite: { id: string; projectQuota: number | null; orgQuota: number; orgsCreated: number } | null;
  /** Descriptions the new organisation should be allowed to hold. */
  projectQuota: number | null;
  /** How many more organisations this person may open; null means no limit. */
  remaining: number | null;
};

/**
 * An invitation with allowance left on it. Deliberately not filtered on
 * acceptedAt: that is set when the allowance runs out, and until then the same
 * invitation is drawn on again. Revoked and expired are still honoured.
 */
export async function inviteWithOrgAllowance(email: string) {
  const [invite] = await db.select({
    id: platformInvites.id,
    projectQuota: platformInvites.projectQuota,
    orgQuota: platformInvites.orgQuota,
    orgsCreated: platformInvites.orgsCreated,
  }).from(platformInvites)
    .where(and(
      eq(platformInvites.email, email),
      isNull(platformInvites.revokedAt),
      gt(platformInvites.expiresAt, new Date()),
      lt(platformInvites.orgsCreated, platformInvites.orgQuota),
    )).limit(1);
  return invite ?? null;
}

/**
 * The whole decision, for a signed-in person.
 *
 * Operators and anybody at an allowed domain are not bound by an invitation,
 * and neither is anyone at all when the installation is not invite-only — the
 * same three cases the onboarding action has always recognised.
 */
export async function orgAllowanceFor(email: string): Promise<OrgAllowance> {
  const invite = await inviteWithOrgAllowance(email);
  if (invite) {
    return {
      invite,
      projectQuota: invite.projectQuota,
      remaining: invite.orgQuota - invite.orgsCreated,
    };
  }

  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const privileged = isOperator(email) || allowedSignupDomains().includes(domain);
  if (privileged || signupMode() !== "invite_only") {
    return { invite: null, projectQuota: defaultProjectQuota(), remaining: null };
  }

  return { invite: null, projectQuota: null, remaining: 0 };
}

/** Spend one organisation off an invitation, and retire it once it is used up. */
export function spendOrgAllowance(invite: { id: string; orgQuota: number; orgsCreated: number }, orgId: string) {
  const used = invite.orgsCreated + 1;
  const exhausted = used >= invite.orgQuota;
  return db.update(platformInvites)
    .set({
      orgsCreated: used,
      // The first organisation is the one the invitation is remembered by; the
      // timestamp marks the invitation spent, so it waits for the last.
      acceptedOrgId: sql`coalesce(${platformInvites.acceptedOrgId}, ${orgId})`,
      ...(exhausted ? { acceptedAt: new Date() } : {}),
    })
    .where(eq(platformInvites.id, invite.id));
}
