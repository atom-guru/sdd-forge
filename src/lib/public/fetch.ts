/**
 * Fetching a page from the open web, carefully.
 *
 * A tenant supplies the URLs, and this runs inside your network — so the naive
 * version of this file is a server-side request forgery hole with a friendly
 * interface. Three things keep it honest:
 *
 *  1. The hostname is resolved here, every resolved address is checked against
 *     the private and reserved ranges, and the connection is then made **to that
 *     checked address** with the Host header and TLS servername set by hand.
 *     Resolving and then calling fetch() would leave a window in which DNS can
 *     answer differently the second time; pinning the address closes it.
 *  2. Redirects are followed by hand, at most three deep, and every hop goes
 *     through the same check. A public page that redirects to 169.254.169.254
 *     is the oldest trick there is.
 *  3. Time, size and page-count caps, so a hostile or merely enormous site
 *     cannot hold a worker open or fill the database.
 */
import { lookup } from "node:dns/promises";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

export const USER_AGENT =
  `SDDForge/0.1 (+${process.env.APP_URL ?? "https://github.com/"}; reads public compliance pages)`;

export type FetchResult = {
  url: string;
  ok: boolean;
  status: number | null;
  contentType: string | null;
  body: string | null;
  bytes: number;
  error?: string;
};

/** Private, loopback, link-local, carrier-grade NAT, documentation and reserved space. */
export function isForbiddenAddress(addr: string): boolean {
  const family = isIP(addr);
  if (family === 4) {
    const [a, b] = addr.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;               // link-local, incl. cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;     // CGNAT
    if (a === 192 && b === 0) return true;                 // 192.0.0/24 and 192.0.2/24
    if (a === 198 && (b === 18 || b === 19)) return true;  // benchmarking
    if (a === 198 && b === 51) return true;                // documentation
    if (a === 203 && b === 0) return true;                 // documentation
    if (a >= 224) return true;                             // multicast, reserved, broadcast
    return false;
  }
  if (family === 6) {
    const lower = addr.toLowerCase();
    if (lower === "::" || lower === "::1") return true;
    // IPv4-mapped (::ffff:10.0.0.1) has to be judged as the address it carries.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isForbiddenAddress(mapped[1]);
    if (/^f[cd]/.test(lower)) return true;                 // unique local fc00::/7
    if (/^fe[89ab]/.test(lower)) return true;              // link-local fe80::/10
    if (/^ff/.test(lower)) return true;                    // multicast
    if (lower.startsWith("2001:db8")) return true;         // documentation
    return false;
  }
  return true;
}

export class BlockedUrlError extends Error {}

/** Parse, check the shape, and resolve to an address we are willing to connect to. */
async function resolveSafely(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BlockedUrlError("That is not a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BlockedUrlError("Only http and https addresses can be read.");
  }
  if (url.username || url.password) {
    throw new BlockedUrlError("Remove the credentials from that URL.");
  }

  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")
      || host.endsWith(".local")) {
    throw new BlockedUrlError("That address is inside a private network.");
  }

  let addresses: { address: string; family: number }[];
  if (isIP(host)) {
    addresses = [{ address: host, family: isIP(host) }];
  } else {
    try {
      addresses = await lookup(host, { all: true });
    } catch {
      throw new BlockedUrlError(`Could not find ${host}.`);
    }
  }
  const usable = addresses.filter((a) => !isForbiddenAddress(a.address));
  if (!usable.length) {
    throw new BlockedUrlError(`${host} resolves inside a private network, so it will not be read.`);
  }
  return { url, address: usable[0].address, family: usable[0].family };
}

function once(url: URL, address: string, family: number): Promise<{
  res: IncomingMessage; body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send({
      // Connect to the address we checked, not to whatever DNS says next.
      host: address,
      family,
      servername: url.hostname,
      port: url.port || (url.protocol === "https:" ? 443 : 80),
      path: `${url.pathname}${url.search}`,
      method: "GET",
      headers: {
        Host: url.host,
        "User-Agent": USER_AGENT,
        Accept: "text/html,text/plain,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en",
      },
      timeout: TIMEOUT_MS,
    }, (res) => {
      const chunks: Buffer[] = [];
      let total = 0;
      res.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BYTES) {
          res.destroy();
          resolve({ res, body: Buffer.concat(chunks) });
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => resolve({ res, body: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("timeout", () => { req.destroy(new Error("timed out")); });
    req.on("error", reject);
    req.end();
  });
}

export async function fetchPublic(raw: string): Promise<FetchResult> {
  let current = raw;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let target: Awaited<ReturnType<typeof resolveSafely>>;
    try {
      target = await resolveSafely(current);
    } catch (err) {
      return { url: current, ok: false, status: null, contentType: null, body: null, bytes: 0,
               error: (err as Error).message };
    }

    let res: IncomingMessage, body: Buffer;
    try {
      ({ res, body } = await once(target.url, target.address, target.family));
    } catch (err) {
      const message = (err as Error).message;
      return {
        url: current, ok: false, status: null, contentType: null, body: null, bytes: 0,
        error: message.includes("timed out")
          ? "The page took longer than ten seconds to answer."
          : `Could not read it: ${message}`,
      };
    }

    const status = res.statusCode ?? 0;
    const location = res.headers.location;
    if (status >= 300 && status < 400 && location) {
      if (hop === MAX_REDIRECTS) {
        return { url: current, ok: false, status, contentType: null, body: null, bytes: 0,
                 error: "Too many redirects." };
      }
      current = new URL(location, target.url).toString();
      continue;
    }

    const contentType = (res.headers["content-type"] ?? null) as string | null;
    return {
      url: target.url.toString(),
      ok: status >= 200 && status < 300,
      status,
      contentType,
      body: body.toString("utf8"),
      bytes: body.length,
      error: status >= 400 ? `The page answered ${status}.` : undefined,
    };
  }
  return { url: current, ok: false, status: null, contentType: null, body: null, bytes: 0,
           error: "Too many redirects." };
}

/**
 * robots.txt, read once per host and cached for the life of the scan.
 * We are a well-behaved reader of pages a company published on purpose; if they
 * have asked robots not to read something, we do not read it either.
 */
export class Robots {
  private rules = new Map<string, string[]>();

  async disallowed(raw: string): Promise<boolean> {
    let url: URL;
    try { url = new URL(raw); } catch { return true; }
    const origin = url.origin;

    if (!this.rules.has(origin)) {
      const res = await fetchPublic(`${origin}/robots.txt`);
      this.rules.set(origin, res.ok && res.body ? parseRobots(res.body) : []);
    }
    const paths = this.rules.get(origin) ?? [];
    const path = url.pathname || "/";
    return paths.some((rule) => rule !== "" && path.startsWith(rule));
  }
}

/** Disallow lines that apply to everybody. We never claim a named agent's allowances. */
function parseRobots(body: string): string[] {
  const out: string[] = [];
  let applies = false;
  for (const line of body.split("\n").slice(0, 2000)) {
    const clean = line.split("#")[0].trim();
    if (!clean) continue;
    const [rawKey, ...rest] = clean.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") applies = value === "*";
    else if (applies && key === "disallow" && value) out.push(value);
  }
  return out;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
