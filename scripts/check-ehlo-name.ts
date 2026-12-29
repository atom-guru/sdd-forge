/**
 * What this installation calls itself when it greets a mail server.
 *
 * The case that matters is the container: a hostname like `465d2ff6a026`,
 * which nodemailer discards as not fully qualified and replaces with
 * `[127.0.0.1]`. Google's relay refuses that greeting about one time in
 * five, and refuses it before reading anything else, so the mail
 * configuration an operator then goes and checks is correct in every detail.
 *
 *   npm run check:ehlo-name
 */
import { ehloName } from "../src/lib/ehlo-name";

type Case = {
  what: string;
  configured?: string | null;
  hostname?: string | null;
  mailFrom?: string | null;
  expect: string | undefined;
};

const CASES: Case[] = [
  // The bug. A container id is one label, so the sender's domain is what is
  // left that a relay will believe.
  { what: "container id, MAIL_FROM with a display name",
    hostname: "465d2ff6a026", mailFrom: "SDD Forge <hello@orbitalz.com>",
    expect: "orbitalz.com" },
  { what: "container id, bare MAIL_FROM",
    hostname: "465d2ff6a026", mailFrom: "hello@orbitalz.com",
    expect: "orbitalz.com" },

  // A machine with a name of its own keeps it: this is nodemailer's own
  // behaviour, and there is nothing to improve on.
  { what: "a real hostname",
    hostname: "mail.example.com", mailFrom: "SDD Forge <hello@orbitalz.com>",
    expect: "mail.example.com" },

  // Set on purpose, taken as written, whatever else is true.
  { what: "SMTP_EHLO_NAME set",
    configured: "smtp.corp.example", hostname: "mail.example.com",
    mailFrom: "hello@orbitalz.com", expect: "smtp.corp.example" },
  { what: "SMTP_EHLO_NAME set, blank is not set",
    configured: "   ", hostname: "465d2ff6a026", mailFrom: "hello@orbitalz.com",
    expect: "orbitalz.com" },

  // Names that are not names. Each has to fall through rather than be sent.
  { what: "hostname is an address literal",
    hostname: "[127.0.0.1]", mailFrom: "hello@orbitalz.com", expect: "orbitalz.com" },
  { what: "hostname is an IPv4 address",
    hostname: "172.18.0.7", mailFrom: "hello@orbitalz.com", expect: "orbitalz.com" },
  { what: "hostname is localhost",
    hostname: "localhost", mailFrom: "hello@orbitalz.com", expect: "orbitalz.com" },

  // The laptop default. MAIL_FROM is `no-reply@localhost`, which is no more
  // a name than the hostname was, so nodemailer keeps its own guess — and on
  // a laptop there is no SMTP_HOST, so nothing is greeted at all.
  { what: "nothing usable anywhere",
    hostname: "465d2ff6a026", mailFrom: "SDD Forge <no-reply@localhost>",
    expect: undefined },
  { what: "no MAIL_FROM at all",
    hostname: "465d2ff6a026", mailFrom: null, expect: undefined },
  { what: "MAIL_FROM is not an address",
    hostname: "465d2ff6a026", mailFrom: "SDD Forge", expect: undefined },
];

let failures = 0;
for (const c of CASES) {
  const got = ehloName({
    configured: c.configured,
    hostname: c.hostname,
    mailFrom: c.mailFrom,
  });
  if (got !== c.expect) {
    console.error(`FAIL  ${c.what}: got ${got ?? "nothing"}, expected ${c.expect ?? "nothing"}`);
    failures++;
  }
}

// Whatever it returns is going out on the wire as `EHLO <name>`, so it has
// to be a hostname and nothing else. A space would end the command and make
// the rest of the line a second argument; a newline would make it a second
// command entirely.
for (const c of CASES) {
  const got = ehloName({ configured: c.configured, hostname: c.hostname, mailFrom: c.mailFrom });
  if (got !== undefined && !/^[A-Za-z0-9.\-[\]:]+$/.test(got)) {
    console.error(`FAIL  ${c.what}: ${JSON.stringify(got)} is not safe to put after EHLO`);
    failures++;
  }
}

console.log(`${CASES.length - failures}/${CASES.length} greetings correct`);
if (failures) {
  console.error(`\n${failures} failure${failures === 1 ? "" : "s"}.`);
  process.exit(1);
}
console.log("\nA name a relay will believe, or nodemailer's own — never [127.0.0.1] by accident.");
