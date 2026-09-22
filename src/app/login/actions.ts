"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { loginTokens } from "@/db/schema";
import { newId, newToken } from "@/lib/ids";
import { magicLinkEmail, sendMail } from "@/lib/mail";

export type LoginState = { error?: string; sent?: string; devLink?: string };

export async function requestLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { error: "That does not look like an email address." };
  }

  const allowed = (process.env.ALLOWED_SIGNUP_DOMAINS ?? "")
    .split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(email.split("@")[1])) {
    // Say which domains are allowed — this is a self-hosted tool, not a public
    // service, and a vague error here only wastes somebody's afternoon.
    return { error: `This installation only accepts addresses at ${allowed.join(", ")}.` };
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
