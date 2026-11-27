/**
 * When a sign-in link may appear on the page, asserted.
 *
 * This is the rule that decides whether the login form hands a working
 * sign-in link to whoever typed an address into it. It was once "whenever
 * mail did not go out", which on a production installation with no SMTP
 * configured meant anybody could sign in as anybody — including as an
 * address that already had an account, which lands in that account's
 * organisation. The convenience it exists for is real, so the rule keeps it
 * and makes it deliberate instead of accidental.
 *
 *   npm run check:login-link-exposure
 */
import { mayPrintLinkOnPage, type MailFailure } from "../src/lib/login-link";

type Case = {
  what: string;
  failure: MailFailure;
  isProduction: boolean;
  explicitlyAllowed: boolean;
  show: boolean;
};

const CASES: Case[] = [
  // The hole this rule was written for.
  { what: "production, no mail server configured",
    failure: "not_configured", isProduction: true, explicitlyAllowed: false, show: false },

  // A laptop. The link on the page is the only way in before mail exists.
  { what: "development, no mail server configured",
    failure: "not_configured", isProduction: false, explicitlyAllowed: false, show: true },

  // A self-hoster who read what the variable does and set it anyway.
  { what: "production, printing asked for on purpose",
    failure: "not_configured", isProduction: true, explicitlyAllowed: true, show: true },

  // A mail server that exists and rejected the message is not the same
  // thing as no mail server. The installation can send, so the page never
  // gets the link — in any environment, however the flags are set.
  { what: "production, mail configured but sending failed",
    failure: "failed", isProduction: true, explicitlyAllowed: false, show: false },
  { what: "production, sending failed, printing asked for",
    failure: "failed", isProduction: true, explicitlyAllowed: true, show: false },
  { what: "development, sending failed",
    failure: "failed", isProduction: false, explicitlyAllowed: false, show: false },
];

let failures = 0;
for (const c of CASES) {
  const got = mayPrintLinkOnPage({
    failure: c.failure,
    isProduction: c.isProduction,
    explicitlyAllowed: c.explicitlyAllowed,
  });
  if (got.show !== c.show) {
    console.error(
      `FAIL  ${c.what}: got ${got.show ? "shown" : "withheld"}, ` +
      `expected ${c.show ? "shown" : "withheld"}`,
    );
    failures++;
  }
  // A withheld link has to say something a person can act on, or the page
  // is a dead end and the operator never learns why.
  if (!got.show && got.reason.length < 40) {
    console.error(`FAIL  ${c.what}: withheld with no usable explanation`);
    failures++;
  }
}

console.log(`${CASES.length - failures}/${CASES.length} link exposure rules correct`);
if (failures) {
  console.error(`\n${failures} failure${failures === 1 ? "" : "s"}.`);
  process.exit(1);
}
console.log("\nLinks are emailed, not printed — unless there is no mail server and somebody said so.");
