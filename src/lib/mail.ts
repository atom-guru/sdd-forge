/**
 * Email. SES (or any SMTP) in production; the terminal in development, so a
 * self-hoster can sign in before they have configured mail at all.
 */
import os from "node:os";
import nodemailer from "nodemailer";
import { ehloName } from "./ehlo-name";
import { MAX_ATTEMPTS, backoffMs, worthRetrying } from "./mail-retry";

const from = process.env.MAIL_FROM ?? "SDD Forge <no-reply@localhost>";

function machineName() {
  try {
    return os.hostname();
  } catch {
    return undefined;
  }
}

function transport() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  // Left to itself nodemailer greets the server as `[127.0.0.1]` whenever
  // this machine's hostname is not fully qualified, which inside a container
  // it never is. See src/lib/ehlo-name.ts for what that costs.
  const name = ehloName({
    configured: process.env.SMTP_EHLO_NAME,
    hostname: machineName(),
    mailFrom: from,
  });
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    ...(name ? { name } : {}),
    // Nodemailer waits two minutes for a connection and ten for a socket by
    // default, which is a sensible choice for a queue and a wrong one here:
    // somebody is watching a button while this runs, and a retry on top of
    // those defaults would hold the page open for half an hour. A relay that
    // has not answered in ten seconds is not about to.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

export type MailResult =
  | { delivered: true }
  | { delivered: false; reason: "not_configured" | "failed"; error?: string };

/**
 * Never throws.
 *
 * Sending is the one step that depends on somebody else's service, and the
 * caller has usually already done something durable by the time it runs — the
 * sign-in token exists, the invitation row is written. Letting a rejected
 * message escape as an exception turns a mail problem into a server error page
 * for the person signing in, which tells them nothing and loses the link.
 */
export async function sendMail(
  to: string, subject: string, text: string, html?: string,
): Promise<MailResult> {
  const t = transport();
  if (!t) {
    // Not an error. Without SMTP configured the link goes to the server log,
    // which is exactly what you want on a laptop and never in production.
    console.log("\n─── email not sent (SMTP_HOST is not set) ───");
    console.log(`to:      ${to}`);
    console.log(`subject: ${subject}`);
    console.log(text);
    console.log("────────────────────────────────────────────\n");
    return { delivered: false, reason: "not_configured" };
  }
  // SES records per-message events — sent, delivered, bounced, complained —
  // only against a configuration set, and over SMTP this header is what puts
  // a message in one. Without it the only evidence is an aggregate count,
  // which cannot answer the question people actually ask: did the invitation
  // reach that person. Left unset by a self-hoster, and ignored by any SMTP
  // provider that is not SES.
  const configurationSet = process.env.SES_CONFIGURATION_SET?.trim();

  let message = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await t.sendMail({
        from, to, subject, text, html,
        ...(configurationSet ? { headers: { "X-SES-CONFIGURATION-SET": configurationSet } } : {}),
      });
      // Worth a line of its own: it says the relay is refusing some of the
      // time, which is invisible from the outside once the retry hides it.
      if (attempt > 1) console.log(`email to ${to} sent on attempt ${attempt}`);
      return { delivered: true };
    } catch (err) {
      message = (err as Error).message ?? String(err);
      const failure = err as { responseCode?: number; code?: string };
      if (attempt === MAX_ATTEMPTS || !worthRetrying(failure)) break;
      console.warn(
        `email to ${to} refused on attempt ${attempt} ` +
        `(${failure.code ?? "no code"}${failure.responseCode ? ` ${failure.responseCode}` : ""}), ` +
        `trying again: ${message.split("\n")[0]}`,
      );
      await new Promise((r) => setTimeout(r, backoffMs(attempt)));
    }
  }

  // Logged in full so an operator can see the provider's own words, and so a
  // link that could not be delivered is at least recoverable from the log.
  console.error("\n─── email could not be sent ───");
  console.error(`to:      ${to}`);
  console.error(`from:    ${from}`);
  console.error(`reason:  ${message}`);
  console.error(text);
  console.error("───────────────────────────────\n");
  return { delivered: false, reason: "failed", error: message };
}

export function magicLinkEmail(url: string, orgName?: string) {
  const where = orgName ? ` to ${orgName}` : "";
  return {
    subject: `Your sign-in link${where}`,
    text: `Sign in${where}:\n\n${url}\n\nThe link works once and expires in 30 minutes. If you did not ask for it, ignore this email.`,
  };
}

export function inviteEmail(input: {
  url: string; orgName: string; projectName?: string; inviterName: string;
  role: string; sections?: string[] | null; message?: string | null;
}) {
  const scope = input.sections?.length
    ? `You have been asked to help with these sections:\n${input.sections.map((s) => `  • ${s}`).join("\n")}\n\n`
    : "";
  return {
    subject: `${input.inviterName} asked for your help with ${input.projectName ?? input.orgName}`,
    text:
      `${input.inviterName} is preparing ${input.projectName ?? "a SOC 2 system description"} at ${input.orgName} ` +
      `and has invited you as ${input.role}.\n\n` +
      (input.message ? `They wrote:\n\n  ${input.message}\n\n` : "") +
      scope +
      `Open it here:\n\n${input.url}\n\n` +
      `The link is for you alone and expires in 14 days. You do not need a password.`,
  };
}

export function platformInviteEmail(input: {
  url: string; inviterName: string; quota: number | null; note?: string | null;
}) {
  const allowance = input.quota === null
    ? "You can create as many system descriptions as you need."
    : `Your account is set up for ${input.quota} system description${input.quota === 1 ? "" : "s"} — ` +
      `normally one per report period. Ask if you need more.`;
  return {
    subject: "Your access to SDD Forge",
    text:
      `${input.inviterName} has set you up with SDD Forge, a tool for writing the system ` +
      `description in a SOC 2 report.\n\n` +
      (input.note ? `They wrote:\n\n  ${input.note}\n\n` : "") +
      `Open it here:\n\n${input.url}\n\n` +
      `${allowance}\n\n` +
      `The link is for you alone and expires in 30 days. You do not need a password — ` +
      `signing in is always a link sent to this address.`,
  };
}
