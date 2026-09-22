import { and, desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { documentVersions } from "@/db/schema";
import { buildSnapshot, snapshotToMarkdown, type Snapshot } from "@/lib/assemble";
import { loadContext } from "@/lib/checks/run";
import { snapshotToDocx } from "@/lib/export/docx";
import { logAction, requireProject } from "@/lib/tenant";

export async function GET(
  req: NextRequest, { params }: { params: Promise<{ org: string; project: string }> },
) {
  const { org, project } = await params;
  const ctx = await requireProject(org, project);
  const versionId = req.nextUrl.searchParams.get("version");
  const format = req.nextUrl.searchParams.get("format") ?? "docx";

  let snapshot: Snapshot;
  let label: string | undefined;

  if (versionId) {
    const [v] = await db.select().from(documentVersions)
      .where(and(
        eq(documentVersions.orgId, ctx.org.id), eq(documentVersions.projectId, ctx.project.id),
        eq(documentVersions.id, versionId),
      )).limit(1);
    if (!v) return new NextResponse("No such version.", { status: 404 });
    snapshot = v.snapshot as Snapshot;
    label = String(v.versionNo);
  } else {
    snapshot = buildSnapshot(await loadContext(ctx.org.id, ctx.project.id));
  }

  const stem = (ctx.project.legalEntityName ?? ctx.project.name)
    .replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const suffix = label ? `-v${label}` : "-draft";

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "document_exported", meta: { format, version: label ?? "working draft" },
  });

  if (format === "md") {
    return new NextResponse(snapshotToMarkdown(snapshot), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${stem}-system-description${suffix}.md"`,
      },
    });
  }

  const buf = await snapshotToDocx(snapshot, { versionLabel: label });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="${stem}-system-description${suffix}.docx"`,
    },
  });
}
