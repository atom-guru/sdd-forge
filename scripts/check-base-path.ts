/**
 * The app is served under a prefix, and nothing in the framework adds that
 * prefix to a URL the application builds itself. Sign-in links, invitation
 * links and the redirects after them are all built by hand, and for a while
 * they were built two different ways that disagreed:
 *
 *   `${base}/login/verify`            keeps a path already in base
 *   new URL("/login/verify", base)    replaces it, per the WHATWG rule
 *
 * So a person who signed in successfully was sent to https://host/o/<slug>
 * with the prefix gone — off this app entirely, and on the shared domain
 * onto a different product's sign-in page, returning 200 and explaining
 * nothing. Nobody could sign in, and nothing failed loudly enough to notice.
 *
 * These checks exist so that cannot come back quietly. Run with
 * `npm run check:base-path`.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { appOrigin, appUrl, BASE_PATH } from "../src/lib/urls";

let failures = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) {
    failures += 1;
    console.error(`  FAIL  ${name}\n        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`);
  } else {
    console.log(`  ok    ${name}`);
  }
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (full.endsWith(".ts") || full.endsWith(".tsx")) out.push(full);
  }
  return out;
}

console.log("\nbase path\n");

// The one that would make everything else here pass while production broke.
const config = readFileSync("next.config.ts", "utf8");
const declared = /basePath:\s*"([^"]*)"/.exec(config)?.[1];
check("next.config.ts basePath matches BASE_PATH", declared, BASE_PATH);

console.log("\nbuilding a link\n");

const ORIGIN = "https://orbitalz.com";
const saved = process.env.APP_URL;

// Both spellings of APP_URL are in the wild. Neither may change the link.
process.env.APP_URL = ORIGIN;
check("APP_URL without the prefix", appUrl("/login"), `${ORIGIN}${BASE_PATH}/login`);
process.env.APP_URL = `${ORIGIN}${BASE_PATH}`;
check("APP_URL with the prefix", appUrl("/login"), `${ORIGIN}${BASE_PATH}/login`);
process.env.APP_URL = `${ORIGIN}${BASE_PATH}/`;
check("APP_URL with a trailing slash", appUrl("/login"), `${ORIGIN}${BASE_PATH}/login`);
process.env.APP_URL = `  ${ORIGIN}  `;
check("APP_URL with stray whitespace", appUrl("/login"), `${ORIGIN}${BASE_PATH}/login`);

process.env.APP_URL = ORIGIN;
check("a query string survives", appUrl("/login/verify?token=abc"),
  `${ORIGIN}${BASE_PATH}/login/verify?token=abc`);
check("a path given without a slash", appUrl("onboarding"), `${ORIGIN}${BASE_PATH}/onboarding`);
check("the prefix is not doubled", appUrl(`/login`).split(BASE_PATH).length - 1, 1);

delete process.env.APP_URL;
check("unset APP_URL falls back to the request origin",
  appUrl("/onboarding", "http://localhost:3100"), `http://localhost:3100${BASE_PATH}/onboarding`);
check("unset APP_URL and no fallback still builds something usable",
  appUrl("/onboarding"), `http://localhost:3100${BASE_PATH}/onboarding`);
check("appOrigin never carries the prefix", appOrigin(`${ORIGIN}${BASE_PATH}`), ORIGIN);

if (saved === undefined) delete process.env.APP_URL;
else process.env.APP_URL = saved;

console.log("\nnobody builds their own\n");

// A redirect is the case that broke, and it broke silently. Reading APP_URL
// anywhere but the helper is how it comes back.
const files = walk("src").filter((f) => !f.endsWith("lib/urls.ts"));

const readsEnv = files.filter((f) => {
  const body = readFileSync(f, "utf8");
  // The outbound fetcher names this installation in its User-Agent. That is
  // not a link, and prefixing it would be wrong.
  if (f.endsWith("lib/public/fetch.ts")) return false;
  return body.includes("process.env.APP_URL");
});
check("APP_URL is read only in lib/urls.ts", readsEnv, []);

const redirectsWithURL = files.filter((f) =>
  /NextResponse\.redirect\(\s*new URL\(/.test(readFileSync(f, "utf8")));
check("no redirect builds a URL with new URL()", redirectsWithURL, []);

// The ones that actually send a person somewhere must go through the helper.
const routes = [
  "src/app/login/verify/route.ts",
  "src/app/invite/[token]/route.ts",
  "src/app/join/[token]/route.ts",
];
for (const r of routes) {
  const body = readFileSync(r, "utf8");
  check(`${r} imports the helper`, /from "@\/lib\/urls"/.test(body), true);
  const redirects = (body.match(/NextResponse\.redirect\(/g) ?? []).length;
  const viaHelper = (body.match(/NextResponse\.redirect\(at\(/g) ?? []).length;
  check(`${r}: all ${redirects} redirects go through it`, viaHelper, redirects);
}

console.log(failures === 0 ? "\nAll good.\n" : `\n${failures} failed.\n`);
process.exit(failures === 0 ? 0 : 1);
