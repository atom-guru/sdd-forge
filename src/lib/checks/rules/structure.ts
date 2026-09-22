/**
 * Rules about structure: coverage of the criteria, the registers, the period,
 * and whether the document agrees with the scope it was set up under.
 */
import { CRITERIA_BY_ID, extractCriteria } from "@/lib/criteria";
import { findVendors, detectSubserviceMethod } from "@/lib/parse/doc";
import { plain, words } from "../text";
import type { CheckContext, FindingDraft, Rule } from "../types";

const fp = (...parts: (string | number | undefined | null)[]) => parts.filter(Boolean).join("|");

export function descriptionText(ctx: CheckContext) {
  return ctx.sections
    .filter((s) => s.focus !== "excluded")
    .sort((a, b) => a.position - b.position)
    .map((s) => `## ${s.title}\n\n${s.contentMd}`)
    .join("\n\n");
}

const sectionByKey = (ctx: CheckContext, key: string) => ctx.sections.find((s) => s.key === key);

export const structureRules: Rule[] = [
  {
    id: "coverage.criterion_uncontrolled",
    label: "Applicable criterion with no control and no stated reason",
    kind: "coverage",
    needs: ["controls"],
    run: (ctx) => {
      const covered = new Set<string>();
      for (const c of ctx.controls) for (const id of c.criteria ?? []) covered.add(id);
      const excused = new Map(ctx.scope.filter((s) => !s.applicable).map((s) => [s.criterionId, s.naReason]));
      const out: FindingDraft[] = [];
      for (const id of ctx.applicableCriteria) {
        if (covered.has(id)) continue;
        if (excused.has(id)) continue;
        out.push({
          ruleId: "coverage.criterion_uncontrolled",
          kind: "coverage", severity: "high",
          title: `${id} has no control mapped to it`,
          detail:
            `${CRITERIA_BY_ID.get(id)?.label ?? id}. DC 200 expects every applicable criterion to have a ` +
            `control, or an explicit statement of why it is not addressed. Map a control on the Coverage ` +
            `screen, or mark the criterion not applicable and give the reason.`,
          left: { label: "Coverage matrix", where: "coverage" },
          fingerprint: fp("coverage.criterion_uncontrolled", id),
        });
      }
      return out;
    },
  },
  {
    id: "coverage.na_without_reason",
    label: "Criterion marked not applicable with no reason",
    kind: "coverage",
    run: (ctx) =>
      ctx.scope
        .filter((s) => !s.applicable && !(s.naReason ?? "").trim())
        .map((s) => ({
          ruleId: "coverage.na_without_reason",
          kind: "coverage" as const, severity: "high" as const,
          title: `${s.criterionId} is marked not applicable but no reason is given`,
          detail: "DC 200 requires the reason to be stated in the description. An unexplained exclusion is a finding.",
          left: { label: "Coverage matrix", where: "coverage" },
          fingerprint: fp("coverage.na_without_reason", s.criterionId),
        })),
  },
  {
    id: "coverage.control_out_of_scope_criterion",
    label: "Control mapped to a criterion outside the report's categories",
    kind: "coverage",
    needs: ["controls"],
    run: (ctx) => {
      const applicable = new Set(ctx.applicableCriteria);
      const out: FindingDraft[] = [];
      for (const c of ctx.controls) {
        const stray = (c.criteria ?? []).filter((id) => !applicable.has(id));
        if (!stray.length) continue;
        out.push({
          ruleId: "coverage.control_out_of_scope_criterion",
          kind: "coverage", severity: "medium",
          title: `Control ${c.ref} maps to ${stray.join(", ")}, which is outside this report's scope`,
          detail:
            `This report covers ${ctx.project.tscCategories.join(", ")}. Either the control matrix is from a ` +
            `wider programme, or a trust services category is missing from the project scope.`,
          left: { label: `Control ${c.ref}`, where: "controls", quote: c.description.slice(0, 200) },
          fingerprint: fp("coverage.control_out_of_scope_criterion", c.ref, stray.join(",")),
        });
      }
      return out;
    },
  },
  {
    id: "coverage.control_no_criteria",
    label: "Control mapped to nothing",
    kind: "coverage",
    needs: ["controls"],
    run: (ctx) =>
      ctx.controls
        .filter((c) => !(c.criteria ?? []).length)
        .map((c) => ({
          ruleId: "coverage.control_no_criteria",
          kind: "coverage" as const, severity: "medium" as const,
          title: `Control ${c.ref} is not mapped to any criterion`,
          detail: "A control that meets no criterion either belongs to another framework or is missing its mapping.",
          left: { label: `Control ${c.ref}`, where: "controls", quote: c.description.slice(0, 200) },
          fingerprint: fp("coverage.control_no_criteria", c.ref),
        })),
  },
  {
    id: "coverage.duplicate_control_ref",
    label: "The same control ID appears twice",
    kind: "coverage",
    needs: ["controls"],
    run: (ctx) => {
      const seen = new Map<string, number>();
      for (const c of ctx.controls) seen.set(c.ref, (seen.get(c.ref) ?? 0) + 1);
      return [...seen.entries()].filter(([, n]) => n > 1).map(([ref, n]) => ({
        ruleId: "coverage.duplicate_control_ref",
        kind: "coverage" as const, severity: "low" as const,
        title: `Control ID ${ref} appears ${n} times`,
        detail: "Duplicate IDs make the report's control references ambiguous for your auditor and your customers.",
        left: { label: "Control matrix", where: "controls" },
        fingerprint: fp("coverage.duplicate_control_ref", ref),
      }));
    },
  },
  {
    id: "matrix.control_ref_not_imported",
    label: "Description cites a control ID that is not in the matrix",
    kind: "contradiction",
    needs: ["controls"],
    run: (ctx) => {
      const known = new Set(ctx.controls.map((c) => c.ref.toUpperCase()));
      if (!known.size) return [];
      const text = descriptionText(ctx);
      const cited = new Set<string>();
      // Only look for shapes that resemble the IDs actually in use.
      const shapes = [...known].map((r) => r.replace(/\d+/g, "\\d+")).slice(0, 40);
      for (const shape of new Set(shapes)) {
        try {
          for (const m of text.toUpperCase().matchAll(new RegExp(`\\b${shape}\\b`, "g"))) cited.add(m[0]);
        } catch { /* a ref that will not compile is not worth failing the run over */ }
      }
      return [...cited].filter((r) => !known.has(r)).map((ref) => ({
        ruleId: "matrix.control_ref_not_imported",
        kind: "contradiction" as const, severity: "high" as const,
        title: `The description refers to control ${ref}, which is not in the control matrix`,
        detail: "Either the control was renamed or removed from the matrix, or the description is out of date.",
        left: { label: "Description", where: "outline" },
        right: { label: "Control matrix", where: "controls" },
        fingerprint: fp("matrix.control_ref_not_imported", ref),
      }));
    },
  },
  {
    id: "scope.entity_name_mismatch",
    label: "The legal entity name is written differently in the document",
    kind: "scope",
    run: (ctx) => {
      const legal = (ctx.project.legalEntityName ?? "").trim();
      if (legal.length < 4) return [];
      const text = plain(descriptionText(ctx));
      if (!text) return [];
      if (text.toLowerCase().includes(legal.toLowerCase())) return [];
      return [{
        ruleId: "scope.entity_name_mismatch",
        kind: "scope" as const, severity: "medium" as const,
        title: `The legal entity name "${legal}" does not appear anywhere in the description`,
        detail:
          "The report names a legal entity. If the description only uses a trading name, a reader cannot tell " +
          "which company was examined. State the legal name at least once, usually in the overview.",
        left: { label: "Project scope", where: "scope" },
        right: { label: "Description", where: "outline" },
        fingerprint: fp("scope.entity_name_mismatch", legal),
      }];
    },
  },
  {
    id: "scope.type1_period_language",
    label: "A Type 1 report that talks about a period",
    kind: "scope",
    run: (ctx) => {
      if (ctx.project.reportType !== "type1") return [];
      const text = plain(descriptionText(ctx));
      const m = /throughout the period|during the period|over the period/i.exec(text);
      if (!m) return [];
      return [{
        ruleId: "scope.type1_period_language",
        kind: "scope" as const, severity: "high" as const,
        title: "This is a Type 1 report, but the description describes controls over a period",
        detail:
          "A Type 1 describes the system as at a single date. Period language belongs in a Type 2. Either the " +
          "report type on the Scope screen is wrong, or the wording is.",
        left: { label: "Description", where: "outline", quote: text.slice(Math.max(0, m.index - 60), m.index + 140) },
        fingerprint: fp("scope.type1_period_language"),
      }];
    },
  },
  {
    id: "scope.subservice_method_mismatch",
    label: "Carve-out and inclusive are both claimed",
    kind: "scope",
    run: (ctx) => {
      const out: FindingDraft[] = [];
      const declared = ctx.project.subserviceMethod;
      const inText = detectSubserviceMethod(plain(descriptionText(ctx)));
      if (inText && inText !== declared) {
        out.push({
          ruleId: "scope.subservice_method_mismatch",
          kind: "scope", severity: "high",
          title: `The project is set to ${label(declared)} but the description reads as ${label(inText)}`,
          detail:
            "The method governs what your auditor tests and what your customers must assume. It has to be the " +
            "same in the scope, the description and the assertion.",
          left: { label: "Project scope", where: "scope" },
          right: { label: "Description", where: "outline" },
          fingerprint: fp("scope.subservice_method_mismatch", declared, inText),
        });
      }
      const methods = new Set(ctx.vendors.filter((v) => v.method !== "vendor_only").map((v) => v.method));
      if (declared !== "mixed" && methods.size && !(methods.size === 1 && methods.has(declared))) {
        const odd = ctx.vendors.filter((v) => v.method !== "vendor_only" && v.method !== declared);
        for (const v of odd) {
          out.push({
            ruleId: "scope.subservice_method_mismatch",
            kind: "scope", severity: "medium",
            title: `${v.name} is set to ${label(v.method)} while the project default is ${label(declared)}`,
            detail:
              "Mixing methods is allowed, but the description must say so explicitly and name which providers " +
              "are treated which way.",
            left: { label: "Vendor register", where: "vendors" },
            right: { label: "Project scope", where: "scope" },
            fingerprint: fp("scope.subservice_method_mismatch", "vendor", v.id),
          });
        }
      }
      return out;
    },
  },
  {
    id: "registers.carveout_without_csoc",
    label: "A carved-out provider with no complementary controls stated",
    kind: "registers",
    run: (ctx) =>
      ctx.vendors
        .filter((v) => v.method === "carve_out" && !(v.csocs ?? []).length)
        .map((v) => ({
          ruleId: "registers.carveout_without_csoc",
          kind: "registers" as const, severity: "high" as const,
          title: `${v.name} is carved out but no complementary subservice organisation controls are recorded`,
          detail:
            "Carving a provider out means you are relying on controls you do not operate. DC 200 expects those " +
            "controls to be stated, so a reader knows what is being assumed on their behalf.",
          left: { label: "Vendor register", where: "vendors" },
          fingerprint: fp("registers.carveout_without_csoc", v.id),
        })),
  },
  {
    id: "registers.csoc_without_criteria",
    label: "A complementary subservice control not tied to a criterion",
    kind: "registers",
    run: (ctx) => {
      const out: FindingDraft[] = [];
      for (const v of ctx.vendors) {
        (v.csocs ?? []).forEach((c, i) => {
          if (!(c.criteria ?? []).length) {
            out.push({
              ruleId: "registers.csoc_without_criteria",
              kind: "registers", severity: "medium",
              title: `A complementary control for ${v.name} is not mapped to any criterion`,
              detail: "Without a criterion, a reader cannot tell what would fail if the provider's control did.",
              left: { label: v.name, where: "vendors", quote: c.text.slice(0, 200) },
              fingerprint: fp("registers.csoc_without_criteria", v.id, String(i)),
            });
          }
        });
      }
      return out;
    },
  },
  {
    id: "registers.vendor_mentioned_not_registered",
    label: "A provider named in the text but missing from the register",
    kind: "registers",
    run: (ctx) => {
      const text = plain(descriptionText(ctx));
      const named = findVendors(text);
      const registered = ctx.vendors.map((v) => v.name.toLowerCase());
      return named
        .filter((n) => !registered.some((r) => r.includes(n.toLowerCase()) || n.toLowerCase().includes(r)))
        .map((n) => ({
          ruleId: "registers.vendor_mentioned_not_registered",
          kind: "registers" as const, severity: "medium" as const,
          title: `${n} is named in the description but is not in the vendor register`,
          detail:
            "Decide whether it is a subservice organisation. If it is, it needs a method and, when carved out, " +
            "its complementary controls. If it is only a vendor, record it as such so the omission is a decision.",
          left: { label: "Description", where: "outline" },
          right: { label: "Vendor register", where: "vendors" },
          fingerprint: fp("registers.vendor_mentioned_not_registered", n),
        }));
    },
  },
  {
    id: "registers.cuec_not_in_description",
    label: "CUECs recorded but the section is empty",
    kind: "registers",
    run: (ctx) => {
      const s = sectionByKey(ctx, "cuec");
      if (!ctx.cuecs.length || !s) return [];
      if (words(plain(s.contentMd)) > 20) return [];
      return [{
        ruleId: "registers.cuec_not_in_description",
        kind: "registers" as const, severity: "high" as const,
        title: `${ctx.cuecs.length} complementary user entity controls are recorded but the section is empty`,
        detail:
          "Your auditor reproduces these in the report. Generate the section from the register so the two cannot drift.",
        left: { label: "CUEC register", where: "cuecs" },
        right: { label: "Description section", where: "s/cuec" },
        fingerprint: fp("registers.cuec_not_in_description"),
      }];
    },
  },
  {
    id: "registers.cuec_no_criteria",
    label: "A user entity control not tied to a criterion",
    kind: "registers",
    run: (ctx) =>
      ctx.cuecs.filter((c) => !(c.criteria ?? []).length).map((c) => ({
        ruleId: "registers.cuec_no_criteria",
        kind: "registers" as const, severity: "low" as const,
        title: `${c.ref} is not mapped to any criterion`,
        detail: "Mapping tells a customer why the responsibility falls to them.",
        left: { label: c.ref, where: "cuecs", quote: c.text.slice(0, 200) },
        fingerprint: fp("registers.cuec_no_criteria", c.id),
      })),
  },
  {
    id: "registers.cuec_is_a_disclaimer",
    label: "A user entity control written as a disclaimer",
    kind: "registers",
    run: (ctx) =>
      ctx.cuecs
        .filter((c) => /\bis not responsible|shall not be liable|no liability|disclaims\b/i.test(c.text))
        .map((c) => ({
          ruleId: "registers.cuec_is_a_disclaimer",
          kind: "registers" as const, severity: "medium" as const,
          title: `${c.ref} reads as a liability disclaimer rather than a control`,
          detail:
            "A complementary user entity control tells the customer what to do. Contractual limitations of " +
            "liability belong in the contract, and an auditor will ask you to rewrite this.",
          left: { label: c.ref, where: "cuecs", quote: c.text.slice(0, 240) },
          fingerprint: fp("registers.cuec_is_a_disclaimer", c.id),
        })),
  },
  {
    id: "period.incident_statement_missing",
    label: "Type 2 with nothing said about incidents",
    kind: "period",
    run: (ctx) => {
      if (ctx.project.reportType !== "type2") return [];
      const s = sectionByKey(ctx, "incidents");
      if (!s || s.focus === "excluded") return [];
      const body = plain(s.contentMd);
      if (words(body) > 15) return [];
      return [{
        ruleId: "period.incident_statement_missing",
        kind: "period" as const, severity: "high" as const,
        title: "The incidents section is empty",
        detail:
          ctx.incidents.length
            ? `${ctx.incidents.length} incidents are logged for this period. Generate the section from the log.`
            : "If there were no incidents to disclose, say so in a sentence. Silence is read as an omission, " +
              "a clear statement is not.",
        left: { label: "Incidents section", where: "s/incidents" },
        fingerprint: fp("period.incident_statement_missing"),
      }];
    },
  },
  {
    id: "period.entry_outside_period",
    label: "A logged event falls outside the report period",
    kind: "period",
    run: (ctx) => {
      const { periodStart, periodEnd } = ctx.project;
      if (!periodStart || !periodEnd) return [];
      const out: FindingDraft[] = [];
      const check = (kind: "incident" | "change", id: string, title: string, on: string, where: string) => {
        if (on >= periodStart && on <= periodEnd) return;
        out.push({
          ruleId: "period.entry_outside_period",
          kind: "period", severity: "medium",
          title: `${kind === "incident" ? "Incident" : "Change"} "${title}" is dated ${on}, outside the report period`,
          detail: `The period runs ${periodStart} to ${periodEnd}. Either the date is wrong or the entry belongs to another report.`,
          left: { label: kind === "incident" ? "Incident log" : "Change log", where },
          fingerprint: fp("period.entry_outside_period", kind, id),
        });
      };
      for (const i of ctx.incidents) check("incident", i.id, i.title, i.occurredOn, "log");
      for (const c of ctx.changes) check("change", c.id, c.title, c.occurredOn, "log");
      return out;
    },
  },
  {
    id: "period.significant_change_not_described",
    label: "A significant change that never made it into the text",
    kind: "period",
    run: (ctx) => {
      if (ctx.project.reportType !== "type2") return [];
      const s = sectionByKey(ctx, "changes");
      const body = plain(s?.contentMd ?? "").toLowerCase();
      return ctx.changes
        .filter((c) => c.significant)
        .filter((c) => !body.includes(c.title.toLowerCase().slice(0, 30)))
        .map((c) => ({
          ruleId: "period.significant_change_not_described",
          kind: "period" as const, severity: "medium" as const,
          title: `"${c.title}" is marked significant but does not appear in the changes section`,
          detail: "Regenerate the section from the change log, or explain why this change did not need disclosing.",
          left: { label: "Change log", where: "log" },
          right: { label: "Changes section", where: "s/changes" },
          fingerprint: fp("period.significant_change_not_described", c.id),
        }));
    },
  },
  {
    id: "scope.criteria_cited_not_in_scope",
    label: "The text cites a criterion outside the report's categories",
    kind: "scope",
    run: (ctx) => {
      const applicable = new Set(ctx.applicableCriteria);
      const cited = extractCriteria(plain(descriptionText(ctx)));
      return cited.filter((id) => !applicable.has(id)).map((id) => ({
        ruleId: "scope.criteria_cited_not_in_scope",
        kind: "scope" as const, severity: "medium" as const,
        title: `The description cites ${id}, which is outside this report's categories`,
        detail:
          `This report covers ${ctx.project.tscCategories.join(", ")}. Add the category on the Scope screen, ` +
          `or remove the reference.`,
        left: { label: "Description", where: "outline" },
        fingerprint: fp("scope.criteria_cited_not_in_scope", id),
      }));
    },
  },
];

function label(method: string) {
  return method === "carve_out" ? "carve-out" : method === "inclusive" ? "inclusive" : method;
}
