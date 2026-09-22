/**
 * Finding the pages a company has already published about itself.
 *
 * Two passes. First the well-known addresses — almost every company puts its
 * trust and legal pages in one of about thirty places. Then the homepage's own
 * links, because the companies that do not use those addresses almost always
 * link to the pages from the footer.
 *
 * Polite by construction: robots.txt is honoured, one request at a time with a
 * pause between them, and a hard cap on how many pages a single scan will read.
 */
import { fetchPublic, Robots, sleep, type FetchResult } from "./fetch";
import { classify, extractClaims, htmlToText, pageTitle, type Claim, type PageKind } from "./extract";
import { sha256 } from "@/lib/ids";

const WELL_KNOWN = [
  "/", "/security", "/trust", "/trust-center", "/trust-centre", "/compliance",
  "/legal/security", "/security-overview", "/privacy", "/privacy-policy", "/privacy-notice",
  "/legal/privacy", "/terms", "/terms-of-service", "/legal/terms", "/sla",
  "/service-level-agreement", "/legal/sla", "/subprocessors", "/sub-processors",
  "/legal/subprocessors", "/legal/sub-processors", "/privacy/subprocessors", "/dpa",
  "/legal/dpa", "/data-processing-addendum", "/about", "/about-us", "/company",
  "/.well-known/security.txt",
];

const SUBDOMAINS = ["status", "trust", "security"];

const LINK_WORDS = /(privacy|security|trust|sub-?processor|terms|sla|service level|compliance|dpa|data processing|status)/i;

export const MAX_PAGES = 34;

export type ScannedPage = {
  url: string;
  kind: PageKind;
  title: string | null;
  status: "ok" | "not_found" | "blocked" | "error";
  httpStatus: number | null;
  bytes: number;
  text: string | null;
  error: string | null;
  claims: Claim[];
};

export function normaliseDomain(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const host = trimmed.replace(/^www\./, "");
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) return null;
  if (host.split(".").length < 2) return null;
  return host;
}

function candidates(domain: string): string[] {
  const out = WELL_KNOWN.map((path) => `https://${domain}${path}`);
  for (const sub of SUBDOMAINS) out.push(`https://${sub}.${domain}/`);
  return out;
}

/** Same-site links whose text or address suggests a legal or trust page. */
function linksWorthFollowing(html: string, base: string, domain: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi)) {
    const [, href, label] = m;
    const text = label.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (!LINK_WORDS.test(href) && !LINK_WORDS.test(text)) continue;
    let url: URL;
    try { url = new URL(href, base); } catch { continue; }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    const host = url.hostname.replace(/^www\./, "");
    if (host !== domain && !host.endsWith(`.${domain}`)) continue;
    url.hash = "";
    out.add(url.toString());
    if (out.size >= 14) break;
  }
  return [...out];
}

function toPage(res: FetchResult, requested: string, self: string[] = []): ScannedPage {
  const base: ScannedPage = {
    url: res.url || requested,
    kind: "other", title: null, status: "error", httpStatus: res.status,
    bytes: res.bytes, text: null, error: res.error ?? null, claims: [],
  };
  if (!res.ok || !res.body) {
    base.status = res.status === 404 || res.status === 410 ? "not_found" : "error";
    return base;
  }
  const isHtml = !res.contentType || /html|xml|text\//i.test(res.contentType);
  if (!isHtml) {
    return { ...base, status: "error", error: `That address returned ${res.contentType}, not a page.` };
  }
  const html = res.body;
  const title = pageTitle(html);
  const text = /<html|<body|<div|<p\b/i.test(html) ? htmlToText(html) : html.trim();
  if (text.length < 120) {
    return { ...base, status: "error", title, error: "The page had almost no readable text on it." };
  }
  const kind = classify(base.url, title, text);
  return {
    ...base, status: "ok", title, kind,
    text: text.slice(0, 200_000),
    error: null,
    claims: extractClaims(text, kind, self),
  };
}

export type ScanReport = {
  pages: ScannedPage[];
  read: number;
  skippedByRobots: number;
  notFound: number;
  /** Addresses that answered 200 with the homepage's own content. */
  sameAsHome: number;
  notes: string[];
};

/**
 * Plenty of marketing sites render in the browser and answer 200 for every
 * address, including ones that do not exist. Probing thirty paths on a site like
 * that produces thirty identical rows and no information, so we detect it from
 * the homepage and say so once.
 */
function looksClientRendered(html: string, text: string) {
  const scripts = (html.match(/<script\b/gi) ?? []).length;
  return text.length < 500 && scripts >= 3;
}

const textHash = (text: string) => sha256(text.replace(/\s+/g, " ").trim().slice(0, 4000)).slice(0, 24);

/**
 * Read one domain's public pages. `known` lets a re-scan skip addresses already
 * on file, so a second run costs a handful of requests rather than thirty.
 */
export async function scanDomain(
  domain: string, opts: { skip?: Set<string>; companyNames?: string[] } = {},
): Promise<ScanReport> {
  const self = [domain.split(".")[0], ...(opts.companyNames ?? [])];
  const robots = new Robots();
  const skip = opts.skip ?? new Set<string>();
  const seen = new Set<string>();
  const pages: ScannedPage[] = [];
  const notes: string[] = [];
  const bodyHashes = new Set<string>();
  let skippedByRobots = 0, notFound = 0, read = 0, sameAsHome = 0;
  let homeHash: string | null = null;

  const home = `https://${domain}/`;
  const subdomains = SUBDOMAINS.map((sub) => `https://${sub}.${domain}/`);
  let queue: string[] = [home];
  let probedHome = false;

  while (queue.length && read < MAX_PAGES) {
    const url = queue.shift()!;
    const key = url.replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    if (skip.has(key)) continue;

    if (await robots.disallowed(url)) { skippedByRobots++; continue; }

    const res = await fetchPublic(url);
    read++;
    await sleep(350);

    const page = toPage(res, url, self);

    if (!probedHome) {
      probedHome = true;
      const html = res.body ?? "";
      const text = page.text ?? "";
      if (res.ok && looksClientRendered(html, text)) {
        notes.push(
          `${domain} renders its pages in the browser, so there is no text to read from the server. ` +
          `Its subdomains were still checked. To bring this site in, either paste the page text in by hand ` +
          `or use the search pass, which reads pages the way a browser does.`,
        );
        queue = subdomains;
      } else {
        queue = [
          ...WELL_KNOWN.filter((path) => path !== "/").map((path) => `https://${domain}${path}`),
          ...subdomains,
        ];
        if (res.ok && res.body) {
          for (const link of linksWorthFollowing(res.body, res.url, domain)) {
            if (!seen.has(link.replace(/\/$/, ""))) queue.push(link);
          }
        }
      }
      if (page.status === "ok") homeHash = textHash(page.text ?? "");
      if (page.status === "ok" && page.claims.length) { bodyHashes.add(homeHash!); pages.push(page); }
      continue;
    }

    if (page.status === "not_found") { notFound++; continue; }

    if (page.status === "ok") {
      const hash = textHash(page.text ?? "");
      // Answering 200 with the homepage is this site's way of saying 404.
      if (homeHash && hash === homeHash) { sameAsHome++; continue; }
      if (bodyHashes.has(hash)) { sameAsHome++; continue; }
      bodyHashes.add(hash);
      if (page.kind === "other" && !page.claims.length) continue;
    }

    if (page.status === "error" && !page.httpStatus) continue;
    if (page.status === "error" && page.error?.includes("almost no readable text")) continue;

    pages.push(page);
  }

  if (sameAsHome >= 3) {
    notes.push(
      `${sameAsHome} addresses answered with the homepage rather than a real page. That site returns 200 for ` +
      `everything, so those were dropped instead of being recorded as pages that exist.`,
    );
  }

  return { pages, read, skippedByRobots, notFound, sameAsHome, notes };
}

/** Read one address the user typed in themselves. */
export async function scanUrl(url: string, companyNames: string[] = []): Promise<ScannedPage> {
  const robots = new Robots();
  if (await robots.disallowed(url)) {
    return {
      url, kind: "other", title: null, status: "blocked", httpStatus: null, bytes: 0,
      text: null, error: "That site's robots.txt asks readers not to fetch this page.", claims: [],
    };
  }
  return toPage(await fetchPublic(url), url, companyNames);
}
