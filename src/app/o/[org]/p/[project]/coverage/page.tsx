import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { controls, criteriaScope } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { CRITERIA_BY_ID, criteriaFor, TSC_CATEGORIES } from "@/lib/criteria";
import { Card, Notice, PageHeader } from "@/components/ui";
import { setCriterion } from "./actions";

export default async function Coverage({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const [rows, scope] = await Promise.all([
    db.select().from(controls)
      .where(and(eq(controls.orgId, ctx.org.id), eq(controls.projectId, ctx.project.id))),
    db.select().from(criteriaScope)
      .where(and(eq(criteriaScope.orgId, ctx.org.id), eq(criteriaScope.projectId, ctx.project.id))),
  ]);

  const byCriterion = new Map<string, string[]>();
  for (const c of rows) {
    for (const id of c.criteria ?? []) byCriterion.set(id, [...(byCriterion.get(id) ?? []), c.ref]);
  }
  const scopeById = new Map(scope.map((s) => [s.criterionId, s]));
  const applicable = criteriaFor(ctx.project.tscCategories);

  const gaps = applicable.filter((c) => !(byCriterion.get(c.id) ?? []).length && (scopeById.get(c.id)?.applicable ?? true));
  const excluded = applicable.filter((c) => scopeById.get(c.id)?.applicable === false);
  const canEdit = atLeast(ctx.role, "editor");
  const action = setCriterion.bind(null, org, slug);

  const groups = TSC_CATEGORIES
    .filter((cat) => ctx.project.tscCategories.includes(cat.id) || cat.always)
    .map((cat) => ({ cat, items: applicable.filter((c) => c.category === cat.id) }))
    .filter((g) => g.items.length);

  return (
    <>
      <PageHeader
        title="Criteria coverage"
        lead="Every applicable criterion needs a control, or a stated reason it does not apply. This is the completeness test a service auditor runs first."
      />

      {!rows.length && (
        <Notice tone="warn">
          No control matrix imported, so nothing is mapped yet.{" "}
          <Link href={`${base}/controls`}>Import it</Link> and this fills in by itself.
        </Notice>
      )}

      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginBottom: 18, fontSize: 14 }}>
        <span><strong>{applicable.length - gaps.length - excluded.length}</strong> <span className="muted">controlled</span></span>
        <span><strong>{excluded.length}</strong> <span className="muted">not applicable, with a reason</span></span>
        <span style={{ color: gaps.length ? "var(--high)" : undefined }}>
          <strong>{gaps.length}</strong> <span className="muted">still open</span>
        </span>
      </div>

      <div style={{ display: "grid", gap: 16 }}>
        {groups.map(({ cat, items }) => (
          <div key={cat.id}>
            <h2 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: ".05em",
                         color: "var(--text-faint)", margin: "0 0 8px" }}>{cat.label}</h2>
            <Card pad={0}>
              <div className="scroll-x">
                <table className="data">
                  <thead>
                    <tr>
                      <th style={{ width: 74 }}>Criterion</th>
                      <th>Subject</th>
                      <th style={{ width: 200 }}>Controls</th>
                      <th style={{ width: canEdit ? 330 : 200 }}>If it does not apply</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((c) => {
                      const refs = byCriterion.get(c.id) ?? [];
                      const s = scopeById.get(c.id);
                      const na = s?.applicable === false;
                      return (
                        <tr key={c.id} style={{ background: !refs.length && !na ? "var(--high-soft)" : undefined }}>
                          <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}>{c.id}</td>
                          <td>{CRITERIA_BY_ID.get(c.id)?.label}</td>
                          <td style={{ fontSize: 12.5 }}>
                            {refs.length
                              ? refs.join(", ")
                              : na
                                ? <span className="muted">not applicable</span>
                                : <span style={{ color: "var(--high)", fontWeight: 600 }}>none</span>}
                          </td>
                          <td>
                            {canEdit ? (
                              <form action={action} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                <input type="hidden" name="criterionId" value={c.id} />
                                <select className="select" name="applicable" defaultValue={na ? "no" : "yes"}
                                        style={{ width: 92, fontSize: 12.5 }}>
                                  <option value="yes">Applies</option>
                                  <option value="no">Does not</option>
                                </select>
                                <input className="input" name="naReason" defaultValue={s?.naReason ?? ""}
                                       placeholder="Reason, if it does not apply"
                                       style={{ fontSize: 12.5, flex: 1, minWidth: 120 }} />
                                <button className="btn btn-sm" type="submit">Set</button>
                              </form>
                            ) : (
                              <span className="muted" style={{ fontSize: 12.5 }}>{s?.naReason ?? "—"}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        ))}
      </div>

      <p className="muted" style={{ fontSize: 13, marginTop: 18, maxWidth: 680 }}>
        Marking a criterion as not applicable is a disclosure, not a way to make a gap disappear. The reason you
        type here is what appears in the description, so write it as you would want to read it.
      </p>
    </>
  );
}
