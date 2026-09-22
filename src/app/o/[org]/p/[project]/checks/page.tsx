import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { checkRuns, findings } from "@/db/schema";
import { requireProject } from "@/lib/tenant";
import { aiConfigured } from "@/lib/ai";
import { ALL_RULES } from "@/lib/checks/run";
import { PageHeader } from "@/components/ui";
import { runAll, triage } from "./actions";
import { Findings } from "./findings";

export default async function Checks({
  params, searchParams,
}: {
  params: Promise<{ org: string; project: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { org, project: slug } = await params;
  const { status = "open" } = await searchParams;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const rows = await db.select().from(findings)
    .where(and(
      eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id),
      ...(status === "all" ? [] : [eq(findings.status, status)]),
    ))
    .orderBy(desc(findings.severity), desc(findings.createdAt));

  const [last] = await db.select().from(checkRuns)
    .where(and(eq(checkRuns.orgId, ctx.org.id), eq(checkRuns.projectId, ctx.project.id)))
    .orderBy(desc(checkRuns.startedAt)).limit(1);

  const counts = await db.select({ status: findings.status, severity: findings.severity })
    .from(findings)
    .where(and(eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id)));

  const order = { high: 0, medium: 1, low: 2, info: 3 } as Record<string, number>;
  const sorted = [...rows].sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9));

  return (
    <>
      <PageHeader
        title="Checks"
        lead={`${ALL_RULES.length} rules read the description against your control matrix, your registers, your policies and itself. Every finding shows both halves, so you can judge it in seconds.`}
      />

      <Findings
        base={base}
        status={status}
        aiAvailable={aiConfigured(ctx.org.aiEnabled ? ctx.org.aiKey : null)}
        run={runAll.bind(null, org, slug)}
        triage={triage.bind(null, org, slug)}
        lastRun={last ? {
          when: last.startedAt.toISOString().slice(0, 16).replace("T", " "),
          mode: last.mode,
          finished: !!last.finishedAt,
        } : null}
        tally={{
          open: counts.filter((c) => c.status === "open").length,
          accepted: counts.filter((c) => c.status === "accepted").length,
          dismissed: counts.filter((c) => c.status === "dismissed").length,
          fixed: counts.filter((c) => c.status === "fixed").length,
          high: counts.filter((c) => c.status === "open" && c.severity === "high").length,
        }}
        items={sorted.map((f) => ({
          id: f.id, severity: f.severity, kind: f.kind, title: f.title, detail: f.detail,
          left: f.left, right: f.right, status: f.status, note: f.note, source: f.source,
          ruleId: f.ruleId,
        }))}
      />
    </>
  );
}
