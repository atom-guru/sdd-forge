/**
 * The address guard, asserted.
 *
 * The public-page fetcher is the one place a tenant's input decides what this
 * server connects to, so the rules about which addresses are refused are worth
 * a test that runs in a second and needs no database.
 *
 *   npm run check:fetch-guard
 */
import { fetchPublic, isForbiddenAddress } from "../src/lib/public/fetch";

const ADDRESSES: [string, boolean][] = [
  ["10.0.0.1", true], ["127.0.0.1", true], ["169.254.169.254", true], ["172.16.0.1", true],
  ["172.31.255.255", true], ["172.32.0.1", false], ["192.168.1.1", true], ["100.64.0.1", true],
  ["192.0.2.1", true], ["198.18.0.1", true], ["203.0.113.1", true], ["224.0.0.1", true],
  ["0.0.0.0", true], ["8.8.8.8", false], ["1.1.1.1", false], ["93.184.216.34", false],
  ["::", true], ["::1", true], ["fe80::1", true], ["fd00::1", true], ["ff02::1", true],
  ["2001:db8::1", true], ["::ffff:10.0.0.1", true], ["::ffff:8.8.8.8", false],
  ["2606:4700::1111", false],
];

const URLS = [
  "http://169.254.169.254/latest/meta-data/",   // cloud metadata
  "http://localhost/admin",
  "http://127.0.0.1:5432/",
  "http://10.0.0.5/internal",
  "file:///etc/passwd",
  "gopher://example.com/",
  "http://user:pass@example.com/",
  "http://something.internal/",
];

async function main() {
  let failures = 0;

  for (const [addr, expected] of ADDRESSES) {
    const got = isForbiddenAddress(addr);
    if (got !== expected) {
      console.error(`FAIL  ${addr}: refused=${got}, expected ${expected}`);
      failures++;
    }
  }
  console.log(`${ADDRESSES.length - failures}/${ADDRESSES.length} address rules correct`);

  for (const url of URLS) {
    const res = await fetchPublic(url);
    if (res.ok) {
      console.error(`FAIL  ${url} was fetched — it should have been refused`);
      failures++;
    } else {
      console.log(`refused  ${url}  — ${res.error}`);
    }
  }

  if (failures) {
    console.error(`\n${failures} failure${failures === 1 ? "" : "s"}.`);
    process.exit(1);
  }
  console.log("\nThe guard holds.");
  process.exit(0);
}

main();
