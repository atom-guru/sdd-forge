/**
 * Rules about how it is written.
 *
 * These are the comments a service auditor sends back on the first read, and
 * they are the cheapest ones to fix before anybody else sees the draft.
 */
import { FOCUS_WORDS, SECTIONS } from "@/lib/profiles";
import { plain, words } from "../text";
import type { FindingDraft, Rule } from "../types";

const fp = (...parts: (string | number | undefined | null)[]) => parts.filter(Boolean).join("|");

type Pattern = { re: RegExp; why: string; severity: FindingDraft["severity"] };

const ABSOLUTE: Pattern[] = [
  { re: /\bensur(e|es|ed|ing)\b/gi,
    why: "\"Ensure\" claims a guarantee no control can give. Say what the control does — 'requires', 'restricts', 'reviews'.",
    severity: "medium" },
  { re: /\bguarantee(s|d)?\b/gi,
    why: "A guarantee is a promise your auditor cannot test. State the commitment and the control instead.",
    severity: "high" },
  { re: /\b(100%|fully secure|completely secure|unhackable|impenetrable|bank[- ]grade|military[- ]grade)\b/gi,
    why: "Absolute security claims do not survive review and can be held against you commercially.",
    severity: "high" },
  { re: /\b(all times|at all times|never fails|zero downtime|no downtime)\b/gi,
    why: "An absolute availability claim will be tested against your incident log.",
    severity: "medium" },
  { re: /\b(fully compliant|100% compliant|certified secure)\b/gi,
    why: "Compliance is a point-in-time opinion by someone else, not a property you can assert about yourself.",
    severity: "high" },
];

const FORWARD_LOOKING: Pattern[] = [
  { re: /\b(will be implemented|will implement|plans to|planned for|intends to|is in the process of|roadmap|by the end of the year|coming soon|in progress)\b/gi,
    why: "A description says what the system does, not what it will do. Anything not yet operating during the period must come out.",
    severity: "high" },
  { re: /\b(currently being|being rolled out|pilot(ing)?|beta)\b/gi,
    why: "Partial deployment needs to be stated precisely, or removed. 'Being rolled out' tells a reader nothing testable.",
    severity: "medium" },
];

const MARKETING: Pattern[] = [
  { re: /\b(best[- ]in[- ]class|world[- ]class|industry[- ]leading|cutting[- ]edge|state[- ]of[- ]the[- ]art|seamless(ly)?|frictionless|game[- ]changing|robust and scalable|enterprise[- ]grade)\b/gi,
    why: "Marketing language. A description is a factual document; this is the first thing a reviewer strikes out.",
    severity: "low" },
];

const VAGUE: Pattern[] = [
  { re: /\b(regularly|periodically|from time to time|as needed|as appropriate|as necessary|timely|on a regular basis|frequently)\b/gi,
    why: "Vague frequency. Your auditor has to pick a sample, so give a real one — monthly, quarterly, at least annually.",
    severity: "medium" },
  { re: /\b(various|several|numerous|a number of|certain)\s+(tools|systems|vendors|controls|providers)\b/gi,
    why: "Name them. A reader cannot assess a dependency that is not identified.",
    severity: "low" },
];

/** Sections written from a register: their length is the register's, not the author's. */
const GENERATED = new Set(SECTIONS.filter((s) => s.generatedFrom).map((s) => s.key));

const PLACEHOLDER: Pattern[] = [
  { re: /\b(TODO|TBD|TBC|XXX|FIXME|\[insert[^\]]*\]|\[company name\]|lorem ipsum|<[^>]*placeholder[^>]*>)/gi,
    why: "A placeholder left in the text.",
    severity: "high" },
];

function scan(ctx: Parameters<Rule["run"]>[0], groups: Pattern[], ruleId: string,
              kind: FindingDraft["kind"], titleFor: (hit: string) => string): FindingDraft[] {
  const out: FindingDraft[] = [];
  const seen = new Set<string>();
  for (const section of ctx.sections) {
    if (section.focus === "excluded") continue;
    const body = plain(section.contentMd);
    if (!body) continue;
    for (const pattern of groups) {
      pattern.re.lastIndex = 0;
      for (const m of body.matchAll(pattern.re)) {
        const hit = m[0].toLowerCase();
        const key = `${section.key}:${hit}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const at = m.index ?? 0;
        out.push({
          ruleId, kind, severity: pattern.severity,
          title: titleFor(m[0]),
          detail: pattern.why,
          left: {
            label: section.title,
            where: `s/${section.key}`,
            quote: body.slice(Math.max(0, at - 70), at + 150).trim(),
          },
          fingerprint: fp(ruleId, section.key, hit),
        });
      }
    }
  }
  return out;
}

export const languageRules: Rule[] = [
  {
    id: "language.absolute_claim", label: "Absolute or unqualified claim", kind: "language",
    run: (ctx) => scan(ctx, ABSOLUTE, "language.absolute_claim", "language",
      (hit) => `"${hit}" claims more than a control can deliver`),
  },
  {
    id: "language.forward_looking", label: "Something that has not happened yet", kind: "language",
    run: (ctx) => scan(ctx, FORWARD_LOOKING, "language.forward_looking", "language",
      (hit) => `"${hit}" describes the future, not the period`),
  },
  {
    id: "language.marketing", label: "Marketing language", kind: "language",
    run: (ctx) => scan(ctx, MARKETING, "language.marketing", "language",
      (hit) => `"${hit}" is sales copy`),
  },
  {
    id: "language.vague_frequency", label: "Vague frequency or unnamed system", kind: "language",
    run: (ctx) => scan(ctx, VAGUE, "language.vague_frequency", "language",
      (hit) => `"${hit}" is too vague to test`),
  },
  {
    id: "completeness.placeholder", label: "Placeholder text", kind: "completeness",
    run: (ctx) => scan(ctx, PLACEHOLDER, "completeness.placeholder", "completeness",
      (hit) => `"${hit}" is still in the document`),
  },
  {
    id: "language.person_inconsistent",
    label: "First person and third person mixed",
    kind: "language",
    run: (ctx) => {
      const out: FindingDraft[] = [];
      for (const s of ctx.sections) {
        if (s.focus === "excluded") continue;
        // Management's assertion is written in the first person on purpose —
        // it is management speaking, not a description of them.
        if (s.key === "assertion") continue;
        const body = plain(s.contentMd);
        if (words(body) < 60) continue;
        // Not \b: that matches the "us" in us-east-1 and us-west-2, and then
        // reports every infrastructure section as writing in the first person.
        const first = (body.match(/(?<![\w-])(we|our|us)(?![\w-])/gi) ?? []).length;
        const third = (body.match(/\b(the company|the organisation|the organization|management)\b/gi) ?? []).length;
        if (first >= 3 && third >= 3) {
          out.push({
            ruleId: "language.person_inconsistent",
            kind: "language", severity: "low",
            title: `${s.title} switches between "we" and "the Company"`,
            detail:
              "Pick one and hold it across the whole description. Most descriptions use the third person, " +
              "because the assertion is made by management about the company.",
            left: { label: s.title, where: `s/${s.key}` },
            fingerprint: fp("language.person_inconsistent", s.key),
          });
        }
      }
      return out;
    },
  },
  {
    id: "completeness.section_empty",
    label: "A section with nothing in it",
    kind: "completeness",
    run: (ctx) =>
      ctx.sections
        .filter((s) => s.focus !== "excluded" && words(plain(s.contentMd)) < 15)
        .map((s) => ({
          ruleId: "completeness.section_empty",
          kind: "completeness" as const,
          severity: (s.focus === "deep" ? "high" : s.focus === "standard" ? "medium" : "low") as FindingDraft["severity"],
          title: `${s.title} is empty`,
          detail: `Set to ${s.focus} depth, so a reader will expect roughly ${FOCUS_WORDS[s.focus as keyof typeof FOCUS_WORDS]} words. ` +
            `If the topic genuinely does not apply, set the section to "Not included" rather than leaving it blank.`,
          left: { label: s.title, where: `s/${s.key}` },
          fingerprint: fp("completeness.section_empty", s.key),
        })),
  },
  {
    id: "completeness.thin_for_focus",
    label: "Much shorter than the depth you chose",
    kind: "completeness",
    run: (ctx) =>
      ctx.sections
        .filter((s) => {
          if (s.focus === "excluded") return false;
          // A table of eight user entity controls is finished at 300 words and
          // will never reach 900. Measuring it against the target only teaches
          // people to ignore the warning.
          if (GENERATED.has(s.key)) return false;
          const n = words(plain(s.contentMd));
          const target = s.wordTarget ?? FOCUS_WORDS[s.focus as keyof typeof FOCUS_WORDS];
          return n >= 15 && target > 0 && n < target * 0.4;
        })
        .map((s) => ({
          ruleId: "completeness.thin_for_focus",
          kind: "completeness" as const, severity: "low" as const,
          title: `${s.title} is much shorter than its ${s.focus} depth suggests`,
          detail:
            `${words(plain(s.contentMd))} words against a target of about ` +
            `${s.wordTarget ?? FOCUS_WORDS[s.focus as keyof typeof FOCUS_WORDS]}. Either add the detail, or lower the depth so ` +
            `the document is honest about where the depth is.`,
          left: { label: s.title, where: `s/${s.key}` },
          fingerprint: fp("completeness.thin_for_focus", s.key),
        })),
  },
  {
    id: "hygiene.internal_detail",
    label: "Something that should not leave the building",
    kind: "hygiene",
    run: (ctx) => {
      const patterns: { re: RegExp; what: string; severity: FindingDraft["severity"] }[] = [
        { re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g,
          what: "an internal IP address", severity: "medium" },
        { re: /\bAKIA[0-9A-Z]{16}\b/g, what: "what looks like an AWS access key", severity: "high" },
        { re: /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g, what: "what looks like an API key", severity: "high" },
        { re: /\bghp_[A-Za-z0-9]{20,}\b/g, what: "what looks like a GitHub token", severity: "high" },
        { re: /\b[\w.-]+\.(?:internal|local|corp|lan)\b/g, what: "an internal hostname", severity: "low" },
        { re: /\bpassword\s+(?:is|=|:)\s*\S+/gi, what: "a password written out", severity: "high" },
      ];
      const out: FindingDraft[] = [];
      const seen = new Set<string>();
      for (const s of ctx.sections) {
        if (s.focus === "excluded") continue;
        const body = plain(s.contentMd);
        for (const p of patterns) {
          for (const m of body.matchAll(p.re)) {
            const key = `${s.key}:${m[0]}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({
              ruleId: "hygiene.internal_detail",
              kind: "hygiene", severity: p.severity,
              title: `${s.title} contains ${p.what}`,
              detail:
                "This document is distributed to customers and prospects, often without restriction. " +
                "Anything here should be safe to read outside the company.",
              left: { label: s.title, where: `s/${s.key}`, quote: m[0].slice(0, 80) },
              fingerprint: fp("hygiene.internal_detail", s.key, m[0].slice(0, 40)),
            });
          }
        }
      }
      return out;
    },
  },
];
