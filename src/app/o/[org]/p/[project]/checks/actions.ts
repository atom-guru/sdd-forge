"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { findings } from "@/db/schema";
import { runChecks } from "@/lib/checks/run";
import { assertRole, logAction, requireProject } from "@/lib/tenant";

export type RunState = {
  error?: string;
  ran?: number;
  found?: number;
  skipped?: { rule: string; because: string }[];
};

export async function runAll(
  orgSlug: string, projectSlug: string, _prev: RunState, form: FormData,
): Promise<RunState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "contributor", "run the checks");
  } catch (e) { return { error: (e as Error).message }; }

  const withAi = form.get("withAi") === "on";
  try {
    const res = await runChecks({
      orgId: ctx.org.id, projectId: ctx.project.id, userId: ctx.user.id, withAi,
    });
    await logAction({
      orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
      action: "checks_run", meta: { rules: res.ran.length, findings: res.drafts.length, withAi },
    });
    revalidatePath(`/o/${orgSlug}/p/${projectSlug}/checks`);
    revalidatePath(`/o/${orgSlug}/p/${projectSlug}`);
    return { ran: res.ran.length, found: res.drafts.length, skipped: res.skipped };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function triage(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "contributor", "triage a finding");
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (!["open", "accepted", "dismissed", "fixed"].includes(status)) throw new Error("Unknown status.");

  await db.update(findings)
    .set({
      status,
      note: String(form.get("note") ?? "").trim() || null,
      resolvedBy: status === "open" ? null : ctx.user.id,
      resolvedAt: status === "open" ? null : new Date(),
    })
    .where(and(
      eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id), eq(findings.id, id),
    ));

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "finding_triaged", target: id, meta: { status },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/checks`);
}
