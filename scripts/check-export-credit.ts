/**
 * The credit line on an exported title page.
 *
 * Two things have to stay true and they pull against each other. It has to
 * be there by default, because it is the only place the tool is named to the
 * auditors and customers who read the finished document — the one audience
 * that would actually want it. And it has to come off when asked, because
 * Apache-2.0 asks nothing of the output and a credit you cannot remove is
 * helping itself to more than the licence does.
 */
import { exportCredit, EXPORT_CREDIT } from "../src/lib/features";

let failed = 0;
const check = (what: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}`);
  if (!ok) console.log(`        wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
};

check("on when nothing is set", exportCredit({}), EXPORT_CREDIT);
check("on when the variable is empty", exportCredit({ SDD_EXPORT_CREDIT: "" }), EXPORT_CREDIT);
check("off on an exact false", exportCredit({ SDD_EXPORT_CREDIT: "false" }), null);
check("off however it is cased", exportCredit({ SDD_EXPORT_CREDIT: " FALSE " }), null);
check("on for anything else", exportCredit({ SDD_EXPORT_CREDIT: "true" }), EXPORT_CREDIT);
// "no" and "0" read as off to a human, and do nothing here. That is a choice:
// one spelling, documented, rather than a guessing game about which words work.
check("on for a near miss, which the docs name", exportCredit({ SDD_EXPORT_CREDIT: "no" }), EXPORT_CREDIT);

// It names the tool and where to find it, or it is not doing its job.
check("names the tool", EXPORT_CREDIT.includes("SDD Forge"), true);
check("says where to find it", EXPORT_CREDIT.includes("orbitalz.com/sdd"), true);
check("says it is open source", EXPORT_CREDIT.includes("open-source"), true);
// Management signs this document. A credit that claims authorship of it
// would be a false statement on a SOC 2 deliverable.
check("claims no authorship", /\b(generated|written|created|authored) by\b/i.test(EXPORT_CREDIT), false);

console.log(failed ? `\n${failed} failed` : "\nall good");
process.exit(failed ? 1 : 0);
