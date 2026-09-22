"use server";

import { and, desc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { documentVersions, findings, signoffs } from "@/db/schema";
import { buildSnapshot, hashSnapshot, type Snapshot } from "@/lib/assemble";
import { loadContext } from "@/lib/checks/run";
import { newId } from "@/lib/ids";
import { assertRole, logAction, requireProject } from "@/lib/tenant";
import { STATEMENTS } from "@/lib/signoff";

export type PublishState = { error?: string; ok?: string };

export async function takeVersion(
  orgSlug: string, projectSlug: string, _prev: PublishState, form: FormData,
): Promise<PublishState> {
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "take a version");
  } catch (e) { return { error: (e as Error).message }; }

  const data = await loadContext(ctx.org.id, ctx.project.id);
  const snapshot = buildSnapshot(data);
  const hash = hashSnapshot(snapshot);

  const [latest] = await db.select().from(documentVersions)
    .where(and(eq(documentVersions.orgId, ctx.org.id), eq(documentVersions.projectId, ctx.project.id)))
    .orderBy(desc(documentVersions.versionNo)).limit(1);

  if (latest?.hash === hash) {
    return { error: `Nothing has changed since version ${latest.versionNo}. There is nothing new to sign.` };
  }

  const open = await db.select({ severity: findings.severity }).from(findings)
    .where(and(
      eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id), eq(findings.status, "open"),
    ));
  const high = open.filter((f) => f.severity === "high").length;
  if (high > 0 && form.get("acknowledge") !== "on") {
    return {
      error: `${high} finding${high === 1 ? " is" : "s are"} still open at high. Clear them, or tick the box to ` +
             `take a version anyway — the count is recorded against the version either way.`,
    };
  }

  const versionNo = (latest?.versionNo ?? 0) + 1;
  await db.insert(documentVersions).values({
    id: newId("dv"), orgId: ctx.org.id, projectId: ctx.project.id, versionNo,
    label: String(form.get("label") ?? "").trim() || null,
    snapshot: { ...snapshot, openFindings: open.length, openHigh: high } as unknown,
    hash, status: "draft", createdBy: ctx.user.id,
  });

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "version_taken", target: String(versionNo), meta: { hash, openHigh: high },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/versions`);
  return { ok: `Version ${versionNo} taken. Its hash is ${hash.slice(0, 12)}…` };
}

export async function sign(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  const stage = String(form.get("stage"));
  const decision = String(form.get("decision"));
  const versionId = String(form.get("versionId"));

  if (stage === "management" || stage === "approver") assertRole(ctx.role, "admin", "sign at this stage");
  else assertRole(ctx.role, "reviewer", "sign");

  const [version] = await db.select().from(documentVersions)
    .where(and(
      eq(documentVersions.orgId, ctx.org.id), eq(documentVersions.projectId, ctx.project.id),
      eq(documentVersions.id, versionId),
    )).limit(1);
  if (!version) throw new Error("That version does not belong to this description.");

  const signerName = String(form.get("signerName") ?? "").trim();
  if (signerName.length < 2) throw new Error("Type your name as it should appear against the sign-off.");

  const statement = STATEMENTS[stage] ?? STATEMENTS.reviewer;
  const h = await headers();

  await db.insert(signoffs).values({
    id: newId("sig"), orgId: ctx.org.id, projectId: ctx.project.id, documentVersionId: versionId,
    userId: ctx.user.id, stage, decision, signerName,
    signerTitle: String(form.get("signerTitle") ?? "").trim() || null,
    statement, note: String(form.get("note") ?? "").trim() || null,
    hashSigned: version.hash,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  });

  if (stage === "management" && decision === "approved") {
    await db.update(documentVersions).set({ status: "final" }).where(eq(documentVersions.id, versionId));
  }

  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "version_signed", target: String(version.versionNo),
    meta: { stage, decision, hash: version.hash },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/versions`);
}

export async function loadVersionSnapshot(orgId: string, projectId: string, versionId: string) {
  const [v] = await db.select().from(documentVersions)
    .where(and(
      eq(documentVersions.orgId, orgId), eq(documentVersions.projectId, projectId),
      eq(documentVersions.id, versionId),
    )).limit(1);
  return v ? { version: v, snapshot: v.snapshot as Snapshot } : null;
}
