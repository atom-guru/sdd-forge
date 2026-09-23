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
const on = (value: string | undefined) =>
  ["1", "true", "yes", "on"].includes((value ?? "").trim().toLowerCase());

export const publicFootprintEnabled = () => on(process.env.FEATURE_PUBLIC_FOOTPRINT);

/**
 * Who may sign in.
 *  open         — anyone with an email address (the default, right for self-hosting)
 *  invite_only  — existing users, people holding an invitation, and anyone at a
 *                 domain in ALLOWED_SIGNUP_DOMAINS
 */
export const signupMode = (): "open" | "invite_only" =>
  (process.env.SIGNUP_MODE ?? "").trim().toLowerCase() === "invite_only" ? "invite_only" : "open";

export const allowedSignupDomains = () =>
  (process.env.ALLOWED_SIGNUP_DOMAINS ?? "")
    .split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
