/**
 * Email. SES (or any SMTP) in production; the terminal in development, so a
 * self-hoster can sign in before they have configured mail at all.
 */
import nodemailer from "nodemailer";

const from = process.env.MAIL_FROM ?? "SDD Forge <no-reply@localhost>";

function transport() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

export async function sendMail(to: string, subject: string, text: string, html?: string) {
  const t = transport();
  if (!t) {
    // Not an error. Without SMTP configured the link goes to the server log,
    // which is exactly what you want on a laptop and never in production.
    console.log("\n─── email not sent (SMTP_HOST is not set) ───");
    console.log(`to:      ${to}`);
    console.log(`subject: ${subject}`);
    console.log(text);
    console.log("────────────────────────────────────────────\n");
    return { delivered: false as const };
  }
  await t.sendMail({ from, to, subject, text, html });
  return { delivered: true as const };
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
