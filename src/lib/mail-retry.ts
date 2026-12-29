/**
 * Which mail failures are worth a second try.
 *
 * Sending is the one step that depends on somebody else's service, and a
 * mail server has two quite different ways of saying no. A 4xx means "not
 * now, ask again"; a 5xx means "no, and asking again will not help". Treating
 * the first like the second is how a relay's momentary refusal becomes a
 * person who cannot sign in and an operator sent to check a configuration
 * that is correct — which is exactly what `EHLO [127.0.0.1]` did here before
 * src/lib/ehlo-name.ts was written. That greeting is fixed; the next
 * transient refusal will come from somewhere else.
 *
 * The shapes below were read off nodemailer rather than guessed, by pointing
 * it at a server written to fail in each way:
 *
 *   421 at EHLO, server hangs up   code ECONNECTION  responseCode 421
 *   451 at MAIL FROM               code EENVELOPE    responseCode 451
 *   550 at RCPT TO                 code EENVELOPE    responseCode 550
 *   connection refused             code ESOCKET      responseCode undefined
 *   server never greets            code ETIMEDOUT    responseCode undefined
 *   body sent, server dies         code ECONNECTION  responseCode undefined
 *
 * The last two lines of that table are the same shape as each other, and
 * that is the one thing this cannot tell apart: when the connection dies
 * with no reply, the message may already have been accepted, so a retry may
 * deliver it twice. We retry anyway. Every message this application sends is
 * composed once and handed here, so a duplicate is the same sign-in link or
 * the same invitation arriving twice, not a second action — against which
 * the alternative is somebody locked out of their own account.
 */

/** The parts of a nodemailer error this rule reads. */
export type SendFailure = {
  /** The SMTP status, when the conversation got far enough to have one. */
  responseCode?: number | null;
  /** Nodemailer's own classification: ECONNECTION, ESOCKET, EAUTH, … */
  code?: string | null;
};

/**
 * Connection-level failures, where the server never gave a status at all.
 * Each is a reason to think the next attempt could do better: a relay being
 * restarted, a DNS blip, a network that was briefly not there.
 */
const TRANSIENT_CODES = new Set(["ECONNECTION", "ESOCKET", "ETIMEDOUT", "ECONNRESET", "EDNS"]);

export function worthRetrying(failure: SendFailure): boolean {
  const status = failure.responseCode ?? undefined;

  // A status is the server's own answer, and it outranks anything else:
  // nodemailer labels the 421 case ECONNECTION, because the server hung up,
  // but the server did say 421 first and 421 means try again.
  if (typeof status === "number") {
    if (status >= 400 && status < 500) return true;
    // 5xx is a refusal on the merits — the recipient, the sender, the
    // credentials, the content. Asking again just sends it again.
    return false;
  }

  // Bad credentials are not a network problem even when they arrive without
  // a status, and retrying them can get an account locked.
  if (failure.code === "EAUTH") return false;

  return TRANSIENT_CODES.has(failure.code ?? "");
}

/**
 * How long to wait before attempt n+1, in milliseconds.
 *
 * Somebody is watching a button that says "Sending…" while this runs, so the
 * budget is small on purpose. Two short pauses are enough for the kind of
 * refusal that is worth retrying at all — a relay that said "later" means
 * seconds, not minutes — and anything longer is a page that appears to have
 * hung.
 */
const BACKOFF_MS = [400, 1500];

/** Attempts in total, first included. */
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1;

export function backoffMs(attemptJustFailed: number): number {
  return BACKOFF_MS[attemptJustFailed - 1] ?? 0;
}

/** The most time the retries can add before the page gives an answer. */
export function worstCaseDelayMs(): number {
  return BACKOFF_MS.reduce((a, b) => a + b, 0);
}
