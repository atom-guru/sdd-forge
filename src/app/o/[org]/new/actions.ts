"use server";

import { eq, and, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { criteriaScope, cuecs, projects, sections, vendors } from "@/db/schema";
import { criteriaFor } from "@/lib/criteria";
import { newId, slugify } from "@/lib/ids";
import { buildOutline, FOCUS_WORDS, PROFILE_BY_ID, type ProfileId } from "@/lib/profiles";
import { assertRole, logAction, requireOrg } from "@/lib/tenant";
import { quotaMessage } from "@/lib/operator";

export type State = { error?: string };

export async function createProject(orgSlug: string, _prev: State, form: FormData): Promise<State> {
  const ctx = await requireOrg(orgSlug);
  try {
    assertRole(ctx.role, "editor", "start a new description");
  } catch (e) {
    return { error: (e as Error).message };
  }

  const quota = ctx.org.projectQuota;
  if (quota !== null) {
    const held = await db.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.orgId, ctx.org.id), isNull(projects.archivedAt)));
    if (held.length >= quota) return { error: quotaMessage(quota, held.length) };
  }

  const name = String(form.get("name") ?? "").trim();
  const profile = String(form.get("profile") ?? "") as ProfileId;
  const reportType = String(form.get("reportType") ?? "type2") as "type1" | "type2";
  const legalEntityName = String(form.get("legalEntityName") ?? "").trim() || ctx.org.legalName;
  const auditFirmName = String(form.get("auditFirmName") ?? "").trim() || null;
  const subserviceMethod = String(form.get("subserviceMethod") ?? "carve_out");
  const periodStart = String(form.get("periodStart") ?? "") || null;
  const periodEnd = String(form.get("periodEnd") ?? "") || null;
  const asOfDate = String(form.get("asOfDate") ?? "") || null;
  const categories = form.getAll("categories").map(String);
  const seedRegisters = form.get("seedRegisters") === "on";

  if (name.length < 2) return { error: "Give this description a name — usually the report period." };
  if (!PROFILE_BY_ID.has(profile)) return { error: "Choose the kind of company this is." };
  if (reportType === "type2" && (!periodStart || !periodEnd)) {
    return { error: "A Type 2 report needs a start and an end date." };
  }
  if (reportType === "type2" && periodStart! >= periodEnd!) {
    return { error: "The period must end after it starts." };
  }
  if (reportType === "type1" && !asOfDate) return { error: "A Type 1 report needs the date it is made as at." };

  const cats = Array.from(new Set(["security", ...categories]));

  let slug = slugify(name);
  const [clash] = await db.select({ id: projects.id }).from(projects)
    .where(and(eq(projects.orgId, ctx.org.id), eq(projects.slug, slug))).limit(1);
  if (clash) slug = `${slug}-${newId("x").slice(2, 5)}`;

  const projectId = newId("prj");
  await db.insert(projects).values({
    id: projectId, orgId: ctx.org.id, name, slug, legalEntityName, profile,
    reportType, periodStart, periodEnd, asOfDate, tscCategories: cats,
    subserviceMethod, auditFirmName, createdBy: ctx.user.id,
  });

  const outline = buildOutline({ profile, reportType, categories: cats });
  await db.insert(sections).values(outline.map((s) => ({
    id: newId("sec"), orgId: ctx.org.id, projectId,
    key: s.key, title: s.title, position: s.position, dcRefs: s.dcRefs,
    focus: s.focus, guidance: s.guidance, prompts: s.prompts,
    wordTarget: FOCUS_WORDS[s.focus],
  })));

  await db.insert(criteriaScope).values(criteriaFor(cats).map((c) => ({
    id: newId("cs"), orgId: ctx.org.id, projectId, criterionId: c.id, applicable: true,
  })));

  if (seedRegisters) {
    const p = PROFILE_BY_ID.get(profile)!;
    if (p.likelyVendors.length) {
      await db.insert(vendors).values(p.likelyVendors.map((v) => ({
        id: newId("ven"), orgId: ctx.org.id, projectId, name: v,
        method: subserviceMethod, criteriaRelied: [], csocs: [],
        notes: "Suggested from your company type. Confirm, correct or delete it.",
      })));
    }
    if (p.likelyCuecs.length) {
      await db.insert(cuecs).values(p.likelyCuecs.map((t, i) => ({
        id: newId("cue"), orgId: ctx.org.id, projectId,
        ref: `CUEC-${String(i + 1).padStart(2, "0")}`, text: t,
        criteria: [], relatedControlRefs: [], source: "manual",
      })));
    }
  }

  await logAction({
    orgId: ctx.org.id, projectId, actorId: ctx.user.id, action: "project_created",
    target: name, meta: { profile, reportType, categories: cats, seeded: seedRegisters },
  });

  redirect(`/o/${orgSlug}/p/${slug}/outline?new=1`);
}
