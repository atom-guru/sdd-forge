/**
 * Reading somebody's control matrix.
 *
 * Every company's spreadsheet is different. This reads xlsx/xlsm/csv, guesses
 * which column is which, and hands the guess back for a human to correct.
 * Nothing is written to the database until the mapping is confirmed.
 */
import ExcelJS from "exceljs";

export type FieldKey = "ref" | "description" | "owner" | "frequency" | "isAutomated" | "criteria" | "naReason";

export const FIELDS: { key: FieldKey; label: string; hints: string[]; required?: boolean }[] = [
  { key: "ref", label: "Control ID", required: true,
    hints: ["control id", "control ref", "control #", "control number", "id", "ref", "control_id", "cntrl id", "control code"] },
  { key: "description", label: "Description", required: true,
    hints: ["description", "control description", "control activity", "control", "activity", "control narrative", "narrative", "control statement"] },
  { key: "owner", label: "Owner",
    hints: ["owner", "control owner", "responsible", "process owner", "accountable", "responsible party", "assignee"] },
  { key: "frequency", label: "Frequency",
    hints: ["frequency", "freq", "cadence", "how often", "control frequency", "periodicity"] },
  { key: "isAutomated", label: "Manual or automated",
    hints: ["automated", "type", "control type", "manual/automated", "nature", "automation", "manual or automated"] },
  { key: "criteria", label: "TSC criteria",
    hints: ["criteria", "tsc", "tsc criteria", "soc 2 criteria", "trust services criteria", "mapping", "cc reference", "criteria mapping", "tsc ref", "soc2", "trust criteria"] },
  { key: "naReason", label: "Reason not applicable",
    hints: ["reason", "n/a reason", "not applicable reason", "justification", "rationale"] },
];

export const FREQUENCIES: Record<string, string[]> = {
  continuous: ["continuous", "continual", "ongoing", "real time", "real-time", "always"],
  daily: ["daily", "every day", "each day"],
  weekly: ["weekly", "every week"],
  monthly: ["monthly", "every month"],
  quarterly: ["quarterly", "every quarter", "each quarter", "3 months"],
  semiannual: ["semi annual", "semi-annual", "semiannual", "half yearly", "half-yearly", "6 months"],
  annual: ["annual", "annually", "yearly", "every year", "once a year"],
  event_driven: ["event", "as needed", "on demand", "upon", "when", "per event", "every change", "per change",
    "each change", "on change", "as required", "per request", "on request", "at hire", "on hire", "at termination"],
  ad_hoc: ["ad hoc", "ad-hoc", "adhoc", "periodic"],
};

export function normaliseFrequency(raw: string | null | undefined): string | null {
  const s = (raw ?? "").toLowerCase().trim();
  if (!s) return null;
  for (const [key, words] of Object.entries(FREQUENCIES)) {
    if (words.some((w) => s.includes(w))) return key;
  }
  return null;
}

export function normaliseAutomated(raw: string | null | undefined): string | null {
  const s = (raw ?? "").toLowerCase().trim();
  if (!s) return null;
  if (/\bauto/.test(s) && !/semi/.test(s)) return "automated";
  if (/semi/.test(s)) return "semi_automated";
  if (/\bmanual|human|people/.test(s)) return "manual";
  return null;
}

export type Table = { sheets: string[]; header: string[]; rows: string[][] };

/**
 * What a cell says, as text.
 *
 * A formula's value is whatever the program that saved the file worked out,
 * and some never do: an export written by a script carries the formula alone.
 * Nothing here can calculate it, so that cell is blank, as is one holding an
 * error such as #N/A. A blank shows in the preview, and a row left without an
 * ID or a description is counted as skipped rather than imported as nonsense.
 */
const cellText = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
    // A link's words and a formula's result can each be any of the above.
    if (o.text !== undefined) return cellText(o.text);
    if (o.result !== undefined) return cellText(o.result);
    return "";
  }
  return String(v);
};

/** exceljs leaves a formula's result out of `value` when it is 0 or false. */
const cellValue = (cell: ExcelJS.Cell): unknown => {
  const at = cell.master;  // itself, unless it is covered by a merge
  return at.type === ExcelJS.ValueType.Formula ? at.result : at.value;
};

export async function readTable(buf: Buffer, filename: string, sheetName?: string): Promise<Table> {
  const name = filename.toLowerCase();

  if (name.endsWith(".csv") || name.endsWith(".tsv") || name.endsWith(".txt")) {
    const text = buf.toString("utf8").replace(/^﻿/, "");
    const delim = name.endsWith(".tsv") ? "\t" : ",";
    const rows = parseDelimited(text, delim).filter((r) => r.some((c) => c.trim() !== ""));
    if (!rows.length) throw new Error("That file has no rows in it.");
    return { sheets: [], header: rows[0], rows: rows.slice(1) };
  }

  if (!/\.(xlsx|xlsm|xltx)$/.test(name)) {
    throw new Error(
      "Upload a .xlsx or .csv control matrix. If yours is .xls or a PDF, re-save it as .xlsx first.",
    );
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const sheets = wb.worksheets.map((w) => w.name);
  const ws = (sheetName ? wb.getWorksheet(sheetName) : null) ?? pickSheet(wb);
  if (!ws) throw new Error("That workbook has no readable sheets.");

  const all: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => { vals[col - 1] = cellText(cellValue(cell)).trim(); });
    for (let i = 0; i < vals.length; i++) vals[i] = vals[i] ?? "";
    all.push(vals);
  });

  const nonEmpty = all.filter((r) => r.some((c) => c && c.trim() !== ""));
  if (!nonEmpty.length) throw new Error(`The sheet "${ws.name}" is empty.`);

  // Real matrices often start with a title row or two. The header is the first
  // row that looks like column names rather than data.
  const headerIdx = nonEmpty.findIndex((r) => looksLikeHeader(r));
  const at = headerIdx >= 0 ? headerIdx : 0;
  return { sheets, header: nonEmpty[at], rows: nonEmpty.slice(at + 1) };
}

function pickSheet(wb: ExcelJS.Workbook) {
  // Prefer a sheet whose name mentions controls; otherwise the biggest one.
  const named = wb.worksheets.find((w) => /control|matrix|rcm/i.test(w.name));
  if (named) return named;
  return [...wb.worksheets].sort((x, y) => y.rowCount - x.rowCount)[0];
}

function looksLikeHeader(row: string[]) {
  const filled = row.filter((c) => c && c.trim());
  if (filled.length < 2) return false;
  const hinted = filled.filter((c) => FIELDS.some((f) => f.hints.some((h) => c.toLowerCase().includes(h))));
  if (hinted.length >= 2) return true;
  // Headers are short; data rows carry sentences.
  return filled.every((c) => c.length < 60) && filled.length >= 3;
}

function parseDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { inQuotes = true; continue; }
    if (ch === delim) { row.push(field); field = ""; continue; }
    if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; continue; }
    if (ch === "\r") continue;
    field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Best guess at which column is which. Returns -1 for "not found". */
export function guessMapping(header: string[]): Record<FieldKey, number> {
  const taken = new Set<number>();
  const out = {} as Record<FieldKey, number>;
  const norm = header.map((h) => (h ?? "").toLowerCase().trim());

  for (const field of FIELDS) {
    let best = -1, bestScore = 0;
    norm.forEach((h, i) => {
      if (!h || taken.has(i)) return;
      for (const hint of field.hints) {
        let score = 0;
        if (h === hint) score = 100;
        else if (h.startsWith(hint) || h.endsWith(hint)) score = 70;
        else if (h.includes(hint)) score = 50;
        // "control" alone should not beat "control owner" for the owner column.
        if (score && hint.length < 4 && h.length > 12) score -= 30;
        if (score > bestScore) { bestScore = score; best = i; }
      }
    });
    out[field.key] = best;
    if (best >= 0) taken.add(best);
  }
  return out;
}
