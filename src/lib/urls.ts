/**
 * Every absolute link this app hands to the outside world — sign-in links,
 * invitation links, and the redirects that follow them — is built here.
 *
 * The app is served under a prefix (`basePath` in next.config.ts). Next adds
 * that prefix to its own links and assets, but it cannot add it to a URL the
 * application builds for an email or a `NextResponse.redirect`, because those
 * are just strings as far as the framework is concerned.
 *
 * Two idioms were in use and they disagreed:
 *
 *   `${base}/login/verify`                  keeps a path already in `base`
 *   new URL("/login/verify", base)          THROWS IT AWAY
 *
 * The second is the WHATWG rule for a root-relative path: it replaces the
 * base's whole path. So with APP_URL=https://orbitalz.com/sdd the first gave
 * the right link and the second silently dropped the prefix, and a person who
 * signed in successfully was redirected to https://orbitalz.com/o/<slug> —
 * which is not this app, is not a 404 page of ours, and in one case was the
 * sign-in page of a different product on the same domain.
 *
 * Hence one function, and a check script that fails the build if a route
 * starts building its own.
 */

/**
 * Must match `basePath` in next.config.ts. `npm run check:base-path` asserts
 * that it does; next.config.ts cannot import this, because basePath is read
 * before module aliases exist.
 */
export const BASE_PATH = "/sdd";

/**
 * The scheme and host this installation is reached on, with no trailing
 * slash and no prefix.
 *
 * APP_URL is tolerated with or without the prefix. Both spellings are in the
 * wild — the sample env file shipped one and production had the other — and
 * since appending it is this module's job, the only sane thing is to take it
 * off first. Anything else makes the correctness of a sign-in link depend on
 * how somebody typed a variable a year ago.
 */
export function appOrigin(fallback?: string): string {
  const raw = (process.env.APP_URL ?? fallback ?? "http://localhost:3100")
    .trim()
    .replace(/\/+$/, "");
  return raw.endsWith(BASE_PATH) ? raw.slice(0, -BASE_PATH.length) : raw;
}

/**
 * An absolute URL for a path inside this app, prefix included.
 *
 *   appUrl("/login/verify?token=x")  ->  https://host/sdd/login/verify?token=x
 *
 * Pass `fallback` where a request is in hand and APP_URL may be unset, so a
 * self-hosted installation that never set it still builds a working link:
 * `appUrl("/onboarding", req.nextUrl.origin)`.
 */
export function appUrl(path: string, fallback?: string): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${appOrigin(fallback)}${BASE_PATH}${suffix}`;
}
