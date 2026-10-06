/**
 * Turn an IAM secret access key into the SES SMTP password for a region.
 *
 * SES does not hand you an SMTP password. It is derived from the IAM secret by
 * a fixed HMAC chain, which means rotating the access key silently invalidates
 * SMTP_PASS as well — the two look like separate credentials in the
 * environment file and are in fact the same one wearing two hats.
 *
 * Deriving it here rather than pasting a secret key into a web form is the
 * whole point; nothing in this file reaches the network.
 *
 *   node scripts/ses-smtp-password.mjs <secret-access-key> [region]
 *
 * SMTP_USER is the access key ID, unchanged. Only the password is derived.
 */
import { createHmac } from "node:crypto";

const hmac = (key, msg) => createHmac("sha256", key).update(msg, "utf8").digest();

export function sesSmtpPassword(secretAccessKey, region) {
  // Constants fixed by SES. The date is deliberately not a real date.
  let sig = hmac(`AWS4${secretAccessKey}`, "11111111");
  for (const part of [region, "ses", "aws4_request", "SendRawEmail"]) sig = hmac(sig, part);
  // Version byte 0x04 prefixes the signature before base64.
  return Buffer.concat([Buffer.from([0x04]), sig]).toString("base64");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [secret, region = process.env.AWS_REGION ?? "us-east-1"] = process.argv.slice(2);
  if (!secret) {
    console.error("usage: node scripts/ses-smtp-password.mjs <secret-access-key> [region]");
    console.error("  Prefer ./deploy/lightsail/rotate-secrets.sh — a secret typed here is");
    console.error("  kept in your shell history.");
    process.exit(1);
  }
  // Any string derives *something*, so a placeholder or a truncated paste yields a
  // plausible-looking password that SES rejects later, far from the mistake. Refuse
  // the shapes that are definitely not a key rather than answer confidently.
  if (/[<>\s]/.test(secret) || secret.length < 16) {
    console.error("That does not look like a secret access key.");
    console.error("  If you copied the usage line literally, replace the whole <...>");
    console.error("  placeholder — including the angle brackets — with the real value.");
    process.exit(1);
  }
  if (secret.length !== 40) {
    console.error(`Warning: AWS secret access keys are 40 characters; this is ${secret.length}.`);
    console.error("  Deriving anyway, but check the paste if SES later refuses to authenticate.");
  }
  console.log(sesSmtpPassword(secret, region));
}
