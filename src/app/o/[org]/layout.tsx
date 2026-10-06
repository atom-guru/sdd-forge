import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, orgs } from "@/db/schema";
import { requireOrg, ROLE_LABEL } from "@/lib/tenant";
import { orgAllowanceFor } from "@/lib/invites";
import { isOperator } from "@/lib/operator";
import { Brand, Shell } from "@/components/ui";
import { signOut } from "./actions";

export default async function OrgLayout(
  { children, params }: { children: React.ReactNode; params: Promise<{ org: string }> },
) {
  const { org: slug } = await params;
  const ctx = await requireOrg(slug);

  const mine = await db.select({ slug: orgs.slug, name: orgs.name })
    .from(memberships).innerJoin(orgs, eq(orgs.id, memberships.orgId))
    .where(eq(memberships.userId, ctx.user.id));

  // Somebody writing for a second company needs a second organisation and had
  // nowhere to ask for one: this menu only appeared once you already had two,
  // which is precisely the state you could not reach without it. Asking the
  // same question the onboarding action asks means the option shows up exactly
  // when taking it would work.
  const { remaining } = await orgAllowanceFor(ctx.user.email);
  const mayAddOrg = remaining === null || remaining > 0;

  return (
    <Shell nav={
      <>
        <Brand href={`/o/${slug}`} />
        <span className="faint">/</span>
        {mine.length > 1 || mayAddOrg ? (
          <details style={{ position: "relative" }}>
            <summary style={{ cursor: "pointer", listStyle: "none", fontWeight: 600, fontSize: 14 }}>
              {ctx.org.name} ▾
            </summary>
            <div className="card" style={{ position: "absolute", top: 28, left: 0, minWidth: 200, padding: 6, zIndex: 30 }}>
              {mine.map((o) => (
                <Link key={o.slug} href={`/o/${o.slug}`}
                      style={{ display: "block", padding: "7px 10px", borderRadius: 6, color: "var(--text)", fontSize: 14 }}>
                  {o.name}
                </Link>
              ))}
              {mayAddOrg && (
                <Link href="/onboarding" style={{ display: "block", padding: "7px 10px", fontSize: 14 }}>
                  New organisation…
                </Link>
              )}
            </div>
          </details>
        ) : (
          <strong style={{ fontSize: 14 }}>{ctx.org.name}</strong>
        )}

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
          {isOperator(ctx.user.email) && (
            <Link href="/admin" style={{ fontSize: 13.5, color: "var(--text-muted)" }}>Operator</Link>
          )}
          <Link href={`/o/${slug}/settings`} style={{ fontSize: 13.5, color: "var(--text-muted)" }}>Settings</Link>
          <span className="pill pill-plain" title={ctx.user.email}>{ROLE_LABEL[ctx.role]}</span>
          <form action={signOut}>
            <button className="btn btn-sm" type="submit">Sign out</button>
          </form>
        </div>
      </>
    }>
      {children}
    </Shell>
  );
}
