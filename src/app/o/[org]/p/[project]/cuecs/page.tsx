import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { cuecs, documents } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { Card, Empty, Notice, PageHeader } from "@/components/ui";
import { deleteCuec, importFromPrior, saveCuec } from "./actions";

export default async function Cuecs({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const rows = await db.select().from(cuecs)
    .where(and(eq(cuecs.orgId, ctx.org.id), eq(cuecs.projectId, ctx.project.id)))
    .orderBy(asc(cuecs.ref));

  const [prior] = await db.select({ id: documents.id }).from(documents)
    .where(and(
      eq(documents.orgId, ctx.org.id), eq(documents.projectId, ctx.project.id),
      eq(documents.docType, "prior_sdd"),
    )).limit(1);

  const canEdit = atLeast(ctx.role, "editor");
  const save = saveCuec.bind(null, org, slug);
  const remove = deleteCuec.bind(null, org, slug);

  return (
    <>
      <PageHeader
        title="Complementary user entity controls"
        lead="What your customers must do for your controls to work. Your auditor reproduces these in the report and your customers lift them into their own, so write them as instructions."
        actions={canEdit && prior
          ? <form action={importFromPrior.bind(null, org, slug)}>
              <button className="btn" type="submit">Pull last year&rsquo;s list across</button>
            </form>
          : undefined}
      />

      {rows.some((c) => /is not responsible|shall not be liable|no liability/i.test(c.text)) && (
        <Notice tone="warn">
          At least one entry reads as a liability disclaimer rather than a control. An auditor will ask you to
          rewrite it as something the customer does.
        </Notice>
      )}

      {rows.length === 0 ? (
        <Empty title="Nothing recorded yet">
          Start with the obvious ones: who provisions users, who configures single sign-on, who reviews access,
          who is responsible for the accuracy of data submitted to you.
        </Empty>
      ) : (
        <Card pad={0} style={{ marginBottom: 20 }}>
          <div className="scroll-x">
            <table className="data">
              <thead>
                <tr>
                  <th style={{ width: 90 }}>Ref</th>
                  <th>What the user entity must do</th>
                  <th style={{ width: 120 }}>Criteria</th>
                  <th style={{ width: 90 }}>Source</th>
                  {canEdit && <th style={{ width: 70 }} />}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}>{c.ref}</td>
                    <td>
                      {canEdit ? (
                        <form action={save} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="ref" value={c.ref} />
                          <textarea className="textarea" name="text" defaultValue={c.text} rows={2}
                                    style={{ flex: "1 1 320px", fontSize: 13 }} />
                          <input className="input" name="criteria" defaultValue={(c.criteria ?? []).join(", ")}
                                 placeholder="CC6.2" style={{ width: 110, fontSize: 12.5 }} />
                          <button className="btn btn-sm" type="submit">Save</button>
                        </form>
                      ) : c.text}
                    </td>
                    <td style={{ fontSize: 12.5 }}>
                      {(c.criteria ?? []).length
                        ? (c.criteria ?? []).join(", ")
                        : <span className="pill pill-low">none</span>}
                    </td>
                    <td className="faint" style={{ fontSize: 12.5 }}>
                      {c.source === "rolled_forward" ? "last year" : c.source}
                    </td>
                    {canEdit && (
                      <td>
                        <form action={remove}>
                          <input type="hidden" name="id" value={c.id} />
                          <button className="btn btn-sm btn-danger" type="submit">Remove</button>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {canEdit && (
        <Card>
          <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>Add one</h2>
          <form action={save} style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input className="input" name="ref" placeholder="CUEC-01" style={{ width: 120 }} />
              <input className="input" name="criteria" placeholder="Criteria, e.g. CC6.2" style={{ width: 180 }} />
              <input className="input" name="relatedControlRefs" placeholder="Your controls, e.g. AC-03"
                     style={{ flex: "1 1 180px" }} />
            </div>
            <textarea className="textarea" name="text" rows={2} required
                      placeholder="User entities are responsible for…" />
            <div><button className="btn btn-primary btn-sm" type="submit">Add</button></div>
          </form>
        </Card>
      )}

      <p className="muted" style={{ fontSize: 13, marginTop: 18, maxWidth: 700 }}>
        When this list is right, generate the section from it on the{" "}
        <Link href={`${base}/s/cuec`}>user entity controls</Link> screen.
      </p>
    </>
  );
}
