import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { findings } from "@/db/schema";
import { requireProject } from "@/lib/tenant";
import { ProjectTabs } from "./tabs";
import { publicFootprintEnabled } from "@/lib/features";

export default async function ProjectLayout(
  { children, params }: { children: React.ReactNode; params: Promise<{ org: string; project: string }> },
) {
  const { org, project: projectSlug } = await params;
  const ctx = await requireProject(org, projectSlug);
  const p = ctx.project;

  const open = await db.select({ id: findings.id })
    .from(findings)
    .where(and(eq(findings.orgId, ctx.org.id), eq(findings.projectId, p.id), eq(findings.status, "open")));

  const base = `/o/${org}/p/${projectSlug}`;

  return (
    <>
      <div style={{ marginBottom: 6 }}>
        <Link href={`/o/${org}`} className="muted" style={{ fontSize: 13 }}>← All descriptions</Link>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <h1 style={{ fontSize: 20, margin: 0, letterSpacing: "-.015em" }}>{p.name}</h1>
        <span className="muted" style={{ fontSize: 13.5 }}>
          {p.reportType === "type2" ? `Type 2 · ${p.periodStart} to ${p.periodEnd}` : `Type 1 · as at ${p.asOfDate}`}
          {" · "}{p.tscCategories.join(", ")}
        </span>
      </div>

      <ProjectTabs base={base} openFindings={open.length} showPublic={publicFootprintEnabled()} />

      <div style={{ marginTop: 22 }}>{children}</div>
    </>
  );
}
