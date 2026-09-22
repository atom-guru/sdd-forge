"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { memberships, orgs } from "@/db/schema";
import { newId, slugify } from "@/lib/ids";
import { logAction, requireUser } from "@/lib/tenant";

export type State = { error?: string };

export async function createOrg(_prev: State, form: FormData): Promise<State> {
  const user = await requireUser();
  const name = String(form.get("name") ?? "").trim();
  const legalName = String(form.get("legalName") ?? "").trim() || null;
  const fullName = String(form.get("fullName") ?? "").trim() || null;
  const jobTitle = String(form.get("jobTitle") ?? "").trim() || null;

  if (name.length < 2) return { error: "Give the organisation a name." };

  let slug = slugify(name);
  const [clash] = await db.select({ id: orgs.id }).from(orgs).where(eq(orgs.slug, slug)).limit(1);
  if (clash) slug = `${slug}-${newId("x").slice(2, 6)}`;

  const orgId = newId("org");
  await db.insert(orgs).values({ id: orgId, slug, name, legalName });
  await db.insert(memberships).values({
    id: newId("mem"), orgId, userId: user.id, role: "owner", sectionKeys: null,
  });
  if (fullName || jobTitle) {
    const { users } = await import("@/db/schema");
    await db.update(users).set({ name: fullName, title: jobTitle }).where(eq(users.id, user.id));
  }
  await logAction({ orgId, actorId: user.id, action: "org_created", target: name });

  redirect(`/o/${slug}/new`);
}
