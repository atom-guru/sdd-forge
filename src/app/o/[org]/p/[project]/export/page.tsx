import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { documentVersions, findings } from "@/db/schema";
import { requireProject } from "@/lib/tenant";
import { loadContext } from "@/lib/checks/run";
import { plain, words } from "@/lib/checks/text";
import { Card, Notice, PageHeader } from "@/components/ui";

export default async function ExportPage({
  params, searchParams,
}: {
  params: Promise<{ org: string; project: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { org, project: slug } = await params;
  const { version } = await searchParams;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const [versions, open, data] = await Promise.all([
    db.select().from(documentVersions)
      .where(and(eq(documentVersions.orgId, ctx.org.id), eq(documentVersions.projectId, ctx.project.id)))
      .orderBy(desc(documentVersions.versionNo)),
    db.select({ severity: findings.severity }).from(findings)
      .where(and(
        eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id), eq(findings.status, "open"),
      )),
    loadContext(ctx.org.id, ctx.project.id),
  ]);

  const live = data.sections.filter((s) => s.focus !== "excluded");
  const empty = live.filter((s) => words(plain(s.contentMd)) < 15);
  const high = open.filter((f) => f.severity === "high").length;
  const chosen = version ? versions.find((v) => v.id === version) : null;
  const q = chosen ? `?version=${chosen.id}` : "";

  return (
    <>
      <PageHeader
        title="Export"
        lead="Word for your auditor and your customers, Markdown for anything else. Both come from the same snapshot, so they cannot disagree."
      />

      {high > 0 && (
        <Notice tone="warn">
          {high} finding{high === 1 ? " is" : "s are"} still open at high.{" "}
          <Link href={`${base}/checks`}>Look at them</Link> before this leaves the building.
        </Notice>
      )}
      {empty.length > 0 && (
        <Notice tone="warn">
          {empty.length} section{empty.length === 1 ? " is" : "s are"} still empty and will export as
          &ldquo;not yet written&rdquo;: {empty.map((s) => s.title).join(", ")}.
        </Notice>
      )}

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>
          {chosen ? `Version ${chosen.versionNo}` : "The working draft"}
        </h2>
        <p className="muted" style={{ fontSize: 13.3, margin: "0 0 14px" }}>
          {chosen
            ? `Frozen ${chosen.createdAt.toISOString().slice(0, 10)}. Hash ${chosen.hash.slice(0, 16)}…`
            : "Whatever is in the editor right now. For anything you are sending out, take a version first so the copy you sent can be proved later."}
        </p>
        <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
          <a className="btn btn-primary" href={`${base}/export/download${q}${q ? "&" : "?"}format=docx`}>
            Download Word
          </a>
          <a className="btn" href={`${base}/export/download${q}${q ? "&" : "?"}format=md`}>
            Download Markdown
          </a>
          {!chosen && <Link className="btn" href={`${base}/versions`}>Take a version first</Link>}
        </div>
      </Card>

      {versions.length > 0 && (
        <Card pad={0}>
          <div style={{ padding: "11px 16px", borderBottom: "1px solid var(--border)", fontSize: 13.5 }}>
            <strong>Earlier versions</strong>
          </div>
          <table className="data">
            <tbody>
              {versions.map((v) => (
                <tr key={v.id}>
                  <td><strong>Version {v.versionNo}</strong>{v.label ? ` — ${v.label}` : ""}</td>
                  <td className="muted" style={{ fontSize: 12.8 }}>{v.createdAt.toISOString().slice(0, 10)}</td>
                  <td><span className={`pill ${v.status === "final" ? "pill-good" : "pill-plain"}`}>{v.status}</span></td>
                  <td style={{ width: 210 }}>
                    <a className="btn btn-sm" href={`${base}/export/download?version=${v.id}&format=docx`}>Word</a>{" "}
                    <a className="btn btn-sm" href={`${base}/export/download?version=${v.id}&format=md`}>Markdown</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
