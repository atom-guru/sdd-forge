import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { loginTokens, memberships, orgs, users } from "@/db/schema";
import { newId, sha256 } from "@/lib/ids";
import { issueSession } from "@/lib/session";
import { logAction } from "@/lib/tenant";

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("token");
  const base = process.env.APP_URL ?? req.nextUrl.origin;
  if (!raw) return NextResponse.redirect(new URL("/login", base));

  const [token] = await db.select().from(loginTokens)
    .where(and(
      eq(loginTokens.tokenHash, sha256(raw)),
      isNull(loginTokens.usedAt),
      gt(loginTokens.expiresAt, new Date()),
    ))
    .limit(1);

  if (!token) {
    return NextResponse.redirect(new URL("/login?expired=1", base));
  }

  await db.update(loginTokens).set({ usedAt: new Date() }).where(eq(loginTokens.id, token.id));

  let [user] = await db.select().from(users).where(eq(users.email, token.email)).limit(1);
  if (!user) {
    [user] = await db.insert(users)
      .values({ id: newId("usr"), email: token.email })
      .returning();
  }
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await issueSession(user.id, user.tokenVersion);

  const [first] = await db.select({ slug: orgs.slug, orgId: orgs.id })
    .from(memberships)
    .innerJoin(orgs, eq(orgs.id, memberships.orgId))
    .where(eq(memberships.userId, user.id))
    .limit(1);

  if (first) {
    await logAction({ orgId: first.orgId, actorId: user.id, action: "signed_in" });
    return NextResponse.redirect(new URL(`/o/${first.slug}`, base));
  }
  return NextResponse.redirect(new URL("/onboarding", base));
}
