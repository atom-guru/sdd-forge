/**
 * Turning the registers into prose, and the whole thing into a snapshot.
 *
 * Sections marked `generatedFrom` are written from structured data rather than
 * typed by hand, so the vendor register and the subservice section cannot drift
 * apart. Generating overwrites the section, which is the point — if you want to
 * add narrative around it, put the narrative in the section above.
 */
import { createHash } from "node:crypto";
import { CRITERIA_BY_ID, compareCriteria } from "./criteria";
import { SECTIONS } from "./profiles";
import type { CheckContext } from "./checks/types";

const method = (m: string) => (m === "carve_out" ? "carve-out" : m === "inclusive" ? "inclusive" : m);

export function generateSection(key: string, ctx: CheckContext): string {
  switch (key) {
    case "subservice": return genSubservice(ctx);
    case "csoc": return genCsoc(ctx);
    case "cuec": return genCuecs(ctx);
    case "incidents": return genIncidents(ctx);
    case "changes": return genChanges(ctx);
    case "criteria_na": return genCriteriaNa(ctx);
    case "control_activities": return genControlActivities(ctx);
    default: throw new Error(`"${key}" is written by hand, not generated.`);
  }
}

export const GENERATED_KEYS = SECTIONS.filter((s) => s.generatedFrom).map((s) => s.key);

function genSubservice(ctx: CheckContext) {
  const subs = ctx.vendors.filter((v) => v.method !== "vendor_only");
  if (!subs.length) {
    return "The Company does not use subservice organisations to provide the services covered by this report.";
  }
  const carve = subs.filter((v) => v.method === "carve_out");
  const incl = subs.filter((v) => v.method === "inclusive");

  const lines: string[] = [];
  lines.push(
    `The Company uses subservice organisations to deliver the services described in this report. ` +
    (carve.length && incl.length
      ? `${carve.length} are presented using the carve-out method and ${incl.length} using the inclusive method, as set out below.`
      : carve.length
        ? `These are presented using the carve-out method. The description does not include the controls operated by these organisations, and the applicable trust services criteria can be met only if those controls, together with the Company's own, are suitably designed and operating effectively.`
        : `These are presented using the inclusive method, and the controls operated by these organisations are included in the description and in the scope of the examination.`),
  );
  lines.push("");
  lines.push("| Subservice organisation | Services provided | Method | Criteria relied on |");
  lines.push("| --- | --- | --- | --- |");
  for (const v of subs) {
    lines.push(
      `| ${v.name} | ${clean(v.servicesProvided) || "—"} | ${method(v.method)} | ` +
      `${(v.criteriaRelied ?? []).sort(compareCriteria).join(", ") || "—"} |`,
    );
  }
  const reviewed = subs.filter((v) => v.reportObtained);
  if (reviewed.length) {
    lines.push("");
    lines.push("The Company obtains and reviews assurance reports over these organisations:");
    lines.push("");
    for (const v of reviewed) lines.push(`- **${v.name}** — ${clean(v.reportObtained)}`);
  }
  return lines.join("\n");
}

function genCsoc(ctx: CheckContext) {
  const carve = ctx.vendors.filter((v) => v.method === "carve_out" && (v.csocs ?? []).length);
  if (!ctx.vendors.some((v) => v.method === "carve_out")) {
    return "No subservice organisations are presented using the carve-out method, so there are no complementary subservice organisation controls.";
  }
  if (!carve.length) {
    return "_No complementary subservice organisation controls have been recorded yet. Every carved-out provider needs them._";
  }
  const lines = [
    "The description does not include the controls operated by the subservice organisations listed above. " +
    "The Company's controls were designed on the assumption that those organisations operate the controls " +
    "set out below. Those controls, together with the Company's, are necessary to meet the applicable " +
    "trust services criteria.",
    "",
    "| Subservice organisation | Control the Company assumes is operating | Criteria affected |",
    "| --- | --- | --- |",
  ];
  for (const v of carve) {
    for (const c of v.csocs) {
      lines.push(`| ${v.name} | ${clean(c.text)} | ${(c.criteria ?? []).sort(compareCriteria).join(", ") || "—"} |`);
    }
  }
  return lines.join("\n");
}

function genCuecs(ctx: CheckContext) {
  if (!ctx.cuecs.length) {
    return "_No complementary user entity controls have been recorded yet._";
  }
  const lines = [
    "The Company's controls were designed on the assumption that user entities operate the controls set out " +
    "below. The list does not cover every control a user entity should operate — it covers those the Company " +
    "relied on when designing its own.",
    "",
    "| Ref | Control the user entity is expected to operate | Criteria affected |",
    "| --- | --- | --- |",
  ];
  for (const c of [...ctx.cuecs].sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }))) {
    lines.push(`| ${c.ref} | ${clean(c.text)} | ${(c.criteria ?? []).sort(compareCriteria).join(", ") || "—"} |`);
  }
  return lines.join("\n");
}

function genIncidents(ctx: CheckContext) {
  const disclose = ctx.incidents.filter((i) => i.discloseInDescription);
  if (!disclose.length) {
    return (
      "No system incidents occurred during the period that were the result of controls that were not suitably " +
      "designed or operating effectively, or that otherwise resulted in the Company failing to meet its " +
      "principal service commitments and system requirements."
    );
  }
  const lines = ["The following system incidents occurred during the period.", ""];
  for (const i of [...disclose].sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))) {
    lines.push(`**${i.title}** — ${i.occurredOn}`);
    lines.push("");
    if (i.description) lines.push(clean(i.description));
    if (i.impact) lines.push(`Effect on service commitments: ${clean(i.impact)}`);
    lines.push(
      i.disclosedToUserEntities
        ? "Affected user entities were notified."
        : "The incident did not meet the threshold for notifying user entities.",
    );
    if (i.correctiveActions) lines.push(`Action taken: ${clean(i.correctiveActions)}`);
    if (i.resolvedOn) lines.push(`Resolved ${i.resolvedOn}.`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

function genChanges(ctx: CheckContext) {
  const sig = ctx.changes.filter((c) => c.significant);
  if (!sig.length) {
    return "There were no significant changes to the system during the period.";
  }
  const lines = ["The following significant changes were made to the system during the period.", ""];
  for (const c of [...sig].sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))) {
    lines.push(`**${c.title}** — ${c.occurredOn}`);
    lines.push("");
    if (c.description) lines.push(clean(c.description));
    if (c.impact) lines.push(`Effect on the system and its controls: ${clean(c.impact)}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

function genCriteriaNa(ctx: CheckContext) {
  const excluded = ctx.scope.filter((s) => !s.applicable);
  if (!excluded.length) {
    return "Every trust services criterion applicable to the categories covered by this report is addressed by one or more controls.";
  }
  const lines = [
    "The following applicable trust services criteria are not addressed by a control, for the reasons stated.",
    "",
    "| Criterion | Subject | Why it is not addressed |",
    "| --- | --- | --- |",
  ];
  for (const s of [...excluded].sort((a, b) => compareCriteria(a.criterionId, b.criterionId))) {
    lines.push(`| ${s.criterionId} | ${CRITERIA_BY_ID.get(s.criterionId)?.label ?? "—"} | ${clean(s.naReason) || "**Reason not given**"} |`);
  }
  return lines.join("\n");
}

function genControlActivities(ctx: CheckContext) {
  if (!ctx.controls.length) {
    return "_Import your control matrix to generate this section._";
  }
  const byCriterion = new Map<string, string[]>();
  for (const c of ctx.controls) {
    for (const id of c.criteria ?? []) {
      byCriterion.set(id, [...(byCriterion.get(id) ?? []), c.ref]);
    }
  }
  const auto = ctx.controls.filter((c) => c.isAutomated === "automated").length;
  const lines = [
    `The Company operates ${ctx.controls.length} controls over the system described above. ` +
    (auto ? `${auto} are automated and the remainder depend on a person performing a procedure. ` : "") +
    `The controls and the criteria they address are set out below; the tests performed on them and the ` +
    `results of those tests appear in Section IV of this report.`,
    "",
    "| Criterion | Subject | Controls |",
    "| --- | --- | --- |",
  ];
  for (const id of ctx.applicableCriteria) {
    const refs = (byCriterion.get(id) ?? []).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const na = ctx.scope.find((s) => s.criterionId === id && !s.applicable);
    lines.push(
      `| ${id} | ${CRITERIA_BY_ID.get(id)?.label ?? "—"} | ` +
      `${refs.length ? refs.join(", ") : na ? "_Not applicable — see below_" : "**None mapped**"} |`,
    );
  }
  return lines.join("\n");
}

const clean = (s: string | null | undefined) =>
  (s ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();

/** The snapshot a version is taken of, and the hash a sign-off is against. */
export type Snapshot = {
  project: {
    name: string; legalEntityName: string | null; reportType: string;
    periodStart: string | null; periodEnd: string | null; asOfDate: string | null;
    tscCategories: string[]; subserviceMethod: string;
  };
  sections: { key: string; title: string; focus: string; contentMd: string }[];
  registers: { vendors: number; cuecs: number; controls: number; incidents: number; changes: number };
  generatedAt: string;
};

export function buildSnapshot(ctx: CheckContext): Snapshot {
  return {
    project: {
      name: ctx.project.name,
      legalEntityName: ctx.project.legalEntityName,
      reportType: ctx.project.reportType,
      periodStart: ctx.project.periodStart,
      periodEnd: ctx.project.periodEnd,
      asOfDate: ctx.project.asOfDate,
      tscCategories: ctx.project.tscCategories,
      subserviceMethod: ctx.project.subserviceMethod,
    },
    sections: [...ctx.sections]
      .filter((s) => s.focus !== "excluded")
      .sort((a, b) => a.position - b.position)
      .map((s) => ({ key: s.key, title: s.title, focus: s.focus, contentMd: s.contentMd })),
    registers: {
      vendors: ctx.vendors.length, cuecs: ctx.cuecs.length, controls: ctx.controls.length,
      incidents: ctx.incidents.length, changes: ctx.changes.length,
    },
    generatedAt: new Date().toISOString(),
  };
}

/** Stable across key order, because a sign-off must mean the same bytes. */
export function hashSnapshot(snap: Snapshot) {
  const canonical = JSON.stringify({
    project: snap.project,
    sections: snap.sections.map((s) => [s.key, s.title, s.contentMd]),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export function snapshotToMarkdown(snap: Snapshot) {
  const p = snap.project;
  const period = p.reportType === "type2"
    ? `for the period ${p.periodStart} to ${p.periodEnd}`
    : `as at ${p.asOfDate}`;
  const head = [
    `# ${p.legalEntityName ?? p.name}`,
    "",
    `## Description of the System ${period}`,
    "",
    `Trust services categories: ${p.tscCategories.join(", ")}. ` +
    `Subservice organisations are presented using the ${method(p.subserviceMethod)} method.`,
    "",
  ];
  const body = snap.sections.map((s) => `## ${s.title}\n\n${s.contentMd.trim() || "_Not yet written._"}`);
  return [...head, ...body].join("\n\n");
}
