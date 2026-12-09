/**
 * Features that are off unless an installation turns them on.
 *
 * The public-footprint scan reads pages from domains a tenant types in. On a
 * single-company install that is fine — the people using it are colleagues. On
 * a shared host it needs domain-ownership verification first, or one tenant can
 * point your servers at somebody else's site and the requests carry your address.
 *
 * So it ships off. The code, the rules and the checks all stay; nothing is
 * reachable until FEATURE_PUBLIC_FOOTPRINT is set.
 */
import type { SignupMode } from "./signup";

const on = (value: string | undefined) =>
  ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());

export const publicFootprintEnabled = () => on(process.env.FEATURE_PUBLIC_FOOTPRINT);

/**
 * Who may sign in.
 *  open            — anyone with an email address (the default, right for self-hosting)
 *  business_email  — anyone at a company domain; consumer and throwaway mailboxes are
 *                    turned away. Existing users and invitation holders always get in.
 *  invite_only     — existing users, invitation holders, and ALLOWED_SIGNUP_DOMAINS only
 */
export const signupMode = (): SignupMode => {
  const raw = (process.env.SIGNUP_MODE ?? "").trim().toLowerCase();
  return raw === "invite_only" || raw === "business_email" ? raw : "open";
};

/** Consumer domains this installation blocks on top of the built-in list. */
export const extraBlockedEmailDomains = () =>
  (process.env.EXTRA_BLOCKED_EMAIL_DOMAINS ?? "")
    .split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);

export const allowedSignupDomains = () =>
  (process.env.ALLOWED_SIGNUP_DOMAINS ?? "")
    .split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);

/**
 * Print sign-in links on the page when no mail server is configured.
 *
 * A development build does this anyway, so that a self-hoster can get in
 * before they have set up mail. This variable is how somebody asks for the
 * same thing from a production build, having understood that it lets anyone
 * who can reach the login form sign in as any address — including one that
 * already has an account.
 */
export const printLoginLinksOnPage = () =>
  (process.env.SDD_PRINT_LOGIN_LINKS ?? "").trim().toLowerCase() === "true";


/**
 * The line at the foot of an exported title page naming the tool.
 *
 * On by default, and removable. This is Apache-2.0 software and the licence
 * asks nothing of the documents it produces, so a credit that could not be
 * taken off would be helping itself to more than the licence does — set
 * SDD_EXPORT_CREDIT=false and it is gone.
 *
 * It is on by default because the document goes to an auditor and to every
 * customer who asks for the report, and those are precisely the people who
 * would want to know this exists. One grey line on the title page is the
 * most it should ever be: management signs this document, and anything
 * louder would read as though the tool wrote it.
 */
export const EXPORT_CREDIT =
  "Prepared with SDD Forge — open-source tooling for the SOC 2 system "
  + "description. orbitalz.com/sdd";

// Takes the environment rather than reading it, so the check can state the
// rule without setting variables on the process it runs in. Typed loosely
// rather than as NodeJS.ProcessEnv, which this project declares with a fixed
// set of keys and will not accept a one-key object against.
type Env = Record<string, string | undefined>;

export function exportCredit(env: Env = process.env as Env): string | null {
  return (env.SDD_EXPORT_CREDIT ?? "").trim().toLowerCase() === "false"
    ? null
    : EXPORT_CREDIT;
}
