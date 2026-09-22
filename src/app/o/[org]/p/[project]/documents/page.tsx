import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, users } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { Card, Empty, PageHeader } from "@/components/ui";
import { deleteDocument, uploadDocument } from "./actions";
import { UploadForm } from "./upload";

const TYPE_LABEL: Record<string, string> = {
  policy: "Policy", prior_sdd: "Last year's description", assertion: "Management's assertion", other: "Other",
};

export default async function Documents({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);

  const rows = await db.select({
    id: documents.id, name: documents.name, docType: documents.docType, filename: documents.filename,
    bytes: documents.bytes, createdAt: documents.createdAt, effectiveDate: documents.effectiveDate,
    chars: documents.text, who: users.email,
  })
    .from(documents).leftJoin(users, eq(users.id, documents.uploadedBy))
    .where(and(eq(documents.orgId, ctx.org.id), eq(documents.projectId, ctx.project.id)))
    .orderBy(desc(documents.createdAt));

  const canEdit = atLeast(ctx.role, "editor");

  return (
    <>
      <PageHeader
        title="Documents to compare against"
        lead="Policies, last year's description, and the assertion. Each one switches on a set of checks that read it against what you have written."
      />

      {atLeast(ctx.role, "contributor") && (
        <UploadForm action={uploadDocument.bind(null, org, slug)} />
      )}

      {rows.length === 0 ? (
        <Empty title="Nothing uploaded yet">
          Start with the two policies you cite most — usually access control and incident response. The
          contradiction checks need something to compare against.
        </Empty>
      ) : (
        <Card pad={0} style={{ marginTop: 16 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Document</th>
                <th style={{ width: 180 }}>Kind</th>
                <th style={{ width: 130 }}>Text read</th>
                <th style={{ width: 150 }}>Uploaded</th>
                {canEdit && <th style={{ width: 80 }} />}
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong style={{ fontSize: 13.6 }}>{d.name}</strong>
                    <div className="faint" style={{ fontSize: 12.3 }}>
                      {d.filename}{d.bytes ? ` · ${Math.round(d.bytes / 1024)} KB` : ""}
                      {d.effectiveDate ? ` · effective ${d.effectiveDate}` : ""}
                    </div>
                  </td>
                  <td><span className="pill pill-plain">{TYPE_LABEL[d.docType] ?? d.docType}</span></td>
                  <td className="muted" style={{ fontSize: 12.8 }}>
                    {d.chars
                      ? `${Math.round(d.chars.length / 1000)}k characters`
                      : <span style={{ color: "var(--medium)" }}>nothing readable</span>}
                  </td>
                  <td className="muted" style={{ fontSize: 12.8 }}>
                    {d.createdAt.toISOString().slice(0, 10)}
                    <div className="faint" style={{ fontSize: 12 }}>{d.who}</div>
                  </td>
                  {canEdit && (
                    <td>
                      <form action={deleteDocument.bind(null, org, slug)}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="btn btn-sm btn-danger" type="submit">Remove</button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <p className="muted" style={{ fontSize: 13, marginTop: 18, maxWidth: 700 }}>
        Scanned PDFs cannot be compared — there is no text in an image. If a policy came back from a printer,
        run it through OCR before uploading it.
      </p>
    </>
  );
}
