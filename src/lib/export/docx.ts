/**
 * Word export.
 *
 * Auditors and customers read this in Word, so it has to arrive as a real
 * document with headings, tables and a title page — not a text file with a
 * .docx extension.
 */
import {
  AlignmentType, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow,
  TextRun, WidthType, BorderStyle,
} from "docx";
import type { Snapshot } from "../assemble";
import { exportCredit } from "../features";

type Inline = { text: string; bold?: boolean; italic?: boolean };

function inlines(md: string): Inline[] {
  const out: Inline[] = [];
  const re = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*]+)\*|_([^_]+)_|`([^`]+)`)/g;
  let at = 0;
  for (const m of md.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > at) out.push({ text: md.slice(at, i) });
    if (m[2] || m[3]) out.push({ text: m[2] ?? m[3], bold: true });
    else if (m[4] || m[5]) out.push({ text: m[4] ?? m[5], italic: true });
    else out.push({ text: m[6] });
    at = i + m[0].length;
  }
  if (at < md.length) out.push({ text: md.slice(at) });
  return out.length ? out : [{ text: md }];
}

const runs = (md: string) => inlines(md).map((x) => new TextRun({ text: x.text, bold: x.bold, italics: x.italic }));

const THIN = { style: BorderStyle.SINGLE, size: 1, color: "C8CCD4" };

function mdTable(rows: string[][]) {
  const cells = (row: string[], header: boolean) =>
    new TableRow({
      tableHeader: header,
      children: row.map((c) => new TableCell({
        shading: header ? { fill: "F2F4F7" } : undefined,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [new Paragraph({ children: runs(c.replace(/\\\|/g, "|")), spacing: { after: 0 } })],
      })),
    });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: THIN, bottom: THIN, left: THIN, right: THIN, insideHorizontal: THIN, insideVertical: THIN },
    rows: [cells(rows[0], true), ...rows.slice(1).map((r) => cells(r, false))],
  });
}

function markdownToDocx(md: string): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const lines = (md ?? "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());
        if (!/^[\s:-]+$/.test(cells.join(""))) rows.push(cells);
        i++;
      }
      if (rows.length) out.push(mdTable(rows));
      out.push(new Paragraph({ text: "", spacing: { after: 120 } }));
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4][heading[1].length - 1];
      out.push(new Paragraph({ heading: level, children: runs(heading[2]), spacing: { before: 280, after: 140 } }));
      i++; continue;
    }

    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (bullet) {
      out.push(new Paragraph({ children: runs(bullet[1]), bullet: { level: 0 }, spacing: { after: 80 } }));
      i++; continue;
    }

    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      out.push(new Paragraph({ children: runs(numbered[1]), numbering: { reference: "sdd-numbers", level: 0 }, spacing: { after: 80 } }));
      i++; continue;
    }

    if (!line.trim()) { i++; continue; }

    const buf = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*[-*•]\s|\s*\d+[.)]\s|\s*\|)/.test(lines[i])) {
      buf.push(lines[i]); i++;
    }
    out.push(new Paragraph({ children: runs(buf.join(" ")), spacing: { after: 140, line: 300 } }));
  }
  return out;
}

export async function snapshotToDocx(snap: Snapshot, opts: { versionLabel?: string } = {}) {
  const p = snap.project;
  const period = p.reportType === "type2"
    ? `For the period ${p.periodStart} to ${p.periodEnd}`
    : `As at ${p.asOfDate}`;

  const title: Paragraph[] = [
    new Paragraph({ text: "", spacing: { after: 1800 } }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [new TextRun({ text: p.legalEntityName ?? p.name, bold: true, size: 40 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 160 },
      children: [new TextRun({ text: "Description of the System", size: 30 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 400 },
      children: [new TextRun({ text: period, size: 24 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 120 },
      children: [new TextRun({
        text: `Trust services categories: ${p.tscCategories.join(", ")}`, size: 22, color: "444444",
      })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 120 },
      children: [new TextRun({
        text: `Subservice organisations: ${p.subserviceMethod === "carve_out" ? "carve-out method" : "inclusive method"}`,
        size: 22, color: "444444",
      })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, pageBreakBefore: false,
      children: [new TextRun({
        text: opts.versionLabel ? `Version ${opts.versionLabel}` : "Draft — not for distribution",
        size: 20, color: "888888",
      })],
    }),
  ];

  // Quiet, and last. See exportCredit() for why it is on by default and how
  // an installation takes it off.
  const credit = exportCredit();
  if (credit) {
    title.push(new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 600 },
      children: [new TextRun({ text: credit, size: 16, color: "AAAAAA" })],
    }));
  }

  const body: (Paragraph | Table)[] = [];
  snap.sections.forEach((s, idx) => {
    body.push(new Paragraph({
      heading: HeadingLevel.HEADING_1,
      pageBreakBefore: idx === 0,
      spacing: { before: 320, after: 160 },
      children: [new TextRun({ text: s.title, bold: true })],
    }));
    body.push(...markdownToDocx(s.contentMd || "_Not yet written._"));
  });

  const doc = new Document({
    creator: "SDD Forge",
    title: `${p.legalEntityName ?? p.name} — System Description`,
    numbering: {
      config: [{
        reference: "sdd-numbers",
        levels: [{ level: 0, format: "decimal", text: "%1.", alignment: AlignmentType.START }],
      }],
    },
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 22 }, paragraph: { spacing: { line: 300 } } },
        heading1: { run: { font: "Calibri", size: 30, bold: true, color: "1A2B4A" } },
        heading2: { run: { font: "Calibri", size: 26, bold: true, color: "1A2B4A" } },
        heading3: { run: { font: "Calibri", size: 23, bold: true, color: "333333" } },
      },
    },
    sections: [{ children: [...title, ...body] }],
  });

  return Packer.toBuffer(doc);
}
