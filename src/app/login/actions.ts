"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invitations, loginTokens, platformInvites, users } from "@/db/schema";
import { allowedSignupDomains, extraBlockedEmailDomains, printLoginLinksOnPage,
         signupMode } from "@/lib/features";
import { mayPrintLinkOnPage } from "@/lib/login-link";
import { maySignIn } from "@/lib/signup";
import { newId, newToken } from "@/lib/ids";
import { magicLinkEmail, sendMail } from "@/lib/mail";

export type LoginState = { error?: string; sent?: string; devLink?: string };

export async function requestLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "That does not look like an email address." };
  }

  // Existing account or a live invitation: either gets you in whatever the mode,
  // so both are looked up before the decision rather than inside it.
  const [known] = await db.select({ id: users.id }).from(users)
    .where(eq(users.email, email)).limit(1);
  let invited: { id: string } | null = null;
  if (!known) {
    // Either kind of invitation opens the door: joining a description that
    // exists, or bringing a new organisation on.
    const [toProject] = await db.select({ id: invitations.id }).from(invitations)
      .where(and(
        eq(invitations.email, email),
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
      )).limit(1);
    const [toPlatform] = toProject ? [null] : await db.select({ id: platformInvites.id })
      .from(platformInvites)
      .where(and(
        eq(platformInvites.email, email),
        isNull(platformInvites.acceptedAt),
        isNull(platformInvites.revokedAt),
        gt(platformInvites.expiresAt, new Date()),
      )).limit(1);
    invited = toProject ?? toPlatform ?? null;
  }

  const decision = maySignIn({
    email,
    mode: signupMode(),
    allowedDomains: allowedSignupDomains(),
    extraBlockedDomains: extraBlockedEmailDomains(),
    hasAccount: Boolean(known),
    hasInvitation: Boolean(invited),
  });
  if (!decision.allowed) return { error: decision.reason };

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

  if (!res.delivered) {
    // Anyone can type anyone's address into this form, so whether the link
    // may appear on the page is a decision in its own right, taken by a rule
    // that can be read and asserted rather than by the shape of an if.
    const exposure = mayPrintLinkOnPage({
      failure: res.reason,
      isProduction: process.env.NODE_ENV === "production",
      explicitlyAllowed: printLoginLinksOnPage(),
    });
    if (!exposure.show) return { error: exposure.reason };
    return { sent: email, devLink: url };
  }

  return { sent: email };
}
