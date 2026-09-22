"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { incidents, systemChanges } from "@/db/schema";
import { extractCriteria } from "@/lib/criteria";
import { newId } from "@/lib/ids";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export async function addIncident(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "contributor", "record an incident");
  const title = String(form.get("title") ?? "").trim();
  const occurredOn = String(form.get("occurredOn") ?? "");
  if (!title || !occurredOn) throw new Error("An incident needs a title and a date.");

  await db.insert(incidents).values({
    id: newId("inc"), orgId: ctx.org.id, projectId: ctx.project.id,
    occurredOn,
    detectedOn: String(form.get("detectedOn") ?? "") || null,
    resolvedOn: String(form.get("resolvedOn") ?? "") || null,
    title,
    description: String(form.get("description") ?? "").trim() || null,
    impact: String(form.get("impact") ?? "").trim() || null,
    severity: String(form.get("severity") ?? "low"),
    disclosedToUserEntities: form.get("disclosedToUserEntities") === "on",
    discloseInDescription: form.get("discloseInDescription") === "on",
    correctiveActions: String(form.get("correctiveActions") ?? "").trim() || null,
    criteria: extractCriteria(String(form.get("criteria") ?? "")),
    recordedBy: ctx.user.id,
  });
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "incident_recorded", target: title,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/log`);
}

export async function addChange(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "contributor", "record a change");
  const title = String(form.get("title") ?? "").trim();
  const occurredOn = String(form.get("occurredOn") ?? "");
  if (!title || !occurredOn) throw new Error("A change needs a title and a date.");

  await db.insert(systemChanges).values({
    id: newId("chg"), orgId: ctx.org.id, projectId: ctx.project.id,
    occurredOn, title,
    description: String(form.get("description") ?? "").trim() || null,
    impact: String(form.get("impact") ?? "").trim() || null,
    significant: form.get("significant") === "on",
    criteria: extractCriteria(String(form.get("criteria") ?? "")),
    recordedBy: ctx.user.id,
  });
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "change_recorded", target: title,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/log`);
}

export async function removeEntry(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "delete a log entry");
  const id = String(form.get("id"));
  const kind = String(form.get("kind"));
  if (kind === "incident") {
    await db.delete(incidents).where(and(
      eq(incidents.orgId, ctx.org.id), eq(incidents.projectId, ctx.project.id), eq(incidents.id, id)));
  } else {
    await db.delete(systemChanges).where(and(
      eq(systemChanges.orgId, ctx.org.id), eq(systemChanges.projectId, ctx.project.id), eq(systemChanges.id, id)));
  }
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/log`);
}
