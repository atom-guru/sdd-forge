/**
 * Build a complete system description without a database, and run the checks
 * over it.
 *
 * The seeded demo is wrong on purpose and proves the rules catch things. This
 * is the other half: a description that is right, which proves they stay quiet
 * when nothing is wrong. Precision has no test otherwise, and a rule that
 * fires on correct work is worse than one that misses — people stop reading it.
 *
 * Every finding it reports is either a real fault in the content or a fault in
 * a rule. Four rule bugs were found this way, including an assertion check that
 * called every correct assertion wrong for anybody east of Greenwich.
 *
 *   npm run example                          the reference description
 *   npm run example -- --categories security the same company, narrower scope
 *   npm run example -- --type type1          as a point-in-time report
 *   npm run example -- --profile fintech_payments
 *   npm run example -- --all                 every profile, as a sweep
 *   npm run example -- --md out.md           also write the document
 *
 * The content is written for a multi-tenant SaaS with three environments. Ask
 * for another profile or a wider set of categories and the outline will demand
 * sections this content has nothing for; those are reported as unwritten rather
 * than filled with something untrue, and the checks will have their say about
 * them. That is the point of the sweep.
 */
import "dotenv/config";   // checks/run.ts imports the db module, which wants a URL
import { writeFileSync } from "node:fs";
import { buildSnapshot, generateSection, GENERATED_KEYS, hashSnapshot, snapshotToMarkdown } from "../../src/lib/assemble";
import { ALL_RULES } from "../../src/lib/checks/run";
import type { CheckContext, FindingDraft } from "../../src/lib/checks/types";
import { criteriaFor } from "../../src/lib/criteria";
import { buildOutline, PROFILES } from "../../src/lib/profiles";
import { CONTENT } from "./content";
import { CONTROLS, CUECS, VENDORS, INCIDENTS, CHANGES } from "./registers";

type Args = {
  profile: string; categories: string[]; type: "type1" | "type2";
  method: string; md?: string; all: boolean; quiet: boolean;
};

function parseArgs(argv: string[]): Args {
  const a: Args = {
    profile: "saas_multitenant",
    categories: ["security", "availability", "confidentiality"],
    type: "type2", method: "carve_out", all: false, quiet: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i + 1];
    switch (argv[i]) {
      case "--profile": a.profile = v; i++; break;
      case "--categories": a.categories = v.split(",").map((s) => s.trim()).filter(Boolean); i++; break;
      case "--type": a.type = v === "type1" ? "type1" : "type2"; i++; break;
      case "--method": a.method = v; i++; break;
      case "--md": a.md = v; i++; break;
      case "--all": a.all = true; break;
      case "--quiet": a.quiet = true; break;
    }
  }
  return a;
}

function build(args: Args) {
  const now = new Date();
  const ORG = "org_example", PRJ = "prj_example";

  const project = {
    id: PRJ, orgId: ORG, name: "SOC 2 — example", slug: "example",
    legalEntityName: "Kettleford Systems, Inc.",
    profile: args.profile, reportType: args.type,
    periodStart: args.type === "type2" ? "2026-01-01" : null,
    periodEnd: args.type === "type2" ? "2026-12-31" : null,
    asOfDate: args.type === "type1" ? "2026-12-31" : null,
    tscCategories: args.categories, subserviceMethod: args.method,
    auditFirmName: null, publicDomains: [], serviceAuditorContact: null,
    status: "draft", archivedAt: null, createdBy: "usr_example", createdAt: now,
  } as unknown as CheckContext["project"];

  const outline = buildOutline({
    profile: args.profile as Parameters<typeof buildOutline>[0]["profile"],
    reportType: args.type, categories: args.categories,
  });
  const applicableCriteria = criteriaFor(args.categories).map((c) => c.id);

  const sections = outline.map((s, i) => ({
    id: `sec_${s.key}`, orgId: ORG, projectId: PRJ, key: s.key, title: s.title,
    position: i, dcRefs: s.dcRefs ?? [], focus: s.focus ?? "standard",
    guidance: null, prompts: null, contentMd: (CONTENT[s.key] ?? "").trim(),
    status: "approved", ownerId: null, wordTarget: null,
    updatedAt: now, updatedBy: "usr_example", createdAt: now,
  })) as unknown as CheckContext["sections"];

  const ctx: CheckContext = {
    project, sections,
    controls: CONTROLS.map((c, i) => ({
      id: `ctl_${i}`, orgId: ORG, projectId: PRJ, importId: null, ref: c.ref,
      description: c.description, owner: c.owner, frequency: c.frequency,
      isAutomated: null, criteria: c.criteria, naReason: null, createdAt: now,
    })) as unknown as CheckContext["controls"],
    scope: applicableCriteria.map((id, i) => ({
      id: `scp_${i}`, orgId: ORG, projectId: PRJ, criterionId: id,
      applicable: true, naReason: null, updatedAt: now,
    })) as unknown as CheckContext["scope"],
    vendors: VENDORS.map((v, i) => ({
      id: `ven_${i}`, orgId: ORG, projectId: PRJ, ...v, createdAt: now,
    })) as unknown as CheckContext["vendors"],
    cuecs: CUECS.map((c, i) => ({
      id: `cue_${i}`, orgId: ORG, projectId: PRJ, ...c, source: "manual", createdAt: now,
    })) as unknown as CheckContext["cuecs"],
    incidents: INCIDENTS.map((x, i) => ({
      id: `inc_${i}`, orgId: ORG, projectId: PRJ, ...x, recordedBy: "usr_example", createdAt: now,
    })) as unknown as CheckContext["incidents"],
    changes: CHANGES.map((x, i) => ({
      id: `chg_${i}`, orgId: ORG, projectId: PRJ, ...x, recordedBy: "usr_example", createdAt: now,
    })) as unknown as CheckContext["changes"],
    documents: [], publicSources: [], publicClaims: [],
    applicableCriteria,
  };

  for (const s of ctx.sections) {
    if (GENERATED_KEYS.includes(s.key)) s.contentMd = generateSection(s.key, ctx);
  }

  const unwritten = ctx.sections.filter((s) => !s.contentMd.trim()).map((s) => s.key);
  const findings = ALL_RULES.flatMap((r) => {
    try { return r.run(ctx); } catch (e) {
      return [{
        ruleId: r.id, kind: "hygiene", severity: "high",
        title: `rule ${r.id} threw: ${(e as Error).message}`, fingerprint: `throw-${r.id}`,
      } as FindingDraft];
    }
  });

  const snap = buildSnapshot(ctx);
  const md = snapshotToMarkdown(snap);
  return { ctx, snap, md, findings, unwritten, applicableCriteria };
}

function report(args: Args, r: ReturnType<typeof build>) {
  const words = r.md.split(/\s+/).filter(Boolean).length;
  console.log(`profile    ${args.profile}   ${args.type}   ${args.categories.join(", ")}   ${args.method}`);
  console.log(`sections   ${r.snap.sections.length}${r.unwritten.length ? `   (${r.unwritten.length} unwritten: ${r.unwritten.join(", ")})` : ""}`);
  console.log(`words      ${words}`);
  console.log(`registers  ${r.ctx.controls.length} controls, ${r.ctx.vendors.length} vendors, ${r.ctx.cuecs.length} user entity controls`);
  console.log(`criteria   ${r.applicableCriteria.length} applicable`);
  console.log(`hash       ${hashSnapshot(r.snap).slice(0, 12)}`);
  console.log(`findings   ${r.findings.length}`);
  if (!args.quiet) {
    for (const f of r.findings as unknown as Record<string, string>[]) {
      console.log(`   [${f.severity}] ${f.ruleId} — ${f.title}`);
    }
  }
}

const args = parseArgs(process.argv.slice(2));

if (args.all) {
  // A sweep across every profile. Content written for one shape will leave gaps
  // in another, and the gaps are the interesting part: they show what each
  // profile's outline demands that this example cannot answer.
  console.log("Every profile, same registers and content.\n");
  console.log(`  ${"profile".padEnd(24)} ${"sect".padStart(5)} ${"unwr".padStart(5)} ${"crit".padStart(5)} ${"find".padStart(5)}`);
  let worst = 0;
  for (const p of PROFILES) {
    const r = build({ ...args, profile: p.id, quiet: true });
    worst = Math.max(worst, r.findings.length);
    console.log(`  ${p.id.padEnd(24)} ${String(r.snap.sections.length).padStart(5)} ${String(r.unwritten.length).padStart(5)} ${String(r.applicableCriteria.length).padStart(5)} ${String(r.findings.length).padStart(5)}`);
  }
  console.log(`\nA rule that throws shows up as a finding, so a clean sweep means every`);
  console.log(`rule survived every outline. Most findings are the content not covering`);
  console.log(`that profile's sections, which is expected.`);
  process.exit(0);
}

const r = build(args);
report(args, r);
if (args.md) {
  writeFileSync(args.md, r.md);
  console.log(`\nwrote ${args.md}`);
}
process.exit(r.findings.length && args.profile === "saas_multitenant"
  && args.categories.length === 3 && args.type === "type2" ? 1 : 0);
