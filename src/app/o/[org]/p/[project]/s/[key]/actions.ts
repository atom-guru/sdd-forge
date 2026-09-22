"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { comments, sectionVersions, sections } from "@/db/schema";
import { newId } from "@/lib/ids";
import { canComment, canEditSection, logAction, requireProject } from "@/lib/tenant";
import { generateSection, GENERATED_KEYS } from "@/lib/assemble";
import { loadContext } from "@/lib/checks/run";
import { plain, words } from "@/lib/checks/text";

export type SaveState = { error?: string; savedAt?: string; words?: number };

async function loadSection(orgId: string, projectId: string, key: string) {
  const [row] = await db.select().from(sections)
    .where(and(eq(sections.orgId, orgId), eq(sections.projectId, projectId), eq(sections.key, key)))
    .limit(1);
  if (!row) throw new Error("That section is not part of this description.");
  return row;
}

export async function saveSection(
  orgSlug: string, projectSlug: string, key: string, _prev: SaveState, form: FormData,
): Promise<SaveState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  if (!canEditSection(ctx, key)) {
    return { error: "You do not have edit rights on this section. Ask an admin to widen your invitation." };
  }
  const section = await loadSection(ctx.org.id, ctx.project.id, key);
  const contentMd = String(form.get("contentMd") ?? "");
  const note = String(form.get("note") ?? "").trim() || null;

  if (contentMd === section.contentMd) {
    return { savedAt: new Date().toISOString(), words: words(plain(contentMd)) };
  }

  // Keep the version that is being replaced, not the one being written — so the
  // history reads as "what it was before this edit".
  if (section.contentMd.trim()) {
    await db.insert(sectionVersions).values({
      id: newId("sv"), orgId: ctx.org.id, projectId: ctx.project.id, sectionId: section.id,
      contentMd: section.contentMd, note, authorId: section.updatedBy ?? ctx.user.id,
    });
  }

  await db.update(sections).set({
    contentMd,
    updatedAt: new Date(),
    updatedBy: ctx.user.id,
    status: section.status === "not_started" ? "drafting" : section.status,
  }).where(eq(sections.id, section.id));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "section_saved", target: key, meta: { words: words(plain(contentMd)) },
  });

  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/s/${key}`);
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/outline`);
  return { savedAt: new Date().toISOString(), words: words(plain(contentMd)) };
}

export async function regenerate(orgSlug: string, projectSlug: string, key: string) {
  const ctx = await requireProject(orgSlug, projectSlug);
  if (!canEditSection(ctx, key)) throw new Error("You cannot change that section.");
  if (!GENERATED_KEYS.includes(key)) throw new Error("That section is written by hand.");

  const section = await loadSection(ctx.org.id, ctx.project.id, key);
  const data = await loadContext(ctx.org.id, ctx.project.id);
  const md = generateSection(key, data);

  if (section.contentMd.trim()) {
    await db.insert(sectionVersions).values({
      id: newId("sv"), orgId: ctx.org.id, projectId: ctx.project.id, sectionId: section.id,
      contentMd: section.contentMd, note: "Replaced by a regeneration from the register",
      authorId: ctx.user.id,
    });
  }
  await db.update(sections)
    .set({ contentMd: md, updatedAt: new Date(), updatedBy: ctx.user.id, status: "drafting" })
    .where(eq(sections.id, section.id));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "section_generated", target: key,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/s/${key}`);
}

export type DraftState = { draft?: string; error?: string };

export async function draftFromNotes(
  orgSlug: string, projectSlug: string, key: string, _prev: DraftState, form: FormData,
): Promise<DraftState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  if (!canEditSection(ctx, key)) return { error: "You cannot change that section." };
  const notes = String(form.get("notes") ?? "").trim();
  if (notes.length < 40) {
    return { error: "Write a few notes first — bullet points are fine. The model will not invent facts for you." };
  }
  const section = await loadSection(ctx.org.id, ctx.project.id, key);
  const p = ctx.project;
  try {
    const { draftSection } = await import("@/lib/ai");
    const draft = await draftSection({
      orgKey: ctx.org.aiEnabled ? ctx.org.aiKey : null,
      sectionTitle: section.title,
      guidance: section.guidance ?? "",
      prompts: section.prompts ?? [],
      answers: notes,
      focus: section.focus,
      wordTarget: section.wordTarget ?? 400,
      context: {
        company: p.legalEntityName ?? p.name,
        reportType: p.reportType === "type2" ? "Type 2" : "Type 1",
        period: p.reportType === "type2" ? `${p.periodStart} to ${p.periodEnd}` : `as at ${p.asOfDate}`,
        categories: p.tscCategories,
      },
    });
    await logAction({
      orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
      action: "section_drafted_with_ai", target: key,
    });
    return { draft };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export async function addComment(orgSlug: string, projectSlug: string, key: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  if (!canComment(ctx.role)) throw new Error("You cannot comment here.");
  const body = String(form.get("body") ?? "").trim();
  if (!body) return;
  const section = await loadSection(ctx.org.id, ctx.project.id, key);
  await db.insert(comments).values({
    id: newId("cmt"), orgId: ctx.org.id, projectId: ctx.project.id, sectionId: section.id,
    parentId: String(form.get("parentId") ?? "") || null,
    authorId: ctx.user.id, body,
    kind: ctx.role === "auditor" ? "auditor" : "internal",
    quote: String(form.get("quote") ?? "").trim() || null,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/s/${key}`);
}

export async function resolveComment(orgSlug: string, projectSlug: string, key: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  const id = String(form.get("id"));
  await db.update(comments)
    .set({ status: "resolved", resolvedBy: ctx.user.id, resolvedAt: new Date() })
    .where(and(eq(comments.orgId, ctx.org.id), eq(comments.projectId, ctx.project.id), eq(comments.id, id)));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/s/${key}`);
}

export async function restoreVersion(orgSlug: string, projectSlug: string, key: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  if (!canEditSection(ctx, key)) throw new Error("You cannot change that section.");
  const id = String(form.get("id"));
  const section = await loadSection(ctx.org.id, ctx.project.id, key);
  const [version] = await db.select().from(sectionVersions)
    .where(and(eq(sectionVersions.orgId, ctx.org.id), eq(sectionVersions.id, id))).limit(1);
  if (!version || version.sectionId !== section.id) throw new Error("That version is not part of this section.");

  await db.insert(sectionVersions).values({
    id: newId("sv"), orgId: ctx.org.id, projectId: ctx.project.id, sectionId: section.id,
    contentMd: section.contentMd, note: "Replaced by restoring an earlier version", authorId: ctx.user.id,
  });
  await db.update(sections)
    .set({ contentMd: version.contentMd, updatedAt: new Date(), updatedBy: ctx.user.id })
    .where(eq(sections.id, section.id));
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "section_restored", target: key, meta: { versionId: id },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/s/${key}`);
}

export async function listVersions(orgId: string, sectionId: string) {
  return db.select().from(sectionVersions)
    .where(and(eq(sectionVersions.orgId, orgId), eq(sectionVersions.sectionId, sectionId)))
    .orderBy(desc(sectionVersions.createdAt))
    .limit(25);
}
