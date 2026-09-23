"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invitations, loginTokens, users } from "@/db/schema";
import { allowedSignupDomains, signupMode } from "@/lib/features";
import { newId, newToken } from "@/lib/ids";
import { magicLinkEmail, sendMail } from "@/lib/mail";

export type LoginState = { error?: string; sent?: string; devLink?: string };

export async function requestLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "That does not look like an email address." };
  }

  const allowed = allowedSignupDomains();
  const atAllowedDomain = allowed.includes(email.split("@")[1]);

  if (allowed.length && !atAllowedDomain && signupMode() === "open") {
    // Say which domains are allowed — on a self-hosted install this is a
    // configuration mistake, and a vague error only wastes somebody's afternoon.
    return { error: `This installation only accepts addresses at ${allowed.join(", ")}.` };
  }

  if (signupMode() === "invite_only" && !atAllowedDomain) {
    // Three ways in: you already have an account, somebody invited you, or you
    // are at a domain this installation trusts.
    const [known] = await db.select({ id: users.id }).from(users)
      .where(eq(users.email, email)).limit(1);
    if (!known) {
      const [invited] = await db.select({ id: invitations.id }).from(invitations)
        .where(and(
          eq(invitations.email, email),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, new Date()),
        )).limit(1);
      if (!invited) {
        return {
          error: "This installation is invite-only. Ask whoever runs it to invite you, " +
                 "and use the link in that email rather than this form.",
        };
      }
    }
  }

  // One live link at a time, so a forwarded old email cannot be replayed.
  await db.update(loginTokens).set({ usedAt: new Date() })
    .where(and(eq(loginTokens.email, email), isNull(loginTokens.usedAt),
               gt(loginTokens.expiresAt, new Date())));

  const { raw, hash } = newToken();
  await db.insert(loginTokens).values({
    id: newId("lgn"), email, tokenHash: hash,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  const base = process.env.APP_URL ?? "http://localhost:3100";
  const url = `${base}/login/verify?token=${raw}`;
  const mail = magicLinkEmail(url);
  const res = await sendMail(email, mail.subject, mail.text);

  return {
    sent: email,
    devLink: res.delivered ? undefined : url,
  };
}
