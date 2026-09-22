import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { controlImports, controls, users } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { Card, Empty, PageHeader } from "@/components/ui";
import { FIELDS } from "@/lib/parse/table";
import { clearControls, commitMatrix, inspectMatrix } from "./actions";
import { MatrixImport } from "./import";

export default async function ControlsPage({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);

  const rows = await db.select().from(controls)
    .where(and(eq(controls.orgId, ctx.org.id), eq(controls.projectId, ctx.project.id)))
    .orderBy(asc(controls.ref));

  const imports = await db.select({
    id: controlImports.id, filename: controlImports.filename, rowCount: controlImports.rowCount,
    createdAt: controlImports.createdAt, who: users.email,
  })
    .from(controlImports).leftJoin(users, eq(users.id, controlImports.createdBy))
    .where(and(eq(controlImports.orgId, ctx.org.id), eq(controlImports.projectId, ctx.project.id)))
    .orderBy(desc(controlImports.createdAt))
    .limit(5);

  const canEdit = atLeast(ctx.role, "editor");

  return (
    <>
      <PageHeader
        title="Control matrix"
        lead="Import the spreadsheet you already keep. The checks compare it against the description — control IDs the text cites, frequencies that disagree, criteria with nothing mapped to them."
      />

      {canEdit && (
        <MatrixImport
          inspect={inspectMatrix.bind(null, org, slug)}
          commit={commitMatrix.bind(null, org, slug)}
          fields={FIELDS.map((f) => ({ key: f.key, label: f.label, required: !!f.required }))}
          hasExisting={rows.length > 0}
        />
      )}

      {imports.length > 0 && (
        <p className="faint" style={{ fontSize: 12.8, margin: "14px 0" }}>
          Last import: {imports[0].filename} — {imports[0].rowCount} rows,
          {" "}{imports[0].createdAt.toISOString().slice(0, 10)}
          {imports[0].who ? ` by ${imports[0].who}` : ""}.
        </p>
      )}

      {rows.length === 0 ? (
        <Empty title="No controls imported yet">
          Until the matrix is here, six of the checks stay switched off — including the ones that catch a
          description claiming a control your matrix does not have.
        </Empty>
      ) : (
        <Card pad={0} style={{ marginTop: 14 }}>
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)",
                        display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <strong style={{ fontSize: 14 }}>{rows.length} controls</strong>
            {canEdit && (
              <form action={clearControls.bind(null, org, slug)}>
                <button className="btn btn-sm btn-danger" type="submit">Remove all</button>
              </form>
            )}
          </div>
          <div className="scroll-x">
            <table className="data">
              <thead>
                <tr>
                  <th style={{ width: 90 }}>ID</th>
                  <th>Description</th>
                  <th style={{ width: 130 }}>Owner</th>
                  <th style={{ width: 110 }}>Frequency</th>
                  <th style={{ width: 150 }}>Criteria</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}>{c.ref}</td>
                    <td>{c.description}</td>
                    <td className="muted">{c.owner ?? "—"}</td>
                    <td className="muted">
                      {c.frequency?.replace(/_/g, " ") ?? <span className="faint">not stated</span>}
                    </td>
                    <td>
                      {(c.criteria ?? []).length
                        ? <span style={{ fontSize: 12.5 }}>{(c.criteria ?? []).join(", ")}</span>
                        : <span className="pill pill-medium">none</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
