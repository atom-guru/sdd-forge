import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { incidents, systemChanges } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { Card, Empty, Notice, PageHeader } from "@/components/ui";
import { addChange, addIncident, removeEntry } from "./actions";

export default async function LogPage({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;
  const p = ctx.project;

  const [incs, chgs] = await Promise.all([
    db.select().from(incidents)
      .where(and(eq(incidents.orgId, ctx.org.id), eq(incidents.projectId, p.id)))
      .orderBy(desc(incidents.occurredOn)),
    db.select().from(systemChanges)
      .where(and(eq(systemChanges.orgId, ctx.org.id), eq(systemChanges.projectId, p.id)))
      .orderBy(desc(systemChanges.occurredOn)),
  ]);

  const canAdd = atLeast(ctx.role, "contributor");
  const canDelete = atLeast(ctx.role, "editor");
  const outside = (d: string) => Boolean(p.periodStart && p.periodEnd && (d < p.periodStart || d > p.periodEnd));

  return (
    <>
      <PageHeader
        title="Incidents and changes"
        lead={p.reportType === "type2"
          ? `Kept as the period runs, not reconstructed at the end of it. The period is ${p.periodStart} to ${p.periodEnd}.`
          : "A Type 1 report describes the system at a date, so these do not appear in the document — but keeping the log now makes next year's Type 2 far easier."}
      />

      {p.reportType === "type2" && !incs.length && (
        <Notice>
          Nothing logged. If there genuinely were no incidents, that is a fine answer — but the description has to
          say so in a sentence rather than leaving the section empty.
        </Notice>
      )}

      <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))" }}>
        <section>
          <h2 style={{ fontSize: 15, margin: "0 0 10px" }}>Incidents</h2>
          {incs.length === 0 ? (
            <Empty title="No incidents recorded" />
          ) : (
            <Card pad={0} style={{ marginBottom: 12 }}>
              {incs.map((i, n) => (
                <div key={i.id} style={{ padding: "12px 14px", borderTop: n ? "1px solid var(--border)" : "none" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 14 }}>{i.title}</strong>
                    <span className={`pill ${i.severity === "high" ? "pill-high" : i.severity === "medium" ? "pill-medium" : "pill-plain"}`}>
                      {i.severity}
                    </span>
                    {i.discloseInDescription && <span className="pill pill-info">in the description</span>}
                    {outside(i.occurredOn) && <span className="pill pill-high">outside the period</span>}
                  </div>
                  <div className="muted" style={{ fontSize: 12.8, marginTop: 3 }}>
                    {i.occurredOn}
                    {i.resolvedOn ? ` — resolved ${i.resolvedOn}` : " — not marked resolved"}
                    {i.disclosedToUserEntities ? " · customers notified" : ""}
                  </div>
                  {i.description && <p style={{ fontSize: 13.3, margin: "6px 0 0" }}>{i.description}</p>}
                  {canDelete && (
                    <form action={removeEntry.bind(null, org, slug)} style={{ marginTop: 6 }}>
                      <input type="hidden" name="id" value={i.id} />
                      <input type="hidden" name="kind" value="incident" />
                      <button className="btn btn-sm btn-danger" type="submit">Remove</button>
                    </form>
                  )}
                </div>
              ))}
            </Card>
          )}

          {canAdd && (
            <Card>
              <form action={addIncident.bind(null, org, slug)} style={{ display: "grid", gap: 9 }}>
                <input className="input" name="title" placeholder="What happened, in a few words" required />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <label style={{ fontSize: 12.5, flex: "1 1 120px" }}>
                    <span className="muted">Occurred</span>
                    <input className="input" type="date" name="occurredOn" required />
                  </label>
                  <label style={{ fontSize: 12.5, flex: "1 1 120px" }}>
                    <span className="muted">Resolved</span>
                    <input className="input" type="date" name="resolvedOn" />
                  </label>
                  <label style={{ fontSize: 12.5, flex: "1 1 110px" }}>
                    <span className="muted">Severity</span>
                    <select className="select" name="severity" defaultValue="low">
                      <option value="low">Low</option><option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </label>
                </div>
                <textarea className="textarea" name="description" rows={2} placeholder="What happened and why" />
                <textarea className="textarea" name="impact" rows={2}
                          placeholder="Effect on your service commitments — the part DC 200 asks about" />
                <textarea className="textarea" name="correctiveActions" rows={2} placeholder="What you did about it" />
                <input className="input" name="criteria" placeholder="Criteria affected, e.g. CC7.4" />
                <label style={{ fontSize: 13 }}>
                  <input type="checkbox" name="disclosedToUserEntities" style={{ marginRight: 7 }} />
                  Customers were notified
                </label>
                <label style={{ fontSize: 13 }}>
                  <input type="checkbox" name="discloseInDescription" style={{ marginRight: 7 }} />
                  Disclose this in the description
                </label>
                <div><button className="btn btn-primary btn-sm" type="submit">Record it</button></div>
              </form>
            </Card>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: 15, margin: "0 0 10px" }}>Changes to the system</h2>
          {chgs.length === 0 ? (
            <Empty title="No changes recorded" />
          ) : (
            <Card pad={0} style={{ marginBottom: 12 }}>
              {chgs.map((c, n) => (
                <div key={c.id} style={{ padding: "12px 14px", borderTop: n ? "1px solid var(--border)" : "none" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 14 }}>{c.title}</strong>
                    {c.significant && <span className="pill pill-info">significant</span>}
                    {outside(c.occurredOn) && <span className="pill pill-high">outside the period</span>}
                  </div>
                  <div className="muted" style={{ fontSize: 12.8, marginTop: 3 }}>{c.occurredOn}</div>
                  {c.description && <p style={{ fontSize: 13.3, margin: "6px 0 0" }}>{c.description}</p>}
                  {canDelete && (
                    <form action={removeEntry.bind(null, org, slug)} style={{ marginTop: 6 }}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="kind" value="change" />
                      <button className="btn btn-sm btn-danger" type="submit">Remove</button>
                    </form>
                  )}
                </div>
              ))}
            </Card>
          )}

          {canAdd && (
            <Card>
              <form action={addChange.bind(null, org, slug)} style={{ display: "grid", gap: 9 }}>
                <input className="input" name="title" placeholder="Migrated the primary database to Aurora" required />
                <input className="input" type="date" name="occurredOn" required />
                <textarea className="textarea" name="description" rows={2} placeholder="What changed" />
                <textarea className="textarea" name="impact" rows={2}
                          placeholder="Effect on the system and its controls" />
                <input className="input" name="criteria" placeholder="Criteria affected, e.g. CC8.1" />
                <label style={{ fontSize: 13 }}>
                  <input type="checkbox" name="significant" style={{ marginRight: 7 }} />
                  Significant — belongs in the description
                </label>
                <div><button className="btn btn-primary btn-sm" type="submit">Record it</button></div>
              </form>
            </Card>
          )}
        </section>
      </div>

      {p.reportType === "type2" && (
        <p className="muted" style={{ fontSize: 13, marginTop: 20, maxWidth: 700 }}>
          Generate the two period sections from these logs on the{" "}
          <Link href={`${base}/s/incidents`}>incidents</Link> and{" "}
          <Link href={`${base}/s/changes`}>changes</Link> screens.
        </p>
      )}
    </>
  );
}
