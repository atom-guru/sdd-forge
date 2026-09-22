"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { cuecs, documents } from "@/db/schema";
import { extractCriteria } from "@/lib/criteria";
import { newId } from "@/lib/ids";
import { extractCuecs } from "@/lib/parse/doc";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export async function saveCuec(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the user entity control register");

  const id = String(form.get("id") ?? "");
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 10) throw new Error("Write the control as an instruction to the customer.");
  const values = {
    ref: String(form.get("ref") ?? "").trim() || `CUEC-${Date.now().toString().slice(-4)}`,
    text,
    criteria: extractCriteria(String(form.get("criteria") ?? "")),
    relatedControlRefs: String(form.get("relatedControlRefs") ?? "")
      .split(/[,\s]+/).map((s) => s.trim()).filter(Boolean),
  };

  if (id) {
    await db.update(cuecs).set(values)
      .where(and(eq(cuecs.orgId, ctx.org.id), eq(cuecs.projectId, ctx.project.id), eq(cuecs.id, id)));
  } else {
    await db.insert(cuecs).values({
      id: newId("cue"), orgId: ctx.org.id, projectId: ctx.project.id, source: "manual", ...values,
    });
  }
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/cuecs`);
}

export async function deleteCuec(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the user entity control register");
  await db.delete(cuecs).where(and(
    eq(cuecs.orgId, ctx.org.id), eq(cuecs.projectId, ctx.project.id), eq(cuecs.id, String(form.get("id"))),
  ));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/cuecs`);
}

/** Lift last year's list out of an uploaded prior description. */
export async function importFromPrior(orgSlug: string, projectSlug: string) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the user entity control register");

  const [prior] = await db.select().from(documents)
    .where(and(
      eq(documents.orgId, ctx.org.id), eq(documents.projectId, ctx.project.id),
      eq(documents.docType, "prior_sdd"),
    )).limit(1);
  if (!prior?.text) throw new Error("Upload last year's description on the Documents screen first.");

  const found = extractCuecs(prior.text);
  const existing = await db.select({ text: cuecs.text }).from(cuecs)
    .where(and(eq(cuecs.orgId, ctx.org.id), eq(cuecs.projectId, ctx.project.id)));
  const seen = new Set(existing.map((e) => e.text.toLowerCase().slice(0, 60)));

  const fresh = found.filter((t) => !seen.has(t.toLowerCase().slice(0, 60)));
  if (fresh.length) {
    await db.insert(cuecs).values(fresh.map((t, i) => ({
      id: newId("cue"), orgId: ctx.org.id, projectId: ctx.project.id,
      ref: `CUEC-P${String(i + 1).padStart(2, "0")}`, text: t,
      criteria: [], relatedControlRefs: [], source: "rolled_forward",
    })));
  }
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "cuecs_rolled_forward", meta: { found: found.length, added: fresh.length },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/cuecs`);
}
