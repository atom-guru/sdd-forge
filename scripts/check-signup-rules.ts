/**
 * Who gets in, asserted.
 *
 * The rule decides whether a stranger can reach an installation, and the
 * expensive mistake is not letting somebody in who should not be — it is turning
 * away a real company because their domain happened to share a word with a
 * webmail provider. Both directions are checked.
 *
 *   npm run check:signup-rules
 */
import { maySignIn, type SignupMode } from "../src/lib/signup";

type Case = {
  what: string;
  email: string;
  mode: SignupMode;
  allowed: boolean;
  hasAccount?: boolean;
  hasInvitation?: boolean;
  allowedDomains?: string[];
};

const CASES: Case[] = [
  // A company address is the whole point.
  { what: "work address", email: "varun@atomaudits.com", mode: "business_email", allowed: true },
  { what: "work address, other domain", email: "cto@northwind.io", mode: "business_email", allowed: true },

  // Companies whose domain looks like a webmail brand. These must not be blocked.
  { what: "Meta's own domain", email: "eng@meta.com", mode: "business_email", allowed: true },
  { what: "Orange's own domain", email: "eng@orange.com", mode: "business_email", allowed: true },
  { what: "Web.com", email: "ops@web.com", mode: "business_email", allowed: true },
  { what: "a company on Microsoft 365", email: "cfo@contoso.com", mode: "business_email", allowed: true },

  // Consumer mailboxes.
  { what: "gmail", email: "someone@gmail.com", mode: "business_email", allowed: false },
  { what: "consumer outlook", email: "someone@outlook.com", mode: "business_email", allowed: false },
  { what: "hotmail, French variant", email: "someone@hotmail.fr", mode: "business_email", allowed: false },
  { what: "yahoo, UK variant", email: "someone@yahoo.co.uk", mode: "business_email", allowed: false },
  { what: "icloud", email: "someone@icloud.com", mode: "business_email", allowed: false },
  { what: "proton", email: "someone@proton.me", mode: "business_email", allowed: false },
  { what: "mail.ru", email: "someone@mail.ru", mode: "business_email", allowed: false },
  { what: "an ISP mailbox", email: "someone@comcast.net", mode: "business_email", allowed: false },

  // Throwaway addresses.
  { what: "mailinator", email: "x@mailinator.com", mode: "business_email", allowed: false },
  { what: "10 minute mail", email: "x@10minutemail.com", mode: "business_email", allowed: false },
  { what: "yopmail", email: "x@yopmail.com", mode: "business_email", allowed: false },

  // A person outranks the rule.
  { what: "gmail, but invited", email: "consultant@gmail.com", mode: "business_email",
    allowed: true, hasInvitation: true },
  { what: "gmail, but already has an account", email: "consultant@gmail.com", mode: "business_email",
    allowed: true, hasAccount: true },
  { what: "gmail, but explicitly allowlisted", email: "x@gmail.com", mode: "business_email",
    allowed: true, allowedDomains: ["gmail.com"] },

  // invite_only turns away even a good company address.
  { what: "work address, no invitation", email: "cto@northwind.io", mode: "invite_only", allowed: false },
  { what: "work address, with invitation", email: "cto@northwind.io", mode: "invite_only",
    allowed: true, hasInvitation: true },
  { what: "allowlisted domain", email: "varun@atomaudits.com", mode: "invite_only",
    allowed: true, allowedDomains: ["atomaudits.com"] },

  // open lets everyone through, which is the point of it.
  { what: "gmail on an open install", email: "x@gmail.com", mode: "open", allowed: true },
];

let failures = 0;
for (const c of CASES) {
  const decision = maySignIn({
    email: c.email,
    mode: c.mode,
    allowedDomains: c.allowedDomains ?? [],
    hasAccount: c.hasAccount ?? false,
    hasInvitation: c.hasInvitation ?? false,
  });
  if (decision.allowed !== c.allowed) {
    console.error(
      `FAIL  [${c.mode}] ${c.what} <${c.email}>: ` +
      `got ${decision.allowed ? "allowed" : "blocked"}, expected ${c.allowed ? "allowed" : "blocked"}`,
    );
    failures++;
  }
}

console.log(`${CASES.length - failures}/${CASES.length} sign-in rules correct`);
if (failures) {
  console.error(`\n${failures} failure${failures === 1 ? "" : "s"}.`);
  process.exit(1);
}
console.log("\nCompany addresses in, consumer mailboxes out, invitations override both.");
