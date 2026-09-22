"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { orgs, users } from "@/db/schema";
import { assertRole, logAction, requireOrg } from "@/lib/tenant";

export type SettingsState = { error?: string; ok?: string };

export async function saveOrg(
  orgSlug: string, _prev: SettingsState, form: FormData,
): Promise<SettingsState> {
  const ctx = await requireOrg(orgSlug);
  try {
    assertRole(ctx.role, "admin", "change organisation settings");
  } catch (e) { return { error: (e as Error).message }; }

  const aiKeyRaw = String(form.get("aiKey") ?? "").trim();
  const clearKey = form.get("clearKey") === "on";

  await db.update(orgs).set({
    name: String(form.get("name") ?? ctx.org.name).trim() || ctx.org.name,
    legalName: String(form.get("legalName") ?? "").trim() || null,
    aiEnabled: form.get("aiEnabled") === "on",
    ...(clearKey ? { aiKey: null } : aiKeyRaw ? { aiKey: aiKeyRaw } : {}),
  }).where(eq(orgs.id, ctx.org.id));

  await logAction({
    orgId: ctx.org.id, actorId: ctx.user.id, action: "org_settings_changed",
    meta: { aiEnabled: form.get("aiEnabled") === "on", keyChanged: !!aiKeyRaw || clearKey },
  });
  revalidatePath(`/o/${orgSlug}/settings`);
  return { ok: "Saved." };
}

export async function saveProfile(
  orgSlug: string, _prev: SettingsState, form: FormData,
): Promise<SettingsState> {
  const ctx = await requireOrg(orgSlug);
  await db.update(users).set({
    name: String(form.get("name") ?? "").trim() || null,
    title: String(form.get("title") ?? "").trim() || null,
  }).where(eq(users.id, ctx.user.id));
  revalidatePath(`/o/${orgSlug}/settings`);
  return { ok: "Saved. This is the name and title that appear on your sign-offs." };
}

export async function signOutEverywhere(orgSlug: string) {
  const ctx = await requireOrg(orgSlug);
  await db.update(users)
    .set({ tokenVersion: ctx.user.tokenVersion + 1 })
    .where(eq(users.id, ctx.user.id));
  await logAction({ orgId: ctx.org.id, actorId: ctx.user.id, action: "sessions_revoked" });
  const { clearSession } = await import("@/lib/session");
  await clearSession();
  const { redirect } = await import("next/navigation");
  redirect("/login");
}
