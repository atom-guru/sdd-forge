/**
 * Accepting an invitation to bring a new organisation on.
 *
 * This only signs the person in. The invitation is consumed when they actually
 * create their organisation, so somebody who opens the link and wanders off can
 * come back to it rather than finding it spent.
 */
import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { platformInvites, users } from "@/db/schema";
import { newId, sha256 } from "@/lib/ids";
import { issueSession } from "@/lib/session";
import { appUrl } from "@/lib/urls";

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const at = (p: string) => appUrl(p, req.nextUrl.origin);

  const [invite] = await db.select().from(platformInvites)
    .where(and(
      eq(platformInvites.tokenHash, sha256(raw)),
      isNull(platformInvites.acceptedAt),
      isNull(platformInvites.revokedAt),
      gt(platformInvites.expiresAt, new Date()),
    ))
    .limit(1);

  if (!invite) return NextResponse.redirect(at("/login?invite=expired"));

  let [user] = await db.select().from(users).where(eq(users.email, invite.email)).limit(1);
  if (!user) {
    [user] = await db.insert(users).values({ id: newId("usr"), email: invite.email }).returning();
  }
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await issueSession(user.id, user.tokenVersion);

  return NextResponse.redirect(at("/onboarding"));
}
