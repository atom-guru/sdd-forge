"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { controlImports, controls } from "@/db/schema";
import { newId } from "@/lib/ids";
import { extractCriteria } from "@/lib/criteria";
import { guessMapping, normaliseAutomated, normaliseFrequency, readTable, FIELDS, type FieldKey } from "@/lib/parse/table";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export type ImportState = {
  error?: string;
  preview?: {
    filename: string; sheet: string | null; sheets: string[];
    header: string[]; rows: string[][]; total: number;
    mapping: Record<string, number>;
    payload: string;
  };
  done?: { imported: number; skipped: number; withoutCriteria: number };
};

/** Step one: read the file and guess. Nothing is written yet. */
export async function inspectMatrix(
  orgSlug: string, projectSlug: string, _prev: ImportState, form: FormData,
): Promise<ImportState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "import a control matrix");
  } catch (e) { return { error: (e as Error).message }; }

  const file = form.get("file") as File | null;
  const sheet = String(form.get("sheet") ?? "") || undefined;
  if (!file || !file.size) return { error: "Choose a file to upload." };
  if (file.size > 20 * 1024 * 1024) return { error: "That file is larger than 20 MB. Trim it and try again." };

  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const table = await readTable(buf, file.name, sheet);
    return {
      preview: {
        filename: file.name,
        sheet: sheet ?? null,
        sheets: table.sheets,
        header: table.header,
        rows: table.rows.slice(0, 6),
        total: table.rows.length,
        mapping: guessMapping(table.header),
        payload: buf.toString("base64"),
      },
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Step two: the mapping has been confirmed, so write it. */
export async function commitMatrix(
  orgSlug: string, projectSlug: string, _prev: ImportState, form: FormData,
): Promise<ImportState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "import a control matrix");
  } catch (e) { return { error: (e as Error).message }; }

  const payload = String(form.get("payload") ?? "");
  const filename = String(form.get("filename") ?? "matrix.xlsx");
  const sheet = String(form.get("sheet") ?? "") || undefined;
  const replace = form.get("replace") === "on";
  if (!payload) return { error: "The upload expired. Choose the file again." };

  const mapping = {} as Record<FieldKey, number>;
  for (const f of FIELDS) mapping[f.key] = Number(form.get(`map_${f.key}`) ?? -1);
  if (mapping.ref < 0 || mapping.description < 0) {
    return { error: "Control ID and Description both have to point at a column." };
  }

  const table = await readTable(Buffer.from(payload, "base64"), filename, sheet);
  const importId = newId("imp");

  const at = (row: string[], key: FieldKey) => {
    const i = mapping[key];
    return i >= 0 ? (row[i] ?? "").trim() : "";
  };

  const rows = table.rows
    .map((r) => ({
      ref: at(r, "ref"),
      description: at(r, "description"),
      owner: at(r, "owner") || null,
      frequency: normaliseFrequency(at(r, "frequency")),
      isAutomated: normaliseAutomated(at(r, "isAutomated")),
      criteria: extractCriteria(at(r, "criteria")),
      naReason: at(r, "naReason") || null,
    }))
    .filter((r) => r.ref && r.description.length > 5);

  if (!rows.length) {
    return { error: "No rows survived. Check that the Control ID and Description columns are the right ones." };
  }

  if (replace) {
    await db.delete(controls)
      .where(and(eq(controls.orgId, ctx.org.id), eq(controls.projectId, ctx.project.id)));
  }

  await db.insert(controlImports).values({
    id: importId, orgId: ctx.org.id, projectId: ctx.project.id,
    filename, sheet: sheet ?? null, mapping, rowCount: rows.length, createdBy: ctx.user.id,
  });

  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(controls).values(rows.slice(i, i + 200).map((r) => ({
      id: newId("ctl"), orgId: ctx.org.id, projectId: ctx.project.id, importId, ...r,
    })));
  }

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "control_matrix_imported", target: filename,
    meta: { rows: rows.length, replaced: replace },
  });

  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/controls`);
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/coverage`);
  return {
    done: {
      imported: rows.length,
      skipped: table.rows.length - rows.length,
      withoutCriteria: rows.filter((r) => !r.criteria.length).length,
    },
  };
}

export async function clearControls(orgSlug: string, projectSlug: string) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "remove the control matrix");
  await db.delete(controls).where(and(eq(controls.orgId, ctx.org.id), eq(controls.projectId, ctx.project.id)));
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id, action: "control_matrix_cleared",
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/controls`);
}
