/**
 * A refusal that means "later" gets another try. One that means "no" does not.
 *
 * Two halves. The first asserts the rule against the error shapes nodemailer
 * actually produces — read off it with a server written to fail each way,
 * not guessed from its documentation. The second asserts the behaviour, by
 * running sendMail against a mail server that refuses on purpose: that a
 * relay saying 421 once costs nobody anything, that a rejected recipient is
 * not asked about three times, and that when it really cannot be sent the
 * operator still gets the whole message in the log.
 *
 *   npm run check:mail-retry
 */
import net from "node:net";
import { MAX_ATTEMPTS, backoffMs, worstCaseDelayMs, worthRetrying } from "../src/lib/mail-retry";

let failures = 0;
const fail = (what: string) => { console.error(`FAIL  ${what}`); failures++; };

// ── The rule ────────────────────────────────────────────────────────────────

type Shape = { what: string; responseCode?: number; code?: string; retry: boolean };

const SHAPES: Shape[] = [
  // Measured. The first line is the failure this was written for: the server
  // said 421 and hung up, so nodemailer calls it a connection error while the
  // status is right there.
  { what: "421 at EHLO, server hangs up", code: "ECONNECTION", responseCode: 421, retry: true },
  { what: "451 at MAIL FROM", code: "EENVELOPE", responseCode: 451, retry: true },
  { what: "550 at RCPT TO", code: "EENVELOPE", responseCode: 550, retry: false },
  { what: "connection refused", code: "ESOCKET", retry: true },
  { what: "server never greets", code: "ETIMEDOUT", retry: true },
  { what: "body sent, server dies", code: "ECONNECTION", retry: true },

  // Not measured, reasoned: asking again cannot help, and for credentials it
  // can get the account locked.
  { what: "bad credentials", code: "EAUTH", retry: false },
  { what: "bad credentials with a status", code: "EAUTH", responseCode: 535, retry: false },
  { what: "message rejected on content", code: "EMESSAGE", responseCode: 552, retry: false },
  { what: "something unrecognised", code: "EWHATEVER", retry: false },
  { what: "nothing at all", retry: false },
];

for (const s of SHAPES) {
  const got = worthRetrying({ responseCode: s.responseCode, code: s.code });
  if (got !== s.retry) {
    fail(`${s.what}: ${got ? "retried" : "given up on"}, expected ${s.retry ? "a retry" : "no retry"}`);
  }
}

// Somebody is watching a button while this happens.
if (worstCaseDelayMs() > 3000) fail(`retries can add ${worstCaseDelayMs()}ms to a page`);
if (MAX_ATTEMPTS < 2 || MAX_ATTEMPTS > 4) fail(`${MAX_ATTEMPTS} attempts is not a bounded retry`);
if (backoffMs(MAX_ATTEMPTS) !== 0) fail("there is a pause after the last attempt, which nobody waits for");

// ── The behaviour ───────────────────────────────────────────────────────────

/** A mail server that fails the way you tell it to, and counts who calls. */
function refusingServer(plan: (connection: number) => "421" | "550" | "accept") {
  let connections = 0;
  const server = net.createServer((sock) => {
    const outcome = plan(++connections);
    sock.write("220 fake ESMTP\r\n");
    sock.on("data", (d) => {
      const line = d.toString();
      if (/^EHLO/i.test(line)) {
        if (outcome === "421") {
          sock.write("421-4.7.0 Try again later, closing connection. (EHLO)\r\n421 4.7.0 bye\r\n");
          sock.end();
          return;
        }
        sock.write("250-fake\r\n250 SMTPUTF8\r\n");
      } else if (/^MAIL FROM/i.test(line)) sock.write("250 ok\r\n");
      else if (/^RCPT TO/i.test(line)) {
        sock.write(outcome === "550" ? "550 5.1.1 No such user\r\n" : "250 ok\r\n");
      } else if (/^DATA/i.test(line)) sock.write("354 go ahead\r\n");
      else if (/^QUIT/i.test(line)) { sock.write("221 bye\r\n"); sock.end(); }
      else if (line.trim().endsWith(".")) sock.write("250 2.0.0 queued\r\n");
      else sock.write("250 ok\r\n");
    });
    sock.on("error", () => {});
  });
  return {
    listen: () => new Promise<number>((r) => server.listen(0, "127.0.0.1", () => r((server.address() as net.AddressInfo).port))),
    close: () => server.close(),
    get connections() { return connections; },
  };
}

process.env.MAIL_FROM = "SDD Forge <hello@example.com>";

/** sendMail talks to the console; keep what it said and keep it off ours. */
async function quietly<T>(run: () => Promise<T>): Promise<[T, string]> {
  const said: string[] = [];
  const keep = { log: console.log, warn: console.warn, error: console.error };
  const grab = (...a: unknown[]) => { said.push(a.join(" ")); };
  console.log = grab; console.warn = grab; console.error = grab;
  try { return [await run(), said.join("\n")]; }
  finally { Object.assign(console, keep); }
}

type SendMail = typeof import("../src/lib/mail").sendMail;

async function behaviour(
  sendMail: SendMail,
  what: string,
  plan: (n: number) => "421" | "550" | "accept",
  expect: { delivered: boolean; connections: number; logContains?: string },
) {
  const server = refusingServer(plan);
  const port = await server.listen();
  process.env.SMTP_HOST = "127.0.0.1";
  process.env.SMTP_PORT = String(port);
  process.env.SMTP_SECURE = "false";

  const started = Date.now();
  const [result, said] = await quietly(() => sendMail("someone@example.com", "Subject", "Body"));
  const took = Date.now() - started;
  server.close();

  if (result.delivered !== expect.delivered) {
    fail(`${what}: ${result.delivered ? "delivered" : "not delivered"}, expected the opposite`);
  }
  if (server.connections !== expect.connections) {
    fail(`${what}: ${server.connections} attempt(s), expected ${expect.connections}`);
  }
  if (expect.logContains && !said.includes(expect.logContains)) {
    fail(`${what}: the log never said ${JSON.stringify(expect.logContains)}`);
  }
  if (took > worstCaseDelayMs() + 10_000) {
    fail(`${what}: took ${took}ms, which is longer than anyone waits`);
  }
}

async function main() {
  const { sendMail } = await import("../src/lib/mail");

  // The orbitalz failure, as it happened: one refusal, nobody the wiser.
  await behaviour(sendMail, "421 once, then accepted", (n) => (n === 1 ? "421" : "accept"), {
    delivered: true, connections: 2,
  });

  // A relay that is genuinely down. Bounded, and the link still reaches the log.
  await behaviour(sendMail, "421 every time", () => "421", {
    delivered: false, connections: MAX_ATTEMPTS, logContains: "email could not be sent",
  });

  // A recipient that does not exist. Asking twice is rude and slow.
  await behaviour(sendMail, "550, a refusal on the merits", () => "550", {
    delivered: false, connections: 1, logContains: "email could not be sent",
  });

  // Nothing wrong at all.
  await behaviour(sendMail, "accepted first time", () => "accept", {
    delivered: true, connections: 1,
  });

  const total = SHAPES.length + 4;
  console.log(`${total - failures}/${total} retry rules correct`);
  if (failures) {
    console.error(`\n${failures} failure${failures === 1 ? "" : "s"}.`);
    process.exit(1);
  }
  console.log("\n\"Later\" is tried again, \"no\" is not, and either way the link reaches the log.");
}

main();
