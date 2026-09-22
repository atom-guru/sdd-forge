"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { newId } from "@/lib/ids";
import { extractText } from "@/lib/parse/doc";
import { putObject, storageKey } from "@/lib/storage";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export type UploadState = { error?: string; ok?: string; warnings?: string[] };

export async function uploadDocument(
  orgSlug: string, projectSlug: string, _prev: UploadState, form: FormData,
): Promise<UploadState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "contributor", "upload a document");
  } catch (e) { return { error: (e as Error).message }; }

  const file = form.get("file") as File | null;
  const docType = String(form.get("docType") ?? "policy");
  const name = String(form.get("name") ?? "").trim();
  if (!file || !file.size) return { error: "Choose a file." };
  if (file.size > 30 * 1024 * 1024) return { error: "That file is larger than 30 MB." };

  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const extracted = await extractText(buf, file.name, file.type);
    const key = storageKey(ctx.org.id, ctx.project.id, file.name, buf);
    await putObject(key, buf, file.type);

    await db.insert(documents).values({
      id: newId("doc"), orgId: ctx.org.id, projectId: ctx.project.id,
      name: name || file.name, docType, filename: file.name, storageKey: key,
      mime: file.type || null, bytes: buf.length, text: extracted.text,
      effectiveDate: String(form.get("effectiveDate") ?? "") || null,
      uploadedBy: ctx.user.id,
    });

    await logAction({
      orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
      action: "document_uploaded", target: file.name, meta: { docType, bytes: buf.length },
    });
    revalidatePath(`/o/${orgSlug}/p/${projectSlug}/documents`);
    return {
      ok: `${name || file.name} is in. Run the checks to compare it against the description.`,
      warnings: extracted.warnings,
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function deleteDocument(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "remove a document");
  await db.delete(documents).where(and(
    eq(documents.orgId, ctx.org.id), eq(documents.projectId, ctx.project.id),
    eq(documents.id, String(form.get("id"))),
  ));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/documents`);
}
