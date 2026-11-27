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
