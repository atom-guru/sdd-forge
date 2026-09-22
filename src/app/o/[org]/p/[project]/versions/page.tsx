import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { documentVersions, signoffs, users } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { diffText, diffStats } from "@/lib/diff";
import { snapshotToMarkdown, type Snapshot } from "@/lib/assemble";
import { Card, Empty, PageHeader } from "@/components/ui";
import { sign, takeVersion } from "./actions";
import { STAGE_LABEL, STATEMENTS } from "@/lib/signoff";
import { SignOff } from "./sign-form";
import { TakeVersion } from "./take";

export default async function Versions({
  params, searchParams,
}: {
  params: Promise<{ org: string; project: string }>;
  searchParams: Promise<{ compare?: string; against?: string }>;
}) {
  const { org, project: slug } = await params;
  const { compare, against } = await searchParams;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const list = await db.select().from(documentVersions)
    .where(and(eq(documentVersions.orgId, ctx.org.id), eq(documentVersions.projectId, ctx.project.id)))
    .orderBy(desc(documentVersions.versionNo));

  const sigs = await db.select({
    id: signoffs.id, versionId: signoffs.documentVersionId, stage: signoffs.stage,
    decision: signoffs.decision, name: signoffs.signerName, title: signoffs.signerTitle,
    note: signoffs.note, at: signoffs.signedAt, hash: signoffs.hashSigned, email: users.email,
  })
    .from(signoffs).leftJoin(users, eq(users.id, signoffs.userId))
    .where(and(eq(signoffs.orgId, ctx.org.id), eq(signoffs.projectId, ctx.project.id)))
    .orderBy(asc(signoffs.signedAt));

  const byVersion = new Map<string, typeof sigs>();
  for (const s of sigs) byVersion.set(s.versionId, [...(byVersion.get(s.versionId) ?? []), s]);

  let redline: { a: number; b: number; blocks: ReturnType<typeof diffText>; stats: { added: number; removed: number } } | null = null;
  if (compare && against) {
    const a = list.find((v) => v.id === against);
    const b = list.find((v) => v.id === compare);
    if (a && b) {
      const blocks = diffText(
        snapshotToMarkdown(a.snapshot as Snapshot),
        snapshotToMarkdown(b.snapshot as Snapshot),
      );
      redline = { a: a.versionNo, b: b.versionNo, blocks, stats: diffStats(blocks) };
    }
  }

  const canTake = atLeast(ctx.role, "editor");

  return (
    <>
      <PageHeader
        title="Versions and sign-off"
        lead="A version is a frozen copy with a hash. A sign-off records who agreed to what, against that hash — so nobody can be shown to have approved text they never saw."
        actions={<Link className="btn" href={`${base}/export`}>Export</Link>}
      />

      {canTake && <TakeVersion action={takeVersion.bind(null, org, slug)} next={(list[0]?.versionNo ?? 0) + 1} />}

      {redline && (
        <Card style={{ marginTop: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10,
                        flexWrap: "wrap", marginBottom: 12 }}>
            <strong style={{ fontSize: 14.5 }}>Version {redline.a} → {redline.b}</strong>
            <span className="muted" style={{ fontSize: 13 }}>
              {redline.stats.added} words added, {redline.stats.removed} removed
            </span>
            <Link href={`${base}/versions`} className="btn btn-sm">Close</Link>
          </div>
          <div style={{ fontSize: 13.6, lineHeight: 1.7, maxHeight: 520, overflow: "auto" }}>
            {redline.blocks.map((b, i) => (
              <p key={i} style={{ margin: "0 0 .7rem" }}>
                {b.tokens.map((t, j) =>
                  t.kind === "add" ? <ins key={j} className="rl">{t.text}</ins>
                  : t.kind === "del" ? <del key={j} className="rl">{t.text}</del>
                  : <span key={j}>{t.text}</span>,
                )}
              </p>
            ))}
          </div>
        </Card>
      )}

      {list.length === 0 ? (
        <Empty title="No versions yet">
          Take one when a draft is ready to circulate. Everything before that is just the working document.
        </Empty>
      ) : (
        <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
          {list.map((v, i) => {
            const mine = byVersion.get(v.id) ?? [];
            const snap = v.snapshot as Snapshot & { openHigh?: number; openFindings?: number };
            const previous = list[i + 1];
            return (
              <Card key={v.id}>
                <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 15 }}>Version {v.versionNo}</strong>
                  {v.label && <span className="muted" style={{ fontSize: 13.5 }}>{v.label}</span>}
                  <span className={`pill ${v.status === "final" ? "pill-good" : "pill-plain"}`}>{v.status}</span>
                  <span className="faint" style={{ fontSize: 12.3, fontFamily: "ui-monospace, monospace" }}>
                    {v.hash.slice(0, 16)}
                  </span>
                  <span className="muted" style={{ fontSize: 12.8, marginLeft: "auto" }}>
                    {v.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </span>
                </div>

                <div className="muted" style={{ fontSize: 12.8, marginTop: 4 }}>
                  {snap.sections?.length ?? 0} sections
                  {snap.openHigh !== undefined && ` · ${snap.openHigh} high findings open when it was taken`}
                </div>

                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <Link className="btn btn-sm" href={`${base}/export?version=${v.id}`}>Download Word</Link>
                  {previous && (
                    <Link className="btn btn-sm" href={`${base}/versions?compare=${v.id}&against=${previous.id}`}>
                      Redline against {previous.versionNo}
                    </Link>
                  )}
                </div>

                {mine.length > 0 && (
                  <div style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 12,
                                display: "grid", gap: 9 }}>
                    {mine.map((s) => (
                      <div key={s.id} style={{ fontSize: 13.2 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                          <span className={`pill ${s.decision === "approved" ? "pill-good" : "pill-high"}`}>
                            {s.decision === "approved" ? "signed" : "rejected"}
                          </span>
                          <strong>{STAGE_LABEL[s.stage] ?? s.stage}</strong>
                          <span>{s.name}{s.title ? `, ${s.title}` : ""}</span>
                          <span className="faint" style={{ fontSize: 12.3, marginLeft: "auto" }}>
                            {s.at.toISOString().slice(0, 16).replace("T", " ")}
                          </span>
                        </div>
                        {s.note && <p className="muted" style={{ margin: "3px 0 0", fontSize: 12.8 }}>{s.note}</p>}
                        {s.hash !== v.hash && (
                          <p style={{ color: "var(--high)", fontSize: 12.8, margin: "3px 0 0" }}>
                            Signed against a different hash. Treat this sign-off as void.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {v.status !== "final" && atLeast(ctx.role, "reviewer") && (
                  <SignOff
                    action={sign.bind(null, org, slug)}
                    versionId={v.id}
                    hash={v.hash}
                    statements={STATEMENTS}
                    canApproveAsManagement={atLeast(ctx.role, "admin")}
                    defaults={{ name: ctx.user.name ?? "", title: ctx.user.title ?? "" }}
                  />
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
