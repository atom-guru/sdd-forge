"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { sections } from "@/db/schema";
import { FOCUS_WORDS, type Focus } from "@/lib/profiles";
import { assertRole, canEditSection, logAction, requireProject } from "@/lib/tenant";

export async function setFocus(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change where the description goes deep");

  const key = String(form.get("key"));
  const focus = String(form.get("focus")) as Focus;
  if (!["excluded", "light", "standard", "deep"].includes(focus)) throw new Error("Unknown depth.");

  await db.update(sections)
    .set({ focus, wordTarget: FOCUS_WORDS[focus] })
    .where(and(
      eq(sections.orgId, ctx.org.id),
      eq(sections.projectId, ctx.project.id),
      eq(sections.key, key),
    ));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "section_depth_changed", target: key, meta: { focus },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/outline`);
}

export async function setOwner(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "assign sections");
  const key = String(form.get("key"));
  const ownerId = String(form.get("ownerId") ?? "") || null;
  await db.update(sections).set({ ownerId })
    .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id), eq(sections.key, key)));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/outline`);
}

export async function setStatus(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  const key = String(form.get("key"));
  const status = String(form.get("status"));
  if (!["not_started", "drafting", "in_review", "approved"].includes(status)) {
    throw new Error("Unknown status.");
  }
  // Approving is a reviewer's act; drafting states are the writer's.
  if (status === "approved") assertRole(ctx.role, "reviewer", "approve a section");
  else if (!canEditSection(ctx, key)) throw new Error("You cannot change that section.");

  await db.update(sections).set({ status })
    .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id), eq(sections.key, key)));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "section_status_changed", target: key, meta: { status },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/outline`);
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/s/${key}`);
}

/** The same change applied to everything that was ticked. */
export async function setFocusForMany(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change where the description goes deep");

  const focus = String(form.get("focus")) as Focus;
  if (!["excluded", "light", "standard", "deep"].includes(focus)) throw new Error("Unknown depth.");

  const keys = form.getAll("keys").map(String).filter(Boolean);
  if (!keys.length) return;

  await db.update(sections)
    .set({ focus, wordTarget: FOCUS_WORDS[focus] })
    .where(and(
      eq(sections.orgId, ctx.org.id),
      eq(sections.projectId, ctx.project.id),
      inArray(sections.key, keys),
    ));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "section_depth_changed_in_bulk", target: `${keys.length} sections`,
    meta: { focus, keys },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/outline`);
}
