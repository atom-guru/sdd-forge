"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { projects, publicClaims, publicSources, vendors } from "@/db/schema";
import { newId } from "@/lib/ids";
import { claimFingerprint } from "@/lib/public/extract";
import { normaliseDomain, scanDomain, scanUrl, type ScannedPage } from "@/lib/public/discover";
import { assertRole, logAction, requireProject } from "@/lib/tenant";
import { publicFootprintEnabled } from "@/lib/features";

/**
 * Every action checks for itself. A server action is an endpoint: hiding the
 * page that calls it does not stop a POST from reaching it.
 */
function assertEnabled() {
  if (!publicFootprintEnabled()) {
    throw new Error("Reading public pages is switched off on this installation.");
  }
}

export type ScanResult = {
  error?: string;
  domain?: string;
  read?: number;
  kept?: number;
  claims?: number;
  notes?: string[];
};

async function record(
  orgId: string, projectId: string, pages: ScannedPage[], discoveredBy: "probe" | "manual" | "search",
) {
  let claimCount = 0;
  for (const page of pages) {
    const [row] = await db.insert(publicSources).values({
      id: newId("pub"),
      orgId, projectId, url: page.url, kind: page.kind, title: page.title,
      status: page.status, httpStatus: page.httpStatus, bytes: page.bytes,
      text: page.text, error: page.error, discoveredBy, fetchedAt: new Date(),
    }).onConflictDoUpdate({
      target: [publicSources.projectId, publicSources.url],
      set: {
        kind: page.kind, title: page.title, status: page.status, httpStatus: page.httpStatus,
        bytes: page.bytes, text: page.text, error: page.error, fetchedAt: new Date(),
      },
    }).returning();

    if (!page.claims.length) continue;
    const values = page.claims.map((c) => ({
      id: newId("clm"),
      orgId, projectId, sourceId: row.id, kind: c.kind, value: c.value,
      quote: c.quote?.slice(0, 600) ?? null,
      occurredOn: c.occurredOn ?? null,
      source: "rule" as const,
      fingerprint: claimFingerprint(c.kind, c.value, page.url),
    }));
    await db.insert(publicClaims).values(values).onConflictDoUpdate({
      target: [publicClaims.projectId, publicClaims.fingerprint],
      // The triage a person did on a claim outlives a re-scan.
      set: { quote: sql`excluded.quote`, sourceId: sql`excluded.source_id` },
    });
    claimCount += values.length;
  }
  return claimCount;
}

export async function saveDomains(orgSlug: string, projectSlug: string, form: FormData) {
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change which domains are read");

  const raw = String(form.get("domains") ?? "");
  const domains = [...new Set(
    raw.split(/[\s,]+/).map(normaliseDomain).filter((d): d is string => !!d),
  )].slice(0, 5);

  await db.update(projects).set({ publicDomains: domains }).where(eq(projects.id, ctx.project.id));
  await logAction({
    orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
    action: "public_domains_set", meta: { domains },
  });
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
}

/** One domain per call: a full scan takes half a minute and should not be batched behind one request. */
export async function scanOneDomain(
  orgSlug: string, projectSlug: string, domain: string, rescan: boolean,
): Promise<ScanResult> {
  assertEnabled();
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "read the public pages");
  } catch (e) { return { error: (e as Error).message }; }

  const clean = normaliseDomain(domain);
  if (!clean) return { error: `"${domain}" is not a domain.` };
  if (!ctx.project.publicDomains.includes(clean)) {
    return { error: `${clean} is not on this description's list of domains.` };
  }

  const known = rescan
    ? new Set<string>()
    : new Set((await db.select({ url: publicSources.url }).from(publicSources)
        .where(and(eq(publicSources.orgId, ctx.org.id), eq(publicSources.projectId, ctx.project.id))))
        .map((r) => r.url.replace(/\/$/, "")));

  try {
    const report = await scanDomain(clean, {
      skip: known,
      companyNames: [ctx.project.legalEntityName ?? "", ctx.org.name].filter(Boolean),
    });
    const claims = await record(ctx.org.id, ctx.project.id, report.pages, "probe");

    await logAction({
      orgId: ctx.org.id, projectId: ctx.project.id, actorId: ctx.user.id,
      action: "public_pages_scanned", target: clean,
      meta: { read: report.read, kept: report.pages.length, claims },
    });
    revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
    return {
      domain: clean, read: report.read, kept: report.pages.length, claims, notes: report.notes,
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function addUrl(
  orgSlug: string, projectSlug: string, url: string,
): Promise<ScanResult> {
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "read the public pages");
  } catch (e) { return { error: (e as Error).message }; }

  const target = url.trim().startsWith("http") ? url.trim() : `https://${url.trim()}`;
  try {
    const page = await scanUrl(target, [ctx.project.legalEntityName ?? "", ctx.org.name].filter(Boolean));
    if (page.status !== "ok") {
      return { error: page.error ?? "That page could not be read." };
    }
    const claims = await record(ctx.org.id, ctx.project.id, [page], "manual");
    revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
    return { domain: new URL(page.url).hostname, read: 1, kept: 1, claims };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export type ResearchResult = { error?: string; summary?: string; claims?: number; pages?: number };

export async function researchFootprint(
  orgSlug: string, projectSlug: string, beyondOwnDomains: boolean,
): Promise<ResearchResult> {
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  try {
    assertRole(ctx.role, "editor", "run the search");
  } catch (e) { return { error: (e as Error).message }; }

  const p = ctx.project;
  if (!p.publicDomains.length) return { error: "Add a domain first." };

  try {
    const { researchPublicFootprint } = await import("@/lib/ai");
    const res = await researchPublicFootprint({
      orgKey: ctx.org.aiEnabled ? ctx.org.aiKey : null,
      companyName: p.legalEntityName ?? p.name,
      domains: p.publicDomains,
      beyondOwnDomains,
      reportType: p.reportType,
      period: p.reportType === "type2" ? `${p.periodStart} to ${p.periodEnd}` : `as at ${p.asOfDate}`,
    });

    // Pages the search read are recorded without body text — the model read them,
    // we did not, so there is nothing of our own to quote from later.
    const byUrl = new Map(res.pages.map((pg) => [pg.url, pg]));
    for (const claim of res.claims) if (!byUrl.has(claim.source_url)) {
      byUrl.set(claim.source_url, { url: claim.source_url, kind: "other" });
    }
    const sourceIds = new Map<string, string>();
    for (const pg of byUrl.values()) {
      let url: string;
      try { url = new URL(pg.url).toString(); } catch { continue; }
      const [row] = await db.insert(publicSources).values({
        id: newId("pub"), orgId: ctx.org.id, projectId: p.id, url,
        kind: pg.kind ?? "other", title: pg.title ?? null, status: "ok",
        httpStatus: null, bytes: null, text: null, error: null,
        discoveredBy: "search", fetchedAt: new Date(),
      }).onConflictDoUpdate({
        target: [publicSources.projectId, publicSources.url],
        set: { title: sql`coalesce(excluded.title, ${publicSources.title})`, fetchedAt: new Date() },
      }).returning();
      sourceIds.set(url, row.id);
    }

    if (res.claims.length) {
      await db.insert(publicClaims).values(res.claims.map((c) => ({
        id: newId("clm"), orgId: ctx.org.id, projectId: p.id,
        sourceId: sourceIds.get(c.source_url) ?? null,
        kind: c.kind, value: c.value.slice(0, 200), quote: c.quote.slice(0, 600),
        occurredOn: /^\d{4}-\d{2}-\d{2}$/.test(c.occurred_on ?? "") ? c.occurred_on! : null,
        source: "ai" as const,
        fingerprint: claimFingerprint(c.kind, c.value, c.source_url),
      }))).onConflictDoUpdate({
        target: [publicClaims.projectId, publicClaims.fingerprint],
        set: { quote: sql`excluded.quote` },
      });
    }

    await logAction({
      orgId: ctx.org.id, projectId: p.id, actorId: ctx.user.id,
      action: "public_footprint_searched",
      meta: { claims: res.claims.length, pages: byUrl.size, beyondOwnDomains },
    });
    revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
    return { summary: res.summary, claims: res.claims.length, pages: byUrl.size };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function setSourceIncluded(orgSlug: string, projectSlug: string, form: FormData) {
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change what the checks read");
  await db.update(publicSources)
    .set({ includeInChecks: form.get("include") === "yes" })
    .where(and(
      eq(publicSources.orgId, ctx.org.id), eq(publicSources.projectId, ctx.project.id),
      eq(publicSources.id, String(form.get("id"))),
    ));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
}

export async function removeSource(orgSlug: string, projectSlug: string, form: FormData) {
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "remove a page");
  await db.delete(publicSources).where(and(
    eq(publicSources.orgId, ctx.org.id), eq(publicSources.projectId, ctx.project.id),
    eq(publicSources.id, String(form.get("id"))),
  ));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
}

export async function triageClaim(orgSlug: string, projectSlug: string, form: FormData) {
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "contributor", "triage a claim");
  const status = String(form.get("status"));
  if (!["new", "accepted", "dismissed"].includes(status)) throw new Error("Unknown status.");
  await db.update(publicClaims).set({ status }).where(and(
    eq(publicClaims.orgId, ctx.org.id), eq(publicClaims.projectId, ctx.project.id),
    eq(publicClaims.id, String(form.get("id"))),
  ));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
}

/** Push a subprocessor we found publicly straight into the register. */
export async function addVendorFromClaim(orgSlug: string, projectSlug: string, form: FormData) {
  assertEnabled();
  const ctx = await requireProject(orgSlug, projectSlug);
  assertRole(ctx.role, "editor", "change the subservice register");

  const [claim] = await db.select().from(publicClaims).where(and(
    eq(publicClaims.orgId, ctx.org.id), eq(publicClaims.projectId, ctx.project.id),
    eq(publicClaims.id, String(form.get("id"))),
  )).limit(1);
  if (!claim || claim.kind !== "subprocessor") throw new Error("That is not a subprocessor claim.");

  const existing = await db.select({ name: vendors.name }).from(vendors)
    .where(and(eq(vendors.orgId, ctx.org.id), eq(vendors.projectId, ctx.project.id)));
  if (!existing.some((v) => v.name.toLowerCase() === claim.value.toLowerCase())) {
    await db.insert(vendors).values({
      id: newId("ven"), orgId: ctx.org.id, projectId: ctx.project.id,
      name: claim.value,
      servicesProvided: null,
      method: ctx.project.subserviceMethod,
      criteriaRelied: [], csocs: [],
      notes: `Taken from your published subprocessor list. Confirm what they do for you, and — if they are ` +
             `carved out — the controls you are assuming they operate.`,
    });
  }
  await db.update(publicClaims).set({ status: "accepted" }).where(eq(publicClaims.id, claim.id));
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/public`);
  revalidatePath(`/o/${orgSlug}/p/${projectSlug}/vendors`);
}
