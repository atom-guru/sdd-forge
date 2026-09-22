import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { findings, projects, sections } from "@/db/schema";
import { requireOrg, atLeast } from "@/lib/tenant";
import { Card, Empty, PageHeader, Bar } from "@/components/ui";
import { PROFILE_BY_ID } from "@/lib/profiles";

export default async function OrgHome({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await requireOrg(slug);

  const list = await db.select().from(projects)
    .where(and(eq(projects.orgId, ctx.org.id), isNull(projects.archivedAt)))
    .orderBy(desc(projects.createdAt));

  const stats = await Promise.all(list.map(async (p) => {
    const secs = await db.select({ status: sections.status, focus: sections.focus })
      .from(sections).where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, p.id)));
    const open = await db.select({ severity: findings.severity })
      .from(findings)
      .where(and(eq(findings.orgId, ctx.org.id), eq(findings.projectId, p.id), eq(findings.status, "open")));
    const live = secs.filter((s) => s.focus !== "excluded");
    return {
      total: live.length,
      done: live.filter((s) => s.status === "approved").length,
      high: open.filter((f) => f.severity === "high").length,
      openCount: open.length,
    };
  }));

  return (
    <>
      <PageHeader
        title="System descriptions"
        lead="One per report. A new period is a new description — roll the last one forward rather than editing it in place."
        actions={atLeast(ctx.role, "editor")
          ? <Link className="btn btn-primary" href={`/o/${slug}/new`}>New description</Link>
          : undefined}
      />

      {!list.length ? (
        <Empty title="Nothing here yet">
          {atLeast(ctx.role, "editor")
            ? <>Start with <Link href={`/o/${slug}/new`}>a new description</Link>. It takes about two minutes to scope, and you can change any of it later.</>
            : <>Nobody has started a description yet. Ask an editor or admin to set one up.</>}
        </Empty>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {list.map((p, i) => {
            const st = stats[i];
            const profile = PROFILE_BY_ID.get(p.profile as never);
            return (
              <Card key={p.id}>
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                    <Link href={`/o/${slug}/p/${p.slug}`} style={{ fontSize: 16, fontWeight: 600 }}>
                      {p.name}
                    </Link>
                    <p className="muted" style={{ margin: "4px 0 0", fontSize: 13.5 }}>
                      {p.reportType === "type2"
                        ? `Type 2 · ${p.periodStart} to ${p.periodEnd}`
                        : `Type 1 · as at ${p.asOfDate}`}
                      {profile ? ` · ${profile.label}` : ""}
                    </p>
                    <p className="faint" style={{ margin: "2px 0 0", fontSize: 13 }}>
                      {p.tscCategories.join(", ")}
                    </p>
                  </div>

                  <div style={{ width: 190 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 5 }}>
                      <span className="muted">Sections approved</span>
                      <span className="muted">{st.done}/{st.total}</span>
                    </div>
                    <Bar value={st.done} total={st.total} tone="var(--good)" />
                  </div>

                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    {st.high > 0
                      ? <span className="pill pill-high">{st.high} to fix</span>
                      : st.openCount > 0
                        ? <span className="pill pill-low">{st.openCount} open</span>
                        : <span className="pill pill-good">No open findings</span>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
