/**
 * Accepting an invitation. The link signs the person in and joins them to the
 * org in one step, with the role and the section scope the inviter chose.
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { invitations, memberships, orgs, projects, users } from "@/db/schema";
import { newId, sha256 } from "@/lib/ids";
import { issueSession } from "@/lib/session";
import { logAction } from "@/lib/tenant";
import { appUrl } from "@/lib/urls";

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const at = (p: string) => appUrl(p, req.nextUrl.origin);

  const [invite] = await db.select().from(invitations)
    .where(and(
      eq(invitations.tokenHash, sha256(raw)),
      isNull(invitations.acceptedAt),
      isNull(invitations.revokedAt),
      gt(invitations.expiresAt, new Date()),
    ))
    .limit(1);

  if (!invite) {
    return NextResponse.redirect(at("/login?invite=expired"));
  }

  let [user] = await db.select().from(users).where(eq(users.email, invite.email)).limit(1);
  if (!user) {
    [user] = await db.insert(users).values({ id: newId("usr"), email: invite.email }).returning();
  }

  const [existing] = await db.select().from(memberships)
    .where(and(eq(memberships.orgId, invite.orgId), eq(memberships.userId, user.id)))
    .limit(1);

  if (!existing) {
    await db.insert(memberships).values({
      id: newId("mem"), orgId: invite.orgId, userId: user.id,
      role: invite.role, sectionKeys: invite.sectionKeys ?? null,
    });
  } else if (existing.role === "contributor" && invite.role !== "contributor") {
    // An upgrade is honoured; a downgrade never is, so a stale link cannot
    // quietly take rights away from somebody.
    await db.update(memberships)
      .set({ role: invite.role, sectionKeys: invite.sectionKeys ?? null })
      .where(eq(memberships.id, existing.id));
  }

  await db.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, invite.id));
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await issueSession(user.id, user.tokenVersion);
  await logAction({
    orgId: invite.orgId, projectId: invite.projectId, actorId: user.id,
    action: "invitation_accepted", target: invite.email, meta: { role: invite.role },
  });

  const [org] = await db.select().from(orgs).where(eq(orgs.id, invite.orgId)).limit(1);
  if (invite.projectId) {
    const [project] = await db.select().from(projects).where(eq(projects.id, invite.projectId)).limit(1);
    if (project) return NextResponse.redirect(at(`/o/${org.slug}/p/${project.slug}/outline`));
  }
  return NextResponse.redirect(at(`/o/${org.slug}`));
}
