"use server";

import { and, eq, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { criteriaScope, projects, sections } from "@/db/schema";
import { criteriaFor } from "@/lib/criteria";
import { newId } from "@/lib/ids";
import { buildOutline, FOCUS_WORDS, type ProfileId } from "@/lib/profiles";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export type ScopeState = { error?: string; ok?: string };

export async function saveScope(
  orgSlug: string, projectSlug: string, _prev: ScopeState, form: FormData,
): Promise<ScopeState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "change the scope");
  } catch (e) { return { error: (e as Error).message }; }

  const reportType = String(form.get("reportType") ?? ctx.project.reportType) as "type1" | "type2";
  const categories = Array.from(new Set(["security", ...form.getAll("categories").map(String)]));
  const periodStart = String(form.get("periodStart") ?? "") || null;
  const periodEnd = String(form.get("periodEnd") ?? "") || null;
  const asOfDate = String(form.get("asOfDate") ?? "") || null;

  if (reportType === "type2" && (!periodStart || !periodEnd)) {
    return { error: "A Type 2 report needs both dates." };
  }
  if (reportType === "type2" && periodStart! >= periodEnd!) {
    return { error: "The period must end after it starts." };
  }

  await db.update(projects).set({
    name: String(form.get("name") ?? ctx.project.name).trim() || ctx.project.name,
    legalEntityName: String(form.get("legalEntityName") ?? "").trim() || null,
    auditFirmName: String(form.get("auditFirmName") ?? "").trim() || null,
    serviceAuditorContact: String(form.get("serviceAuditorContact") ?? "").trim() || null,
    subserviceMethod: String(form.get("subserviceMethod") ?? "carve_out"),
    reportType, periodStart, periodEnd, asOfDate, tscCategories: categories,
  }).where(eq(projects.id, ctx.project.id));

  // Bring the outline and the criteria list back in line with the new scope.
  // Existing sections keep their text — only additions and removals happen.
  const wanted = buildOutline({
    profile: ctx.project.profile as ProfileId, reportType, categories,
  });
  const existing = await db.select({ key: sections.key }).from(sections)
    .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id)));
  const have = new Set(existing.map((s) => s.key));

  const toAdd = wanted.filter((w) => !have.has(w.key));
  if (toAdd.length) {
    await db.insert(sections).values(toAdd.map((s) => ({
      id: newId("sec"), orgId: ctx.org.id, projectId: ctx.project.id,
      key: s.key, title: s.title, position: s.position, dcRefs: s.dcRefs, focus: s.focus,
      guidance: s.guidance, prompts: s.prompts, wordTarget: FOCUS_WORDS[s.focus],
    })));
  }
  // Sections that no longer belong are hidden rather than deleted — somebody
  // may have written a great deal in one before the scope changed.
  const keep = wanted.map((w) => w.key);
  await db.update(sections).set({ focus: "excluded" })
    .where(and(
      eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id),
      notInArray(sections.key, keep),
    ));

  const applicable = criteriaFor(categories).map((c) => c.id);
  const inScope = await db.select({ criterionId: criteriaScope.criterionId }).from(criteriaScope)
    .where(and(eq(criteriaScope.orgId, ctx.org.id), eq(criteriaScope.projectId, ctx.project.id)));
  const known = new Set(inScope.map((c) => c.criterionId));
  const missing = applicable.filter((id) => !known.has(id));
  if (missing.length) {
    await db.insert(criteriaScope).values(missing.map((id) => ({
      id: newId("cs"), orgId: ctx.org.id, projectId: ctx.project.id, criterionId: id, applicable: true,
    })));
  }

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "scope_changed", meta: { reportType, categories },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}`, "layout");
  return {
    ok: toAdd.length
      ? `Saved. ${toAdd.length} section${toAdd.length === 1 ? " was" : "s were"} added to the outline.`
      : "Saved.",
  };
}
