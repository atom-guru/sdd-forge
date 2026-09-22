/**
 * Turning a public page into text, and text into claims.
 *
 * A "claim" is a statement a customer could hold you to: an uptime figure, a
 * notification window, a retention period, a named subprocessor, a certification.
 * These are exactly the statements a description has to agree with, and they are
 * the ones companies most often forget they have made.
 *
 * Everything here is pattern matching over the page's own words, and every claim
 * keeps the sentence it came from so a person can see what was read.
 */
import { KNOWN_SUBSERVICE } from "@/lib/parse/doc";
import { sha256 } from "@/lib/ids";

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", trade: "™",
  reg: "®", copy: "©", deg: "°", eacute: "é", middot: "·", bull: "•",
};

function decode(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

export function pageTitle(html: string): string | null {
  const m = /<title[^>]*>([\s\S]{0,300}?)<\/title>/i.exec(html);
  return m ? decode(m[1]).replace(/\s+/g, " ").trim() || null : null;
}

/** HTML to readable text. Tables become pipe-separated rows so lists of vendors survive. */
export function htmlToText(html: string): string {
  let s = html;
  s = s.replace(/<!--[\s\S]*?-->/g, " ");
  s = s.replace(/<(script|style|noscript|svg|head|template|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<\/(td|th)>\s*(?=<(td|th)\b)/gi, " | ");
  s = s.replace(/<\/(tr|p|div|li|h[1-6]|section|article|header|footer|blockquote|table)>/gi, "\n");
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<li\b[^>]*>/gi, "\n• ");
  s = s.replace(/<[^>]+>/g, " ");
  s = decode(s);
  s = s.replace(/[ \t ]+/g, " ");
  s = s.replace(/\n\s*\n\s*\n+/g, "\n\n");
  return s.split("\n").map((l) => l.trim()).filter(Boolean).join("\n").trim();
}

export type PageKind =
  | "trust" | "security" | "privacy" | "terms" | "sla" | "subprocessors" | "status"
  | "dpa" | "about" | "other";

export function classify(url: string, title: string | null, text: string): PageKind {
  const parsed = (() => { try { return new URL(url); } catch { return null; } })();
  const path = (parsed?.pathname ?? url).toLowerCase();
  const host = (parsed?.hostname ?? "").toLowerCase();

  // The address and the title say what a page is. The body only gets a vote
  // when they are silent — otherwise a trust centre that mentions the word
  // "subprocessor" once gets filed as a subprocessor list.
  const strong = `${host} ${path} ${title ?? ""}`.toLowerCase();
  const weak = text.slice(0, 600).toLowerCase();
  const inStrong = (...words: string[]) => words.some((w) => strong.includes(w));

  if (inStrong("sub-processor", "subprocessor", "sub processor")) return "subprocessors";
  if (inStrong("data processing addendum", "data processing agreement", "/dpa")) return "dpa";
  if (host.startsWith("status.") || inStrong("/status", "status page", "system status")) return "status";
  if (inStrong("service level agreement", "/sla", "service level commitment")) return "sla";
  if (inStrong("privacy")) return "privacy";
  if (inStrong("terms of service", "terms and conditions", "/terms", "terms of use")) return "terms";
  if (host.startsWith("trust.") || inStrong("trust center", "trust centre", "/trust")) return "trust";
  if (inStrong("security", "compliance")) return "security";
  if (inStrong("/about", "about us", "/company")) return "about";

  if (weak.includes("sub-processor") || weak.includes("subprocessor")) return "subprocessors";
  return "other";
}

export type Claim = {
  kind: string;
  value: string;
  quote: string;
  occurredOn?: string;
};

const CERTIFICATIONS: [RegExp, string][] = [
  [/\bSOC\s*2\b[^.]{0,30}?\bType\s*(?:2|II)\b/i, "SOC 2 Type 2"],
  [/\bSOC\s*2\b[^.]{0,30}?\bType\s*(?:1|I)\b/i, "SOC 2 Type 1"],
  [/\bSOC\s*2\b/i, "SOC 2"],
  [/\bSOC\s*3\b/i, "SOC 3"],
  [/\bSOC\s*1\b/i, "SOC 1"],
  [/\bISO[\s/]*(?:IEC[\s/]*)?27001\b/i, "ISO 27001"],
  [/\bISO[\s/]*(?:IEC[\s/]*)?27701\b/i, "ISO 27701"],
  [/\bISO[\s/]*(?:IEC[\s/]*)?27017\b/i, "ISO 27017"],
  [/\bISO[\s/]*(?:IEC[\s/]*)?27018\b/i, "ISO 27018"],
  [/\bPCI[\s-]*DSS\b/i, "PCI DSS"],
  [/\bHIPAA\b/i, "HIPAA"],
  [/\bFedRAMP\b/i, "FedRAMP"],
  [/\bCSA\s*STAR\b/i, "CSA STAR"],
  [/\bTISAX\b/i, "TISAX"],
  [/\bCyber\s*Essentials\b/i, "Cyber Essentials"],
];

function sentencesOf(text: string) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z(])/))
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 12 && s.length < 600);
}

export function extractClaims(text: string, kind: PageKind, self: string[] = []): Claim[] {
  const out: Claim[] = [];
  const seen = new Set<string>();
  const add = (c: Claim) => {
    const key = `${c.kind}|${c.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };

  for (const sentence of sentencesOf(text)) {
    const s = sentence;

    // 99.9% uptime, availability of 99.95%
    for (const m of s.matchAll(/\b(\d{2}(?:\.\d{1,3})?)\s*%\s*(?:of\s+)?(uptime|availability|monthly uptime)/gi)) {
      add({ kind: "uptime", value: `${m[1]}%`, quote: s });
    }
    for (const m of s.matchAll(/\b(?:uptime|availability)[^.]{0,40}?\b(\d{2}(?:\.\d{1,3})?)\s*%/gi)) {
      add({ kind: "uptime", value: `${m[1]}%`, quote: s });
    }

    // notify ... within 72 hours
    if (/\bnotif|\binform|\bdisclos/i.test(s)) {
      for (const m of s.matchAll(/\bwithin\s+(\d{1,3})\s*(hours?|days?|business days?)/gi)) {
        add({ kind: "notification", value: `${m[1]} ${m[2].toLowerCase().replace(/s$/, "")}s`, quote: s });
      }
    }

    // retained for 90 days, deleted within 30 days
    if (/\bretain|\bretention|\bdelet|\berase|\bpurge/i.test(s)) {
      for (const m of s.matchAll(/\b(\d{1,4})\s*(days?|months?|years?)\b/gi)) {
        add({ kind: "retention", value: `${m[1]} ${m[2].toLowerCase().replace(/s$/, "")}s`, quote: s });
      }
    }

    for (const m of s.matchAll(/\bTLS\s*v?(1\.[0-3])\b/gi)) {
      add({ kind: "encryption", value: `TLS ${m[1]}`, quote: s });
    }
    for (const m of s.matchAll(/\bAES[\s-]*(128|256)\b/gi)) {
      add({ kind: "encryption", value: `AES-${m[1]}`, quote: s });
    }

    for (const [re, label] of CERTIFICATIONS) {
      if (re.test(s)) { add({ kind: "certification", value: label, quote: s }); break; }
    }

    for (const m of s.matchAll(/\b(?:RTO|recovery time objective)\b[^.]{0,40}?(\d{1,3})\s*(hours?|minutes?|days?)/gi)) {
      add({ kind: "rto", value: `${m[1]} ${m[2].toLowerCase().replace(/s$/, "")}s`, quote: s });
    }
    for (const m of s.matchAll(/\b(?:RPO|recovery point objective)\b[^.]{0,40}?(\d{1,3})\s*(hours?|minutes?|days?)/gi)) {
      add({ kind: "rpo", value: `${m[1]} ${m[2].toLowerCase().replace(/s$/, "")}s`, quote: s });
    }

    for (const m of s.matchAll(/\b((?:us|eu|ap|ca|sa|me|af)-(?:east|west|central|north|south|northeast|southeast|northwest|southwest)-\d)\b/gi)) {
      add({ kind: "region", value: m[1].toLowerCase(), quote: s });
    }

    for (const m of s.matchAll(/\b(?:over|more than|about|approximately|around)?\s*([\d,]{2,7})\+?\s+(?:employees|people|staff|team members)\b/gi)) {
      const n = Number(m[1].replace(/,/g, ""));
      if (n >= 2 && n <= 2_000_000) add({ kind: "headcount", value: String(n), quote: s });
    }
  }

  // "SOC 2 Type 2" and a bare "SOC 2" on the same page are one claim, not two.
  const certs = out.filter((c) => c.kind === "certification").map((c) => c.value);
  for (const specific of certs) {
    const base = /^(SOC \d)\b/.exec(specific);
    if (base && specific !== base[1] && certs.includes(base[1])) {
      const at = out.findIndex((c) => c.kind === "certification" && c.value === base[1]);
      if (at >= 0) out.splice(at, 1);
    }
  }

  // Plenty of companies list their subprocessors inside a trust centre or a
  // privacy notice rather than on a page that says "subprocessors" in its URL,
  // so the page's own words decide as well as its kind.
  const listsSubprocessors = kind === "subprocessors" || kind === "dpa" || kind === "trust"
    || /\bsub-?processors?\b/i.test(text);

  if (listsSubprocessors) {
    for (const name of subprocessorNames(text, self)) {
      add({ kind: "subprocessor", value: name, quote: lineContaining(text, name) });
    }
  }

  return out;
}

/** Names from a subprocessor list: known providers, plus the first cell of table rows. */
export function subprocessorNames(text: string, self: string[] = []): string[] {
  const found = new Set<string>();

  for (const name of KNOWN_SUBSERVICE) {
    const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(text)) found.add(name);
  }

  // Rows look like: "Acme Analytics Ltd | Product analytics | Ireland"
  for (const line of text.split("\n")) {
    if (!line.includes("|")) continue;
    const first = line.split("|")[0].replace(/^[•\-*\d.)\s]+/, "").trim();
    if (first.length < 3 || first.length > 60) continue;
    if (/^(sub-?processor|name|vendor|company|provider|purpose|entity|service)s?$/i.test(first)) continue;
    if (!/^[A-Z0-9]/.test(first)) continue;
    if (/^(the|our|we|this|these|all|any)\b/i.test(first)) continue;
    found.add(first.replace(/[.,;:]$/, ""));
  }

  for (const line of text.split("\n")) {
    const m = /^•\s+([A-Z][A-Za-z0-9&.,'’\- ]{2,50}?)\s*[–—-]\s+/.exec(line.trim());
    if (m) found.add(m[1].trim());
  }

  // Abbreviations drop out when the full name is already present.
  for (const [full, short] of [["Amazon Web Services", "AWS"], ["Microsoft Azure", "Azure"],
                               ["Google Cloud", "GCP"]]) {
    if (found.has(full)) found.delete(short);
  }

  // A company is not its own subprocessor, and its own name is all over its
  // subprocessor page.
  const mine = self.map((n) => n.toLowerCase().replace(/\.(com|io|ai|co|net|org|app|dev)$/, "").trim())
    .filter((n) => n.length > 2);
  for (const name of [...found]) {
    const lower = name.toLowerCase();
    if (mine.some((m) => lower === m || lower.startsWith(`${m} `) || lower.startsWith(`${m},`))) {
      found.delete(name);
    }
  }
  return [...found].slice(0, 80);
}

function lineContaining(text: string, needle: string) {
  const line = text.split("\n").find((l) => l.toLowerCase().includes(needle.toLowerCase()));
  return (line ?? needle).slice(0, 300);
}

export const claimFingerprint = (kind: string, value: string, url: string) =>
  sha256(`${kind}|${value.toLowerCase()}|${url}`).slice(0, 32);

export const CLAIM_LABEL: Record<string, string> = {
  uptime: "Availability promised",
  notification: "Notification window",
  retention: "Retention or deletion",
  encryption: "Encryption",
  certification: "Certification claimed",
  subprocessor: "Subprocessor named",
  region: "Region",
  rto: "Recovery time objective",
  rpo: "Recovery point objective",
  incident: "Publicly disclosed incident",
  headcount: "Headcount",
  other: "Other",
};
