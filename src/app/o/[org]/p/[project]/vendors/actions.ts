"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { vendors } from "@/db/schema";
import { extractCriteria } from "@/lib/criteria";
import { newId } from "@/lib/ids";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

/** "Text of the control :: CC6.1, CC6.2" on each line. */
function parseCsocs(raw: string) {
  return raw.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const [text, criteria] = line.split("::");
    return { text: text.trim(), criteria: extractCriteria(criteria ?? "") };
  }).filter((c) => c.text.length > 5);
}

export async function saveVendor(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the subservice register");

  const id = String(form.get("id") ?? "");
  const values = {
    name: String(form.get("name") ?? "").trim(),
    servicesProvided: String(form.get("servicesProvided") ?? "").trim() || null,
    method: String(form.get("method") ?? "carve_out"),
    criteriaRelied: extractCriteria(String(form.get("criteriaRelied") ?? "")),
    csocs: parseCsocs(String(form.get("csocs") ?? "")),
    dataShared: String(form.get("dataShared") ?? "").trim() || null,
    location: String(form.get("location") ?? "").trim() || null,
    reportObtained: String(form.get("reportObtained") ?? "").trim() || null,
    notes: String(form.get("notes") ?? "").trim() || null,
  };
  if (values.name.length < 2) throw new Error("A subservice organisation needs a name.");

  if (id) {
    await db.update(vendors).set(values)
      .where(and(eq(vendors.orgId, ctx.org.id), eq(vendors.projectId, ctx.project.id), eq(vendors.id, id)));
  } else {
    await db.insert(vendors).values({
      id: newId("ven"), orgId: ctx.org.id, projectId: ctx.project.id, ...values,
    });
  }
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: id ? "vendor_updated" : "vendor_added", target: values.name,
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/vendors`);
}

export async function deleteVendor(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the subservice register");
  const id = String(form.get("id"));
  await db.delete(vendors)
    .where(and(eq(vendors.orgId, ctx.org.id), eq(vendors.projectId, ctx.project.id), eq(vendors.id, id)));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/vendors`);
}
