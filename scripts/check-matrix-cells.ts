/**
 * Every kind of spreadsheet cell has to come out as the words a person sees.
 *
 * A formula with no saved result used to be imported as "[object Object]",
 * and so did an error, and a link whose text was formatted. That is long
 * enough to pass for a description, so it went into the control matrix.
 *
 *   npm run check:matrix-cells
 */
import ExcelJS from "exceljs";
import { readTable } from "../src/lib/parse/table";

const day = new Date(Date.UTC(2026, 2, 1));

const CASES: [string, unknown, string][] = [
  ["plain text", "Access is reviewed", "Access is reviewed"],
  ["a number", 42, "42"],
  ["zero", 0, "0"],
  ["true or false", false, "false"],
  ["a date", day, "2026-03-01"],
  ["formatted text", { richText: [{ text: "Access is " }, { text: "reviewed" }] }, "Access is reviewed"],
  ["a link", { text: "Policy", hyperlink: "https://example.com" }, "Policy"],
  ["a link with formatted text",
    { text: { richText: [{ text: "Our " }, { text: "policy" }] }, hyperlink: "https://example.com" }, "Our policy"],
  ["a formula giving text", { formula: 'A1&"x"', result: "Access is reviewed" }, "Access is reviewed"],
  ["a formula giving zero", { formula: "1-1", result: 0 }, "0"],
  ["a formula giving false", { formula: "1>2", result: false }, "false"],
  ["a formula giving a date", { formula: "TODAY()", result: day }, "2026-03-01"],
  ["a formula with no saved result", { formula: 'A1&"x"' }, ""],
  ["a formula giving an error", { formula: "NA()", result: { error: "#N/A" } }, ""],
  ["an error", { error: "#VALUE!" }, ""],
];

async function main() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Controls");
  ws.addRow(["Control ID", "Description", "Owner"]);
  CASES.forEach(([, value], i) => {
    const row = ws.addRow([`C-${i}`, null, "IT"]);
    row.getCell(2).value = value as ExcelJS.CellValue;
    if (value instanceof Date || (value as { result?: unknown })?.result instanceof Date) {
      row.getCell(2).numFmt = "yyyy-mm-dd";
    }
  });

  // A merged cell reads the same in every row it covers.
  const from = ws.rowCount + 1;
  ws.addRow(["M-1", null, "IT"]).getCell(2).value = { formula: "1-1", result: 0 };
  ws.addRow(["M-2", null, "IT"]);
  ws.mergeCells(from, 2, from + 1, 2);

  const table = await readTable(Buffer.from(await wb.xlsx.writeBuffer()), "matrix.xlsx");
  let bad = 0;
  const wanted: [string, string, string][] = [
    ...CASES.map(([name, , want], i): [string, string, string] => [`C-${i}`, name, want]),
    ["M-1", "the first row of a merge", "0"],
    ["M-2", "the second row of a merge", "0"],
  ];
  wanted.forEach(([ref, name, want]) => {
    const got = table.rows.find((r) => r[0] === ref)?.[1];
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : `, wanted ${JSON.stringify(want)}`}`);
  });
  if (bad) {
    console.error(`\n${bad} kinds of cell are read wrongly.`);
    process.exit(1);
  }
  console.log("\nEvery kind of cell reads as a person would see it.");
}

main();
