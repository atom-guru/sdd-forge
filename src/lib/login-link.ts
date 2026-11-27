/**
 * Whether a sign-in link may be printed on the page instead of emailed.
 *
 * Anyone can type anyone's address into the sign-in form. So a page that
 * renders the link is not a convenience — it is a way in, and it works best
 * against the addresses that matter most, because an address that already
 * has an account signs you straight into that account.
 *
 * The convenience is real on a laptop: a self-hoster should be able to get
 * in before they have configured mail at all. So the rule is not "never",
 * it is "never by accident". A development build prints it; a production
 * build prints it only if somebody set SDD_PRINT_LOGIN_LINKS deliberately,
 * having read what it does.
 *
 * Kept pure and apart from the action, like the sign-up rule beside it, so
 * it can be asserted without a database or a mail server.
 */
export type MailFailure = "not_configured" | "failed";

export type LinkExposure =
  | { show: true }
  | { show: false; reason: string };

export function mayPrintLinkOnPage(input: {
  /** Why the message did not go out. */
  failure: MailFailure;
  /** NODE_ENV === "production". */
  isProduction: boolean;
  /** SDD_PRINT_LOGIN_LINKS was set on purpose. */
  explicitlyAllowed: boolean;
}): LinkExposure {
  // A configured mail server that rejected the message is a different thing
  // from no mail server at all. The installation CAN send, so the link goes
  // nowhere near the page — it is in the log, where the operator can reach
  // it and a stranger cannot.
  if (input.failure === "failed") {
    return {
      show: false,
      reason:
        "Your link was created but the email could not be sent. Whoever runs this " +
        "installation needs to look at the mail configuration — the reason is in the " +
        "server log, and the link is there too.",
    };
  }

  if (!input.isProduction) return { show: true };
  if (input.explicitlyAllowed) return { show: true };

  return {
    show: false,
    reason:
      "This installation cannot send email yet, so there is no way to get a sign-in " +
      "link to you. Whoever runs it needs to set SMTP_HOST. Until then every link is " +
      "written to the server log, and they can send you yours from there.",
  };
}
