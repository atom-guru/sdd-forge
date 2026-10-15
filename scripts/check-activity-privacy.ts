/**
 * The operator's activity view must report counts and times, and nothing that
 * says who.
 *
 * audit_log holds the invited email address in `target`, the actor, free-form
 * meta and the caller's IP. The operator of this installation is an audit firm
 * and the tenants are its clients, so the summary aggregates and selects none
 * of those. This plants a recognisable address in every one of those columns
 * and then asserts it cannot be reached through the view — a guard against
 * somebody later widening the select to "just add one more field".
 *
 *   npm run check:activity-privacy
 */
import "dotenv/config";
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import { auditLog } from "../src/db/schema";
import { newId } from "../src/lib/ids";
import { ACTIVITY_FIELDS, loadActivity } from "../src/lib/activity";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url)) {
  console.error("check:activity-privacy writes test rows and only runs against a local database.");
  process.exit(1);
}

const SECRET_EMAIL = `nobody-should-see-${Date.now()}@private.test`;
const SECRET_IP = "203.0.113.77";
const ORG_A = `org_probe_a_${Date.now()}`;
const ORG_B = `org_probe_b_${Date.now()}`;
let failures = 0;

function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

async function plant(orgId: string, action: string, times: number) {
  for (let i = 0; i < times; i++) {
    await db.insert(auditLog).values({
      id: newId("log"), orgId, action,
      target: SECRET_EMAIL,
      actorId: `usr_secret_${i}`,
      meta: { invitedEmail: SECRET_EMAIL, note: "confidential" },
      ip: SECRET_IP,
    });
  }
}

async function main() {
  console.log("Planting audit rows that carry an address in every identifying column:");
  await plant(ORG_A, "invitation_sent", 3);
  await plant(ORG_A, "invitation_accepted", 1);
  await plant(ORG_B, "section_saved", 5);

  const rows = await loadActivity(30);
  const mine = rows.filter((r) => r.orgId === ORG_A || r.orgId === ORG_B);

  console.log("\nThe counts are right:");
  const sent = mine.find((r) => r.orgId === ORG_A && r.action === "invitation_sent");
  const accepted = mine.find((r) => r.orgId === ORG_A && r.action === "invitation_accepted");
  const saved = mine.find((r) => r.orgId === ORG_B && r.action === "section_saved");
  check("three invitations sent", sent?.n, 3);
  check("one accepted", accepted?.n, 1);
  check("five sections written, in the other organisation", saved?.n, 5);
  check("a timestamp comes back", sent?.last instanceof Date, true);

  console.log("\nAnd nothing identifying comes back:");
  const blob = JSON.stringify(mine);
  check("the address appears nowhere", blob.includes(SECRET_EMAIL), false);
  check("no part of it either", blob.includes("nobody-should-see"), false);
  check("the actor does not appear", blob.includes("usr_secret"), false);
  check("the IP does not appear", blob.includes(SECRET_IP), false);
  check("meta does not appear", blob.includes("confidential"), false);
  check("no stray @ in the whole result", /@/.test(blob), false);

  const keys = [...new Set(mine.flatMap((r) => Object.keys(r)))].sort();
  check("the row carries exactly the declared fields", keys, [...ACTIVITY_FIELDS].sort());

  await db.delete(auditLog).where(inArray(auditLog.orgId, [ORG_A, ORG_B]));
  const left = await db.select({ id: auditLog.id }).from(auditLog).where(eq(auditLog.orgId, ORG_A));
  check("test rows cleaned up", left.length, 0);

  console.log(failures ? `\n${failures} FAILED` : `\nAll correct.`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
