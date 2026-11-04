/**
 * The text work the rules lean on: what a sentence is about, whether two
 * sentences are about the same thing, and whether they disagree.
 *
 * None of this is clever. It is deliberately explainable, because a finding a
 * person cannot check is a finding they will learn to ignore.
 */

const STOP = new Set(`
a an the and or but if then than that this these those of to in on at by for with from as is are was
were be been being has have had do does did will would shall should may might must can could not no
nor its it their they them there here we our us you your company companies organisation organization
system systems service services control controls process processes procedure procedures ensure ensures
all any each such other which who whom whose when where while also into over under about per via
`.trim().split(/\s+/));

export function tokens(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

export function keyTerms(text: string, limit = 12): string[] {
  const counts = new Map<string, number>();
  for (const t of tokens(text)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, limit)
    .map(([w]) => w);
}

/** How much two pieces of text are about the same subject. 0 to 1. */
export function overlap(a: string, b: string): number {
  const sa = new Set(tokens(a));
  const sb = new Set(tokens(b));
  if (!sa.size || !sb.size) return 0;
  let shared = 0;
  for (const t of sa) if (sb.has(t)) shared++;
  return shared / Math.min(sa.size, sb.size);
}

export const FREQUENCY_WORDS: { key: string; words: string[]; rank: number }[] = [
  { key: "continuous", words: ["continuously", "continuous", "real time", "real-time"], rank: 0 },
  { key: "daily", words: ["daily", "every day", "each day"], rank: 1 },
  { key: "weekly", words: ["weekly", "every week", "each week"], rank: 2 },
  { key: "monthly", words: ["monthly", "every month", "each month"], rank: 3 },
  { key: "quarterly", words: ["quarterly", "every quarter", "each quarter"], rank: 4 },
  { key: "semiannual", words: ["semi-annually", "semi annually", "semiannually", "twice a year", "every six months", "every 6 months", "half-yearly", "half yearly", "biannually", "biannual"], rank: 5 },
  { key: "annual", words: ["annually", "annual", "yearly", "every year", "once a year"], rank: 6 },
  { key: "biennial", words: ["every two years", "biennially"], rank: 7 },
];

/**
 * Not `includes`: "half-yearly" contains "yearly", so a plain substring read it
 * as annual and then reported the control as disagreeing with its own wording.
 * The hyphen has to count as part of the word, exactly as it does for a region
 * name like us-east-1, or these lists overlap each other — "semi-annually"
 * contains "annual" too.
 */
const says = (haystack: string, word: string) =>
  new RegExp(`(?<![\\w-])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, "i")
    .test(haystack);

export function frequencyIn(text: string): { key: string; word: string } | null {
  const s = text ?? "";
  for (const f of FREQUENCY_WORDS) {
    for (const w of f.words) if (says(s, w)) return { key: f.key, word: w };
  }
  return null;
}

/**
 * Every distinct frequency a sentence mentions.
 *
 * A match sitting inside a longer one is not a second frequency: "half yearly"
 * contains the whole word "yearly", and counting both would make this look like
 * a sentence naming two cadences — which the conflict rule takes as its signal
 * to give up, quietly suppressing real disagreements.
 */
export function frequenciesIn(text: string): string[] {
  const s = text ?? "";
  const hits: { key: string; start: number; end: number }[] = [];
  for (const f of FREQUENCY_WORDS) {
    for (const w of f.words) {
      const re = new RegExp(`(?<![\\w-])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, "gi");
      for (const m of s.matchAll(re)) {
        hits.push({ key: f.key, start: m.index, end: m.index + m[0].length });
      }
    }
  }
  const kept = hits.filter((h) => !hits.some((o) =>
    o !== h && o.start <= h.start && o.end >= h.end && (o.end - o.start) > (h.end - h.start)));
  return [...new Set(kept.map((h) => h.key))];
}

/** "at least quarterly" and "quarterly" are not a contradiction; "annually" is. */
export function frequencyConflict(a: string, b: string): { a: string; b: string } | null {
  // "A penetration test once a year, scanning daily and an access review each
  // quarter" mentions three, and nothing here can tell which one the other
  // sentence is about. Reporting the first is a guess dressed as a finding.
  if (frequenciesIn(a).length > 1 || frequenciesIn(b).length > 1) return null;

  const fa = frequencyIn(a), fb = frequencyIn(b);
  if (!fa || !fb || fa.key === fb.key) return null;
  const atLeastA = /at least|no less than|minimum of/i.test(a);
  const atLeastB = /at least|no less than|minimum of/i.test(b);
  const ra = FREQUENCY_WORDS.find((f) => f.key === fa.key)!.rank;
  const rb = FREQUENCY_WORDS.find((f) => f.key === fb.key)!.rank;
  // "at least annually" is satisfied by "quarterly" — more often is not a clash.
  if (atLeastA && rb < ra) return null;
  if (atLeastB && ra < rb) return null;
  return { a: fa.word, b: fb.word };
}

/**
 * Negative polarity, which is not only the word "not".
 *
 * A restriction expressed as exclusivity is negative in the same way: "changes
 * reach production only through the pipeline" and "manual alteration is not
 * permitted" are the same statement, and reading the first as positive made the
 * pair look like a contradiction. The same went for "an engineer other than its
 * author" against "an engineer who did not write it" — agreement, reported as
 * opposition, twice over, because one side spelt the exclusion with a negation
 * and the other with a preposition.
 *
 * So exclusivity counts. The rule compares polarity between two sentences, and
 * polarity it cannot see is polarity it gets wrong.
 */
const NEGATIONS =
  /\b(not|never|no|cannot|does not|do not|is not|are not|without|prohibited|forbidden|disabled|only|solely|other than|except|restricted to|limited to)\b/i;
export const hasNegation = (s: string) => NEGATIONS.test(s);

/** Numbers with a unit, so "90 days" and "30 days" can be compared. */
export function quantities(text: string): { value: number; unit: string; raw: string }[] {
  const out: { value: number; unit: string; raw: string }[] = [];
  const re = /\b(\d{1,5})(?:\s|-)?(days?|weeks?|months?|years?|hours?|minutes?|characters?|attempts?|%)\b/gi;
  for (const m of (text ?? "").matchAll(re)) {
    out.push({ value: Number(m[1]), unit: m[2].toLowerCase().replace(/s$/, ""), raw: m[0] });
  }
  return out;
}

export function words(text: string) {
  return (text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

export function snippet(text: string, around: number, span = 180) {
  const start = Math.max(0, around - span / 2);
  return (text ?? "").slice(start, start + span).replace(/\s+/g, " ").trim();
}

/** Strip markdown so rules read prose, not syntax. */
export function plain(md: string) {
  return (md ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
