"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { criteriaScope } from "@/db/schema";
import { newId } from "@/lib/ids";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export async function setCriterion(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the coverage matrix");

  const criterionId = String(form.get("criterionId"));
  const applicable = form.get("applicable") === "yes";
  const naReason = String(form.get("naReason") ?? "").trim() || null;

  const [existing] = await db.select().from(criteriaScope)
    .where(and(
      eq(criteriaScope.orgId, ctx.org.id),
      eq(criteriaScope.projectId, ctx.project.id),
      eq(criteriaScope.criterionId, criterionId),
    )).limit(1);

  if (existing) {
    await db.update(criteriaScope)
      .set({ applicable, naReason: applicable ? null : naReason, updatedAt: new Date() })
      .where(eq(criteriaScope.id, existing.id));
  } else {
    await db.insert(criteriaScope).values({
      id: newId("cs"), orgId: ctx.org.id, projectId: ctx.project.id,
      criterionId, applicable, naReason: applicable ? null : naReason,
    });
  }

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "criterion_scope_changed", target: criterionId, meta: { applicable },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/coverage`);
}
