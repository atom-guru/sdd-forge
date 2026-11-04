/**
 * A date written in a description must read back as the same day everywhere.
 *
 * normaliseDate used to round-trip through `new Date(...).toISOString()`, which
 * reads a prose date as local midnight and then renders it in UTC. East of
 * Greenwich that lands on the day before, so "1 January 2026" came back as
 * 2025-12-31 and the assertion check called a correct assertion wrong. It was
 * invisible in London and wrong in Pune.
 *
 * Run this under several timezones — the harness re-executes itself — because a
 * bug that only appears in one offset is exactly the kind that ships.
 *
 *   npm run check:dates
 */
import { spawnSync } from "node:child_process";
import { findDates, normaliseDate } from "../src/lib/parse/doc";

const CASES: [string, string | null][] = [
  ["2026-01-01", "2026-01-01"],
  ["2026-12-31", "2026-12-31"],
  ["1 January 2026", "2026-01-01"],
  ["31 December 2026", "2026-12-31"],
  ["January 1, 2026", "2026-01-01"],
  ["December 31, 2026", "2026-12-31"],
  ["1st January 2026", "2026-01-01"],
  ["3rd March 2026", "2026-03-03"],
  ["12/31/2026", "2026-12-31"],
  ["1/1/2026", "2026-01-01"],
  ["Smarch 4, 2026", null],
  ["not a date", null],
];

const ZONES = ["UTC", "Asia/Kolkata", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Niue"];

function runHere() {
  let bad = 0;
  for (const [input, want] of CASES) {
    const got = normaliseDate(input);
    if (got !== want) {
      bad++;
      console.log(`  FAIL  ${process.env.TZ}  ${JSON.stringify(input)} -> ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
    }
  }
  // The whole point is the assertion comparison, so exercise that shape too.
  const prose = "throughout the period 1 January 2026 to 31 December 2026, based on the criteria";
  const found = findDates(prose).map(normaliseDate);
  if (!(found.includes("2026-01-01") && found.includes("2026-12-31"))) {
    bad++;
    console.log(`  FAIL  ${process.env.TZ}  period sentence -> ${JSON.stringify(found)}`);
  }
  return bad;
}

if (process.env.DATE_CHECK_CHILD) {
  process.exit(runHere() ? 1 : 0);
}

let failures = 0;
for (const tz of ZONES) {
  // Through tsx, not bare node: the child has to load TypeScript too.
  const r = spawnSync("npx", ["tsx", process.argv[1]], {
    env: { ...process.env, TZ: tz, DATE_CHECK_CHILD: "1" },
    stdio: "inherit",
  });
  const ok = r.status === 0;
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"}  ${CASES.length + 1} date cases in ${tz}`);
}

console.log(failures ? `\n${failures} timezone(s) FAILED` : `\nA date reads back as the same day in every timezone tested.`);
process.exit(failures ? 1 : 0);
