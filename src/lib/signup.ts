/**
 * Who is allowed to ask for a sign-in link.
 *
 * A pure decision, kept apart from the action that calls it so it can be read in
 * one sitting and tested without a database. Every path returns the reason, and
 * the reasons are written to be shown to the person — an access rule nobody can
 * understand generates support mail rather than security.
 */
import { isConsumerEmailDomain } from "./free-email-domains";

export type SignupMode = "open" | "business_email" | "invite_only";

export type SignupInput = {
  email: string;
  mode: SignupMode;
  /** Domains that are always allowed, whatever the mode. */
  allowedDomains: string[];
  /** Consumer or throwaway domains this installation blocks on top of the built-in list. */
  extraBlockedDomains?: string[];
  hasAccount: boolean;
  hasInvitation: boolean;
};

export type SignupDecision = { allowed: true } | { allowed: false; reason: string };

export function maySignIn(input: SignupInput): SignupDecision {
  const domain = input.email.split("@")[1]?.toLowerCase() ?? "";
  if (!domain) return { allowed: false, reason: "That does not look like an email address." };

  // Somebody already has an account here, or somebody with the authority to do
  // it invited them. Either outranks every rule below — including the consumer
  // mailbox check, because a deliberate invitation is a decision a person made.
  if (input.hasAccount) return { allowed: true };
  if (input.hasInvitation) return { allowed: true };

  if (input.allowedDomains.includes(domain)) return { allowed: true };

  if (input.mode === "open") return { allowed: true };

  if (input.mode === "invite_only") {
    return {
      allowed: false,
      reason: "This installation is invite-only. Ask whoever runs it to invite you, and " +
              "use the link in that email rather than this form.",
    };
  }

  // business_email
  if (isConsumerEmailDomain(domain, input.extraBlockedDomains ?? [])) {
    return {
      allowed: false,
      reason: `Please sign in with your work email address. ${domain} is a personal mailbox, ` +
              `and this tool is for the company being audited. If your company genuinely uses ` +
              `${domain}, ask somebody here to send you an invitation instead.`,
    };
  }

  return { allowed: true };
}
