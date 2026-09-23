/**
 * The person who runs a hosted installation.
 *
 * Not a role in the database: an operator is whoever the server says it is, by
 * email address, in OPERATOR_EMAILS. That keeps the escalation path outside the
 * application — nobody can grant it to themselves through the interface, because
 * the interface has no way to write it.
 *
 * A self-hosted install can leave it unset and never see the screen.
 */
export const operatorEmails = () =>
  (process.env.OPERATOR_EMAILS ?? "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export const isOperator = (email: string | null | undefined) => {
  const list = operatorEmails();
  return list.length > 0 && list.includes((email ?? "").trim().toLowerCase());
};

/**
 * Descriptions an organisation may hold when nothing else says otherwise.
 * Unset means no limit, which is right for self-hosting and wrong for a free
 * hosted service.
 */
export function defaultProjectQuota(): number | null {
  const raw = (process.env.DEFAULT_PROJECT_QUOTA ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function quotaMessage(quota: number, used: number) {
  return (
    `This organisation is set up for ${quota} system description${quota === 1 ? "" : "s"} ` +
    `and already has ${used}. A new period is normally a new description, so if you have ` +
    `rolled into next year, ask whoever invited you to raise the limit.`
  );
}
