/**
 * Running the checks and keeping your triage.
 *
 * A finding is identified by a fingerprint rather than a row id, so re-running
 * after an edit does not resurrect the twelve findings you already dismissed.
 * Anything a rule stops reporting is closed as fixed rather than deleted, so
 * the history of what was wrong survives.
 */
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  checkRuns, controls, criteriaScope, cuecs, documents, findings, incidents, projects,
  publicClaims, publicSources, sections, systemChanges, vendors,
} from "@/db/schema";
import { criteriaFor } from "@/lib/criteria";
import { publicFootprintEnabled } from "@/lib/features";
import { newId } from "@/lib/ids";
import { structureRules } from "./rules/structure";
import { languageRules } from "./rules/language";
import { documentRules } from "./rules/documents";
import { publicRules } from "./rules/public";
import type { CheckContext, FindingDraft, Rule } from "./types";

export const ALL_RULES: Rule[] = [
  ...structureRules, ...languageRules, ...documentRules, ...publicRules,
];

export async function loadContext(orgId: string, projectId: string): Promise<CheckContext> {
  const [project] = await db.select().from(projects)
    .where(and(eq(projects.orgId, orgId), eq(projects.id, projectId))).limit(1);
  if (!project) throw new Error("Project not found.");

  const [secs, ctrls, scope, vends, cu, inc, chg, docs, pubSrc, pubClaims] = await Promise.all([
    db.select().from(sections).where(and(eq(sections.orgId, orgId), eq(sections.projectId, projectId))),
    db.select().from(controls).where(and(eq(controls.orgId, orgId), eq(controls.projectId, projectId))),
    db.select().from(criteriaScope).where(and(eq(criteriaScope.orgId, orgId), eq(criteriaScope.projectId, projectId))),
    db.select().from(vendors).where(and(eq(vendors.orgId, orgId), eq(vendors.projectId, projectId))),
    db.select().from(cuecs).where(and(eq(cuecs.orgId, orgId), eq(cuecs.projectId, projectId))),
    db.select().from(incidents).where(and(eq(incidents.orgId, orgId), eq(incidents.projectId, projectId))),
    db.select().from(systemChanges).where(and(eq(systemChanges.orgId, orgId), eq(systemChanges.projectId, projectId))),
    db.select().from(documents).where(and(eq(documents.orgId, orgId), eq(documents.projectId, projectId))),
    db.select().from(publicSources)
      .where(and(eq(publicSources.orgId, orgId), eq(publicSources.projectId, projectId))),
    db.select().from(publicClaims)
      .where(and(eq(publicClaims.orgId, orgId), eq(publicClaims.projectId, projectId))),
  ]);

  const applicable = criteriaFor(project.tscCategories).map((c) => c.id);
  return {
    project, sections: secs, controls: ctrls, scope, vendors: vends, cuecs: cu,
    incidents: inc, changes: chg, documents: docs,
    publicSources: pubSrc, publicClaims: pubClaims,
    applicableCriteria: applicable,
  };
}

function available(ctx: CheckContext) {
  return {
    controls: ctx.controls.length > 0,
    policies: ctx.documents.some((d) => d.docType === "policy" && d.text),
    assertion: ctx.documents.some((d) => d.docType === "assertion" && d.text)
      || !!ctx.sections.find((s) => s.key === "assertion" && s.contentMd.trim().length > 80),
    prior: ctx.documents.some((d) => d.docType === "prior_sdd" && d.text),
    public: publicFootprintEnabled()
      && ctx.publicSources.some((s) => s.includeInChecks && s.status === "ok"),
  };
}

export type RunResult = {
  runId: string;
  ran: string[];
  skipped: { rule: string; because: string }[];
  counts: Record<string, number>;
  drafts: FindingDraft[];
};

export async function runChecks(opts: {
  orgId: string; projectId: string; userId: string; withAi?: boolean;
}): Promise<RunResult> {
  const { orgId, projectId, userId } = opts;
  const runId = newId("run");
  await db.insert(checkRuns).values({
    id: runId, orgId, projectId, mode: opts.withAi ? "rules_ai" : "rules", createdBy: userId,
  });

  const ctx = await loadContext(orgId, projectId);
  const have = available(ctx);
  const ran: string[] = [];
  const skipped: { rule: string; because: string }[] = [];
  const drafts: FindingDraft[] = [];

  for (const rule of ALL_RULES) {
    const missing = (rule.needs ?? []).filter((n) => !have[n]);
    if (missing.length) {
      skipped.push({ rule: rule.label, because: missingLabel(missing) });
      continue;
    }
    ran.push(rule.id);
    try {
      drafts.push(...rule.run(ctx));
    } catch (err) {
      skipped.push({ rule: rule.label, because: `failed to run: ${(err as Error).message}` });
    }
  }

  if (opts.withAi) {
    try {
      const { aiFindings } = await import("@/lib/ai");
      const extra = await aiFindings(ctx);
      drafts.push(...extra);
      ran.push("ai.review");
    } catch (err) {
      skipped.push({ rule: "AI review", because: (err as Error).message });
    }
  }

  await persist({ orgId, projectId, runId, drafts, ranRuleIds: ran });

  const counts = drafts.reduce<Record<string, number>>((acc, d) => {
    acc[d.severity] = (acc[d.severity] ?? 0) + 1;
    return acc;
  }, {});

  await db.update(checkRuns)
    .set({ finishedAt: new Date(), summary: { ...counts, total: drafts.length } })
    .where(eq(checkRuns.id, runId));

  return { runId, ran, skipped, counts, drafts };
}

function missingLabel(missing: string[]) {
  const names: Record<string, string> = {
    controls: "no control matrix imported yet",
    policies: "no policy uploaded yet",
    assertion: "no assertion written or uploaded yet",
    prior: "last year's description has not been uploaded",
    public: publicFootprintEnabled()
      ? "your public pages have not been scanned yet"
      : "reading public pages is switched off on this installation",
  };
  return missing.map((m) => names[m] ?? m).join("; ");
}

async function persist(input: {
  orgId: string; projectId: string; runId: string; drafts: FindingDraft[]; ranRuleIds: string[];
}) {
  const { orgId, projectId, runId, drafts, ranRuleIds } = input;

  if (drafts.length) {
    const rows = drafts.map((d) => ({
      id: newId("fnd"),
      orgId, projectId, runId,
      ruleId: d.ruleId, kind: d.kind, severity: d.severity,
      title: d.title, detail: d.detail ?? null,
      left: d.left ?? null, right: d.right ?? null,
      fingerprint: d.fingerprint,
      source: d.ruleId.startsWith("ai.") ? "ai" : "rule",
    }));
    // Chunked, because a first run on a large description can produce hundreds.
    for (let i = 0; i < rows.length; i += 200) {
      await db.insert(findings).values(rows.slice(i, i + 200))
        .onConflictDoUpdate({
          target: [findings.projectId, findings.fingerprint],
          set: {
            runId, severity: sql`excluded.severity`, title: sql`excluded.title`,
            detail: sql`excluded.detail`, left: sql`excluded.left`, right: sql`excluded.right`,
            // status, note and resolvedBy are deliberately left alone: triage survives a re-run.
            status: sql`case when ${findings.status} = 'fixed' then 'open' else ${findings.status} end`,
          },
        });
    }
  }

  // Anything a rule that ran no longer reports is closed as fixed.
  const seen = drafts.map((d) => d.fingerprint);
  if (ranRuleIds.length) {
    const conds = [
      eq(findings.projectId, projectId),
      eq(findings.orgId, orgId),
      eq(findings.status, "open"),
      inArray(findings.ruleId, ranRuleIds),
    ];
    await db.update(findings)
      .set({ status: "fixed", resolvedAt: new Date() })
      .where(seen.length
        ? and(...conds, notInArray(findings.fingerprint, seen))
        : and(...conds));
  }
}
