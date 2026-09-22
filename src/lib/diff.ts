/**
 * Redline between two versions.
 *
 * Paragraphs first, then words inside the paragraphs that changed. That keeps a
 * long document fast and, more importantly, keeps the output readable — a
 * word-level diff across a whole description turns into confetti.
 */
export type Token = { kind: "same" | "add" | "del"; text: string };
export type Block = { kind: "same" | "add" | "del" | "changed"; tokens: Token[] };

function lcs<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): [number, number][] {
  const n = a.length, m = b.length;
  if (!n || !m) return [];
  const table: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i][j] = eq(a[i], b[j])
        ? table[i + 1][j + 1] + 1
        : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (eq(a[i], b[j])) { pairs.push([i, j]); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

const paragraphs = (s: string) => (s ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
const wordsOf = (s: string) => (s ?? "").split(/(\s+)/).filter((w) => w !== "");
const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

export function diffWords(before: string, after: string): Token[] {
  const a = wordsOf(before), b = wordsOf(after);
  if (a.length > 4000 || b.length > 4000) {
    return [{ kind: "del", text: before }, { kind: "add", text: after }];
  }
  const pairs = lcs(a, b, (x, y) => x === y);
  const out: Token[] = [];
  let ai = 0, bi = 0;
  const push = (kind: Token["kind"], text: string) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  for (const [pa, pb] of pairs) {
    while (ai < pa) push("del", a[ai++]);
    while (bi < pb) push("add", b[bi++]);
    push("same", a[pa]); ai = pa + 1; bi = pb + 1;
  }
  while (ai < a.length) push("del", a[ai++]);
  while (bi < b.length) push("add", b[bi++]);
  return out;
}

export function diffText(before: string, after: string): Block[] {
  const a = paragraphs(before), b = paragraphs(after);
  const pairs = lcs(a, b, (x, y) => norm(x) === norm(y));
  const blocks: Block[] = [];
  let ai = 0, bi = 0;

  const flush = (dels: string[], adds: string[]) => {
    // A one-for-one replacement is a rewrite of that paragraph: show it word by word.
    if (dels.length === 1 && adds.length === 1) {
      blocks.push({ kind: "changed", tokens: diffWords(dels[0], adds[0]) });
      return;
    }
    for (const d of dels) blocks.push({ kind: "del", tokens: [{ kind: "del", text: d }] });
    for (const x of adds) blocks.push({ kind: "add", tokens: [{ kind: "add", text: x }] });
  };

  for (const [pa, pb] of pairs) {
    const dels: string[] = [], adds: string[] = [];
    while (ai < pa) dels.push(a[ai++]);
    while (bi < pb) adds.push(b[bi++]);
    flush(dels, adds);
    blocks.push({ kind: "same", tokens: [{ kind: "same", text: b[pb] }] });
    ai = pa + 1; bi = pb + 1;
  }
  const dels: string[] = [], adds: string[] = [];
  while (ai < a.length) dels.push(a[ai++]);
  while (bi < b.length) adds.push(b[bi++]);
  flush(dels, adds);
  return blocks;
}

export function diffStats(blocks: Block[]) {
  let added = 0, removed = 0;
  for (const block of blocks) {
    for (const t of block.tokens) {
      const n = t.text.trim().split(/\s+/).filter(Boolean).length;
      if (t.kind === "add") added += n;
      if (t.kind === "del") removed += n;
    }
  }
  return { added, removed };
}
