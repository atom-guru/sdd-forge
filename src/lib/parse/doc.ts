/**
 * Getting readable text out of whatever was uploaded, and finding the few
 * structures worth pulling out of it: complementary user entity controls,
 * subservice organisations, and dates.
 *
 * Everything here is a reading aid. It reports "this phrase appears here",
 * never "this is adequate" — the judgement stays with the person.
 */
import mammoth from "mammoth";

export type Extracted = { text: string; kind: string; warnings: string[] };

export async function extractText(buf: Buffer, filename: string, mime?: string): Promise<Extracted> {
  const name = filename.toLowerCase();
  const warnings: string[] = [];

  if (name.endsWith(".docx")) {
    const res = await mammoth.extractRawText({ buffer: buf });
    if (res.messages?.length) warnings.push(...res.messages.slice(0, 5).map((m) => m.message));
    return { text: res.value, kind: "docx", warnings };
  }

  if (name.endsWith(".pdf")) {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const doc = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await pdfText(doc, { mergePages: true });
    const joined = Array.isArray(text) ? text.join("\n") : text;
    if (joined.trim().length < 200) {
      warnings.push(
        "Very little text came out of this PDF. If it is a scan, run it through OCR first — " +
        "the comparison checks cannot read an image.",
      );
    }
    return { text: joined, kind: "pdf", warnings };
  }

  if (name.endsWith(".txt") || name.endsWith(".md") || mime?.startsWith("text/")) {
    return { text: buf.toString("utf8"), kind: "text", warnings };
  }

  if (name.endsWith(".doc")) {
    throw new Error("Old .doc files cannot be read. Open it in Word and save it as .docx.");
  }

  throw new Error(`Cannot read "${filename}". Upload a .docx, .pdf, .md or .txt file.`);
}

/** Split into sentences well enough for comparison. Abbreviations are handled crudely on purpose. */
export function sentences(text: string): string[] {
  const cleaned = (text ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const parts = cleaned.split(/(?<=[.!?])\s+(?=[A-Z(])/);
  return parts.map((s) => s.trim()).filter((s) => s.length > 25);
}

const CUEC_HEADING =
  /(complementary\s+user[\s-]entity\s+controls?|user\s+entity\s+control\s+considerations?|\bcuecs?\b)/i;
const SUBSERVICE_HEADING = /(sub-?service\s+organi[sz]ations?)/i;

const LIST_ITEM = /^\s*(?:(?:CUEC[\s\-_]?\d+)|(?:\d{1,2}[.)])|(?:[a-z][.)])|[-•*●])\s+(.{15,})$/i;
const RESPONSIBILITY = /^\s*(?:the\s+)?user\s+entit(?:y|ies)\s+(?:is|are)\s+responsible\s+for\s+(.{10,})$/i;

function sectionAfter(text: string, re: RegExp, maxChars = 4000) {
  const m = re.exec(text ?? "");
  if (!m) return "";
  const at = m.index + m[0].length;
  return (text ?? "").slice(at, at + maxChars);
}

/** Candidate CUECs from a document, for a person to confirm. */
export function extractCuecs(text: string): string[] {
  const block = sectionAfter(text, CUEC_HEADING);
  if (!block) return [];
  const out: string[] = [];
  for (const raw of block.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/^\s*(section|appendix|\d+\.\d+\s+[A-Z])/i.test(line) && out.length) break;
    const m = LIST_ITEM.exec(line) ?? RESPONSIBILITY.exec(line);
    if (m) {
      const item = m[1].replace(/\s+/g, " ").trim();
      if (item.length > 15 && !out.includes(item)) out.push(item);
    } else if (out.length >= 2 && line.length > 400) break;
    if (out.length >= 40) break;
  }
  return out;
}

export const KNOWN_SUBSERVICE = [
  "Amazon Web Services", "AWS", "Microsoft Azure", "Azure", "Google Cloud", "GCP", "Salesforce",
  "Snowflake", "Cloudflare", "Datadog", "MongoDB Atlas", "Heroku", "DigitalOcean", "Rackspace",
  "Equinix", "Twilio", "SendGrid", "Stripe", "Okta", "Auth0", "GitHub", "Atlassian", "Zendesk",
  "Oracle Cloud", "IBM Cloud", "Linode", "Vercel", "Netlify", "Databricks", "Fivetran", "Plaid",
  "Anthropic", "OpenAI", "Pinecone", "New Relic", "Splunk", "PagerDuty", "Workday", "Rippling",
];

export function findVendors(text: string): string[] {
  const lowered = (text ?? "").toLowerCase();
  const found = KNOWN_SUBSERVICE.filter((n) =>
    new RegExp(`\\b${n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lowered));
  // Drop an abbreviation when the full name is already there.
  for (const [full, short] of [["Amazon Web Services", "AWS"], ["Microsoft Azure", "Azure"], ["Google Cloud", "GCP"]]) {
    if (found.includes(full) && found.includes(short)) found.splice(found.indexOf(short), 1);
  }
  return found;
}

export function detectSubserviceMethod(text: string): "carve_out" | "inclusive" | null {
  const block = sectionAfter(text, SUBSERVICE_HEADING, 1500) || text;
  if (/carve[\s-]?out/i.test(block)) return "carve_out";
  if (/inclusive\s+method/i.test(block)) return "inclusive";
  return null;
}

/** Dates in the shapes descriptions use, for period comparison. */
export function findDates(text: string): string[] {
  const out = new Set<string>();
  const months = "January|February|March|April|May|June|July|August|September|October|November|December";
  const res = [
    new RegExp(`\\b(${months})\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, "gi"),
    new RegExp(`\\b(\\d{1,2})\\s+(${months}),?\\s+(\\d{4})\\b`, "gi"),
    /\b(\d{4})-(\d{2})-(\d{2})\b/g,
    /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g,
  ];
  for (const re of res) for (const m of (text ?? "").matchAll(re)) out.add(m[0]);
  return [...out];
}

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/**
 * A calendar date is not an instant, and treating it as one moves it.
 *
 * This used to be `new Date(raw).toISOString().slice(0, 10)`. Prose dates parse
 * as LOCAL midnight, so east of UTC the ISO rendering fell to the previous day:
 * "1 January 2026" read back as 2025-12-31 in Asia/Kolkata. The assertion check
 * compares those strings against the period, so a correct assertion was reported
 * as wrong for every user east of Greenwich — and silently right in London.
 * Flipping to local components would only move the error to the Americas, since
 * a bare ISO date parses as UTC midnight instead.
 *
 * So no Date is constructed. Each shape findDates recognises is read directly
 * into year, month and day, which no timezone can shift.
 */
export function normaliseDate(raw: string): string | null {
  const s = raw.trim().replace(/(\d)(st|nd|rd|th)/gi, "$1").replace(/,/g, "");
  const pad = (n: number) => String(n).padStart(2, "0");
  const ymd = (y: number, m: number, d: number) =>
    m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null;

  let m: RegExpMatchArray | null;

  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) {
    return ymd(+m[1], +m[2], +m[3]);
  }
  if ((m = s.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/))) {
    const mi = MONTHS.indexOf(m[1].toLowerCase());
    return mi < 0 ? null : ymd(+m[3], mi + 1, +m[2]);
  }
  if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/))) {
    const mi = MONTHS.indexOf(m[2].toLowerCase());
    return mi < 0 ? null : ymd(+m[3], mi + 1, +m[1]);
  }
  // Month first, matching the shape findDates looks for.
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    return ymd(+m[3], +m[1], +m[2]);
  }
  return null;
}
