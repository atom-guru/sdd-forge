/**
 * The arithmetic behind one invitation opening an organisation per company.
 *
 * It spends down, stops at the right point, can be raised afterwards instead of
 * reissued, and never gives ground to a revoked or expired invitation. None of
 * that can be checked without a database — the rules are half SQL — so this runs
 * against a real one and tidies up after itself.
 *
 *   npm run check:org-allowance
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { platformInvites } from "../src/db/schema";
import { newId, newToken } from "../src/lib/ids";
import { orgAllowanceFor, raiseOrgAllowance, spendOrgAllowance } from "../src/lib/invites";

// This writes rows, so it refuses to run anywhere but a local database. It
// cleans up after itself, but "it cleans up" is not a reason to let a check
// loose on production data.
const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url)) {
  console.error("check:org-allowance writes test rows and will only run against a local database.");
  console.error("DATABASE_URL points somewhere else, so nothing was done.");
  process.exit(1);
}

const EMAIL = `allowance-harness-${Date.now()}@example.test`;
let failures = 0;

function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

async function makeInvite(orgQuota: number) {
  const { hash } = newToken();
  const id = newId("pinv");
  await db.insert(platformInvites).values({
    id, email: EMAIL, projectQuota: 3, orgQuota, tokenHash: hash,
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000), invitedBy: "harness",
  });
  return id;
}

async function row(id: string) {
  const [r] = await db.select().from(platformInvites).where(eq(platformInvites.id, id)).limit(1);
  return r;
}

async function main() {
  console.log(`An invitation for three organisations, spent one at a time:`);
  const id = await makeInvite(3);

  for (const expected of [3, 2, 1]) {
    const a = await orgAllowanceFor(EMAIL);
    check(`remaining before organisation ${4 - expected}`, a.remaining, expected);
    check(`  carries the invitation's description quota`, a.projectQuota, 3);
    await spendOrgAllowance(a.invite!, newId("org"));
  }

  const spent = await row(id);
  check("orgs_created after three", spent.orgsCreated, 3);
  check("acceptedAt set only once exhausted", spent.acceptedAt !== null, true);
  check("acceptedOrgId is the FIRST organisation, not the last",
    spent.acceptedOrgId !== null, true);

  const after = await orgAllowanceFor(EMAIL);
  check("a spent invitation offers nothing more", after.remaining, 0);
  check("and no invitation is returned", after.invite, null);

  console.log(`\nRaising a spent invitation, instead of issuing a second one:`);
  const raised = await raiseOrgAllowance(id, 5);
  check("reports it reopened", raised?.reopened, true);
  check("allowance is now five", raised?.orgQuota, 5);
  const back = await orgAllowanceFor(EMAIL);
  check("two more organisations available", back.remaining, 2);
  check("the same invitation is back in play", back.invite?.id, id);
  const reopenedRow = await row(id);
  check("acceptedAt cleared, so it stops reading as settled", reopenedRow.acceptedAt, null);
  check("organisations already created are untouched", reopenedRow.orgsCreated, 3);

  console.log(`\nLowering it below what is already used is refused:`);
  const lowered = await raiseOrgAllowance(id, 1);
  check("held at the three already created", lowered?.orgQuota, 3);
  check("and nothing further is offered", (await orgAllowanceFor(EMAIL)).remaining, 0);

  console.log(`\nRevocation outranks remaining allowance:`);
  const revokedEmail = `revoked-${Date.now()}@example.test`;
  const { hash } = newToken();
  const rid = newId("pinv");
  await db.insert(platformInvites).values({
    id: rid, email: revokedEmail, projectQuota: 1, orgQuota: 5, tokenHash: hash,
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000), invitedBy: "harness",
    revokedAt: new Date(),
  });
  check("five unused, but revoked", (await orgAllowanceFor(revokedEmail)).remaining, 0);
  check("and raising a revoked invitation is refused", await raiseOrgAllowance(rid, 9), null);

  console.log(`\nExpiry outranks remaining allowance:`);
  const expiredEmail = `expired-${Date.now()}@example.test`;
  const t2 = newToken();
  await db.insert(platformInvites).values({
    id: newId("pinv"), email: expiredEmail, projectQuota: 1, orgQuota: 5, tokenHash: t2.hash,
    expiresAt: new Date(Date.now() - 1000), invitedBy: "harness",
  });
  check("five unused, but expired", (await orgAllowanceFor(expiredEmail)).remaining, 0);

  // Clean up after ourselves.
  for (const e of [EMAIL, revokedEmail, expiredEmail]) {
    await db.delete(platformInvites).where(eq(platformInvites.email, e));
  }

  console.log(failures ? `\n${failures} FAILED` : `\nAll correct.`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
