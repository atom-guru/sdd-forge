/**
 * Comparing the description against everything else you have: the control
 * matrix, your policies, the assertion, and last year's description.
 *
 * The method is the same each time. Break both sides into sentences, find the
 * pairs that are plainly about the same thing, and report the pairs that
 * disagree on a frequency, a number, or a yes/no. It finds real contradictions
 * and it can always show you both halves, which is what makes it usable.
 */
import { detectSubserviceMethod, findDates, normaliseDate, sentences } from "@/lib/parse/doc";
import { frequencyConflict, frequencyIn, hasNegation, plain, quantities, tokens } from "../text";
import type { CheckContext, FindingDraft, Rule } from "../types";

const fp = (...parts: (string | number | undefined | null)[]) => parts.filter(Boolean).join("|");

export type Piece = { text: string; label: string; where: string };

export /** Eight words. Below that it is a heading or a fragment, not a statement. */
const MIN_WORDS_TO_COMPARE = 8;

const longEnough = (t: string) => t.trim().split(/\s+/).length >= MIN_WORDS_TO_COMPARE;

export function descriptionPieces(ctx: CheckContext): Piece[] {
  const out: Piece[] = [];
  for (const s of ctx.sections) {
    if (s.focus === "excluded") continue;
    for (const t of sentences(plain(s.contentMd))) {
      // "**Security of user entity data.**" survives markdown stripping as a
      // short sentence and then contradicts everything it resembles.
      if (!longEnough(t)) continue;
      out.push({ text: t, label: s.title, where: `s/${s.key}` });
    }
  }
  return out.slice(0, 1200);
}

/**
 * Tokenising is the expensive part, so each sentence is tokenised exactly once
 * and the set is carried through both the candidate search and the comparison.
 * Doing it inside the comparison made a scan of five public pages take minutes.
 */
type Prepared = { piece: Piece; tokens: Set<string> };

const prepare = (pieces: Piece[]): Prepared[] =>
  pieces.map((piece) => ({ piece, tokens: new Set(tokens(piece.text)) }));

function overlapOf(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const t of small) if (large.has(t)) shared++;
  return shared / small.size;
}

/** Only compare sentences that share uncommon words, or this is quadratic for nothing. */
function candidatePairs(left: Prepared[], right: Prepared[], minShared = 3) {
  const index = new Map<string, number[]>();
  right.forEach((p, i) => {
    for (const t of p.tokens) {
      const list = index.get(t) ?? [];
      // A word in half the corpus tells us nothing about subject.
      if (list.length < 60) { list.push(i); index.set(t, list); }
    }
  });
  const pairs: [Prepared, Prepared][] = [];
  for (const lp of left) {
    const hits = new Map<number, number>();
    for (const t of lp.tokens) {
      for (const ri of index.get(t) ?? []) hits.set(ri, (hits.get(ri) ?? 0) + 1);
    }
    for (const [ri, n] of hits) {
      if (n < minShared) continue;
      pairs.push([lp, right[ri]]);
      if (pairs.length >= 6000) return pairs;
    }
  }
  return pairs;
}

export function comparePieces(
  leftPieces: Piece[], rightPieces: Piece[], ruleId: string, sourceLabel: string,
): FindingDraft[] {
  const out: FindingDraft[] = [];
  const seen = new Set<string>();
  const usable = (ps: Piece[]) => ps.filter((p) => longEnough(p.text));

  const pairs = [...candidatePairs(prepare(usable(leftPieces)), prepare(usable(rightPieces)))]
    .map(([la, rb]) => ({ la, rb, sim: overlapOf(la.tokens, rb.tokens) }))
    .filter((p) => p.sim >= 0.4);

  // One sentence is compared against every control, and controls share
  // vocabulary. "The board receives its security and availability report each
  // quarter" matched a control about setting security and availability
  // objectives for the year, and the differing cadence was reported as a
  // contradiction — two different activities wearing the same words.
  const byLeft = new Map<unknown, typeof pairs>();
  for (const p of pairs) {
    const list = byLeft.get(p.la) ?? [];
    list.push(p);
    byLeft.set(p.la, list);
  }

  for (const { la, rb, sim } of pairs) {
    const a = la.piece, b = rb.piece;

    const freq = frequencyConflict(a.text, b.text);
    if (freq) {
      // If the description agrees about this activity with a control that matches
      // it at least as well, the disagreement is with something else. Say nothing
      // rather than send somebody to reconcile two unrelated lines.
      const agreesElsewhere = (byLeft.get(la) ?? []).some((o) =>
        o.rb !== rb && o.sim >= sim &&
        frequencyIn(o.rb.piece.text) && !frequencyConflict(a.text, o.rb.piece.text));
      if (agreesElsewhere) continue;
      const key = fp(ruleId, "freq", a.where, freq.a, freq.b);
      if (!seen.has(key)) {
        seen.add(key);
        out.push({
          ruleId, kind: "contradiction", severity: "high",
          title: `The description says "${freq.a}" where ${sourceLabel} says "${freq.b}"`,
          detail:
            "Two documents state different frequencies for what looks like the same activity. Whichever is " +
            "right, your auditor will sample against one of them.",
          left: { label: `Description — ${a.label}`, where: a.where, quote: a.text.slice(0, 300) },
          right: { label: b.label, where: b.where, quote: b.text.slice(0, 300) },
          fingerprint: key,
        });
      }
      continue;
    }

    if (sim >= 0.5) {
      // Compare by unit, as sets. A sentence naming an RTO of 4 hours and an
      // RPO of 1 hour does not contradict a policy naming an RTO of 4 hours —
      // the units only disagree when they share no value at all.
      const byUnit = (qs: ReturnType<typeof quantities>) => {
        const m = new Map<string, { values: Set<number>; raw: Map<number, string> }>();
        for (const q of qs) {
          const entry = m.get(q.unit) ?? { values: new Set<number>(), raw: new Map<number, string>() };
          entry.values.add(q.value);
          entry.raw.set(q.value, q.raw);
          m.set(q.unit, entry);
        }
        return m;
      };
      const ua = byUnit(quantities(a.text)), ub = byUnit(quantities(b.text));
      for (const [unit, left] of ua) {
        const right = ub.get(unit);
        if (!right) continue;
        if ([...left.values].some((v) => right.values.has(v))) continue;
        // Name every value on each side. A sentence often carries two, and
        // picking one arbitrarily makes the finding read as the wrong pair.
        const list = (e: { values: Set<number>; raw: Map<number, string> }) =>
          [...e.values].sort((m, n) => m - n).map((v) => e.raw.get(v)!).join(" and ");
        const x = { raw: list(left) };
        const y = { raw: list(right) };
        const key = fp(ruleId, "qty", a.where, x.raw, y.raw);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          ruleId, kind: "contradiction", severity: "high",
          title: `The description says ${x.raw} where ${sourceLabel} says ${y.raw}`,
          detail: "The same measure is stated two different ways. Retention, password and recovery numbers are the usual culprits.",
          left: { label: `Description — ${a.label}`, where: a.where, quote: a.text.slice(0, 300) },
          right: { label: b.label, where: b.where, quote: b.text.slice(0, 300) },
          fingerprint: key,
        });
        break;
      }
    }

    if (sim >= 0.62 && hasNegation(a.text) !== hasNegation(b.text)) {
      const key = fp(ruleId, "neg", a.where, b.text.slice(0, 40));
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        ruleId, kind: "contradiction", severity: "medium",
        title: `The description and ${sourceLabel} appear to say opposite things`,
        detail:
          "These two sentences are about the same subject, but one of them is a negative. Read both — this is " +
          "often a policy that forbids what the description says is permitted, or the reverse.",
        left: { label: `Description — ${a.label}`, where: a.where, quote: a.text.slice(0, 300) },
        right: { label: b.label, where: b.where, quote: b.text.slice(0, 300) },
        fingerprint: key,
      });
    }
  }
  return out.slice(0, 120);
}

export const documentRules: Rule[] = [
  {
    id: "matrix.contradiction",
    label: "The description disagrees with the control matrix",
    kind: "contradiction",
    needs: ["controls"],
    run: (ctx) => {
      if (!ctx.controls.length) return [];
      const right: Piece[] = ctx.controls.flatMap((c) =>
        sentences(c.description).map((t) => ({
          text: `${t}${c.frequency ? ` (matrix frequency: ${c.frequency})` : ""}`,
          label: `Control ${c.ref}`,
          where: "controls",
        })));
      return comparePieces(descriptionPieces(ctx), right, "matrix.contradiction", "the control matrix");
    },
  },
  {
    id: "matrix.frequency_field_conflict",
    label: "The matrix frequency column disagrees with the control's own wording",
    kind: "contradiction",
    needs: ["controls"],
    run: (ctx) =>
      ctx.controls.flatMap((c) => {
        if (!c.frequency) return [];
        const stated = frequencyConflict(`at ${c.frequency}`, c.description);
        if (!stated) return [];
        return [{
          ruleId: "matrix.frequency_field_conflict",
          kind: "contradiction" as const, severity: "medium" as const,
          title: `Control ${c.ref} is logged as ${c.frequency} but its wording says "${stated.b}"`,
          detail: "The frequency column and the control description disagree inside the matrix itself.",
          left: { label: `Control ${c.ref}`, where: "controls", quote: c.description.slice(0, 300) },
          fingerprint: fp("matrix.frequency_field_conflict", c.ref),
        }];
      }),
  },
  {
    id: "policy.contradiction",
    label: "The description disagrees with an uploaded policy",
    kind: "contradiction",
    needs: ["policies"],
    run: (ctx) => {
      const out: FindingDraft[] = [];
      for (const doc of ctx.documents.filter((d) => d.docType === "policy" && d.text)) {
        const right: Piece[] = sentences(doc.text!).slice(0, 1500)
          .map((t) => ({ text: t, label: doc.name, where: `documents/${doc.id}` }));
        out.push(...comparePieces(descriptionPieces(ctx), right, "policy.contradiction", doc.name));
      }
      return out;
    },
  },
  {
    id: "assertion.scope_mismatch",
    label: "The assertion does not match the description",
    kind: "scope",
    needs: ["assertion"],
    run: (ctx) => {
      const assertionDoc = ctx.documents.find((d) => d.docType === "assertion" && d.text);
      const assertionSection = ctx.sections.find((s) => s.key === "assertion");
      const text = assertionDoc?.text ?? plain(assertionSection?.contentMd ?? "");
      const source = assertionDoc ? assertionDoc.name : "the assertion section";
      const where = assertionDoc ? `documents/${assertionDoc.id}` : "s/assertion";
      if (!text || text.trim().length < 80) return [];
      const out: FindingDraft[] = [];

      const legal = (ctx.project.legalEntityName ?? "").trim();
      if (legal.length > 3 && !text.toLowerCase().includes(legal.toLowerCase())) {
        out.push({
          ruleId: "assertion.scope_mismatch",
          kind: "scope", severity: "high",
          title: `The assertion does not name "${legal}"`,
          detail: "Management asserts about a named legal entity. The name in the assertion and the description must match exactly.",
          left: { label: source, where },
          right: { label: "Project scope", where: "scope" },
          fingerprint: fp("assertion.scope_mismatch", "entity"),
        });
      }

      const method = detectSubserviceMethod(text);
      if (method && method !== ctx.project.subserviceMethod) {
        out.push({
          ruleId: "assertion.scope_mismatch",
          kind: "scope", severity: "high",
          title: `The assertion reads as ${method === "carve_out" ? "carve-out" : "inclusive"}, the project is set to the other`,
          detail: "The method must be identical in the assertion, the description and the report.",
          left: { label: source, where },
          right: { label: "Project scope", where: "scope" },
          fingerprint: fp("assertion.scope_mismatch", "method"),
        });
      }

      const { periodStart, periodEnd, reportType } = ctx.project;
      if (reportType === "type2" && periodStart && periodEnd) {
        const found = findDates(text).map(normaliseDate).filter(Boolean) as string[];
        if (found.length && !(found.includes(periodStart) && found.includes(periodEnd))) {
          out.push({
            ruleId: "assertion.scope_mismatch",
            kind: "scope", severity: "high",
            title: "The assertion's dates do not match the report period",
            detail:
              `The project period is ${periodStart} to ${periodEnd}. The dates found in the assertion were ` +
              `${found.slice(0, 6).join(", ")}. A period that differs by even a day makes the assertion wrong.`,
            left: { label: source, where },
            right: { label: "Project scope", where: "scope" },
            fingerprint: fp("assertion.scope_mismatch", "period", periodStart, periodEnd),
          });
        }
      }
      return out;
    },
  },
  {
    id: "prior.topic_dropped",
    label: "Something last year's description covered and this one does not",
    kind: "completeness",
    needs: ["prior"],
    run: (ctx) => {
      const prior = ctx.documents.find((d) => d.docType === "prior_sdd" && d.text);
      if (!prior?.text) return [];
      const current = new Set(tokens(plain(ctx.sections.map((s) => s.contentMd).join(" "))));
      const priorTerms = new Map<string, number>();
      for (const t of tokens(prior.text)) priorTerms.set(t, (priorTerms.get(t) ?? 0) + 1);
      const dropped = [...priorTerms.entries()]
        .filter(([t, n]) => n >= 4 && t.length > 4 && !current.has(t))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([t]) => t);
      if (dropped.length < 3) return [];
      return [{
        ruleId: "prior.topic_dropped",
        kind: "completeness" as const, severity: "info" as const,
        title: "Subjects last year's description discussed that this draft does not mention",
        detail:
          `${dropped.join(", ")}. Some of these will be deliberate — a system retired, a vendor dropped. ` +
          `Anything that is still true belongs in this year's description, and anything that changed belongs ` +
          `in the changes section.`,
        left: { label: prior.name, where: `documents/${prior.id}` },
        right: { label: "This description", where: "outline" },
        fingerprint: fp("prior.topic_dropped", dropped.slice(0, 5).join(",")),
      }];
    },
  },
];
