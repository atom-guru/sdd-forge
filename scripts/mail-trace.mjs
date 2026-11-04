/**
 * Did that person's email arrive?
 *
 * Plain JavaScript and the AWS CLI, so it runs anywhere the operator's own
 * credentials do and needs nothing installed. It reads the SES events the
 * configuration set publishes — send, delivery, bounce, complaint, reject —
 * which is the only place a per-recipient record exists. Aggregate CloudWatch
 * metrics cannot answer this; they count messages without saying whose.
 *
 *   node scripts/mail-trace.mjs someone@company.com [days]
 *
 * Nothing here can create evidence that was never recorded: messages sent
 * before the configuration set existed have no events, and the script says so
 * rather than implying they were never sent.
 */
import { execFileSync } from "node:child_process";

const [address, daysArg] = process.argv.slice(2);
if (!address) {
  console.error("usage: node scripts/mail-trace.mjs <email-address> [days, default 14]");
  process.exit(1);
}
const days = Number(daysArg ?? 14);
const region = process.env.AWS_REGION ?? "us-east-1";
const logGroup = process.env.SES_LOG_GROUP ?? "/aws/ses/sdd-forge";
const since = Date.now() - days * 24 * 3600 * 1000;

const aws = (args) =>
  execFileSync("aws", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

let events;
try {
  const raw = aws([
    "logs", "filter-log-events",
    "--region", region,
    "--log-group-name", logGroup,
    "--start-time", String(since),
    "--filter-pattern", `"${address}"`,
    "--output", "json",
  ]);
  events = JSON.parse(raw).events ?? [];
} catch (err) {
  const msg = String(err.stderr ?? err.message ?? err);
  if (/ResourceNotFoundException/.test(msg)) {
    console.error(`No log group ${logGroup} in ${region}.`);
    console.error("SES event publishing is not set up, so there is nothing to search.");
    process.exit(1);
  }
  console.error(msg.trim());
  process.exit(1);
}

if (!events.length) {
  console.log(`No SES events for ${address} in the last ${days} days.`);
  console.log("");
  console.log("That means no record exists, which is not the same as proving none was sent:");
  console.log("messages sent before the configuration set was in place produced no events.");
  process.exit(0);
}

const rows = [];
for (const e of events) {
  let d;
  try { d = JSON.parse(e.message); } catch { continue; }
  const detail = d.detail ?? d;
  const recipients = detail.mail?.destination ?? [];
  if (!recipients.some((r) => r.toLowerCase() === address.toLowerCase())) continue;
  const type = (d["detail-type"] ?? detail.eventType ?? "?").replace(/^Email /, "");
  let note = "";
  if (/bounce/i.test(type)) {
    note = `${detail.bounce?.bounceType ?? ""} ${detail.bounce?.bouncedRecipients?.[0]?.diagnosticCode ?? ""}`.trim();
  } else if (/delivery/i.test(type)) {
    note = detail.delivery?.smtpResponse ?? "";
  } else if (/reject/i.test(type)) {
    note = detail.reject?.reason ?? "";
  }
  rows.push({
    when: new Date(e.timestamp).toISOString().replace("T", " ").slice(0, 19),
    type,
    subject: detail.mail?.commonHeaders?.subject ?? "",
    note: note.slice(0, 90),
  });
}

rows.sort((a, b) => a.when.localeCompare(b.when));
console.log(`${rows.length} event(s) for ${address} in the last ${days} days\n`);
for (const r of rows) {
  console.log(`  ${r.when}  ${r.type.padEnd(16)} ${r.subject}`);
  if (r.note) console.log(`${" ".repeat(41)}${r.note}`);
}

const kinds = new Set(rows.map((r) => r.type.toLowerCase()));
console.log("");
if (kinds.has("delivery") || kinds.has("delivered")) {
  console.log("Delivered: their mail server accepted it. If they cannot find it, it was");
  console.log("filtered after acceptance — spam, or a gateway quarantine.");
} else if ([...kinds].some((k) => k.includes("bounce"))) {
  console.log("Bounced: it was refused. The diagnostic above says why.");
} else if (kinds.has("send")) {
  console.log("Sent but no delivery recorded yet. Give it a minute, or look for a bounce.");
}
