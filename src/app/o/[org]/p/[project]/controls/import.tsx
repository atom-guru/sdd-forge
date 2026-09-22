"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card } from "@/components/ui";
import type { ImportState } from "./actions";

export function MatrixImport({ inspect, commit, fields, hasExisting }: {
  inspect: (prev: ImportState, form: FormData) => Promise<ImportState>;
  commit: (prev: ImportState, form: FormData) => Promise<ImportState>;
  fields: { key: string; label: string; required: boolean }[];
  hasExisting: boolean;
}) {
  const [step1, inspectAction] = useActionState<ImportState, FormData>(inspect, {});
  const [step2, commitAction] = useActionState<ImportState, FormData>(commit, {});

  if (step2.done) {
    return (
      <Card>
        <h2 style={{ fontSize: 15, margin: "0 0 6px" }}>Imported</h2>
        <p style={{ fontSize: 14, margin: "0 0 4px" }}>
          {step2.done.imported} controls are in. {step2.done.skipped > 0 &&
            `${step2.done.skipped} rows were skipped because they had no ID or no description.`}
        </p>
        {step2.done.withoutCriteria > 0 && (
          <p className="muted" style={{ fontSize: 13.5, margin: 0 }}>
            {step2.done.withoutCriteria} controls carry no trust services criterion. The checks will list them —
            they are usually a mapping column that was not picked up, or controls from another framework.
          </p>
        )}
      </Card>
    );
  }

  const p = step1.preview;

  if (!p) {
    return (
      <Card>
        <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>Import your matrix</h2>
        <p className="muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>
          .xlsx or .csv. The columns are guessed and shown to you before anything is written.
        </p>
        <form action={inspectAction} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input className="input" type="file" name="file" accept=".xlsx,.xlsm,.csv,.tsv" required
                 style={{ maxWidth: 340, padding: 6 }} />
          <SubmitButton pending="Reading…" className="btn">Read the file</SubmitButton>
          {step1.error && <span style={{ color: "var(--high)", fontSize: 13.5 }}>{step1.error}</span>}
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>Check the columns</h2>
      <p className="muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>
        {p.filename} — {p.total} rows. Correct anything that was guessed wrong. Nothing is written until you
        confirm.
      </p>

      <form action={commitAction}>
        <input type="hidden" name="payload" value={p.payload} />
        <input type="hidden" name="filename" value={p.filename} />
        <input type="hidden" name="sheet" value={p.sheet ?? ""} />

        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                      marginBottom: 16 }}>
          {fields.map((f) => (
            <label key={f.key} style={{ fontSize: 13 }}>
              <span style={{ display: "block", fontWeight: 600, marginBottom: 3 }}>
                {f.label}{f.required && <span style={{ color: "var(--high)" }}> *</span>}
              </span>
              <select className="select" name={`map_${f.key}`}
                      defaultValue={String(p.mapping[f.key] ?? -1)} style={{ fontSize: 13 }}>
                <option value="-1">— not in this file —</option>
                {p.header.map((h, i) => (
                  <option key={i} value={i}>{h || `Column ${i + 1}`}</option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <div className="scroll-x" style={{ marginBottom: 14, border: "1px solid var(--border)", borderRadius: 8 }}>
          <table className="data">
            <thead>
              <tr>{p.header.map((h, i) => <th key={i}>{h || `Column ${i + 1}`}</th>)}</tr>
            </thead>
            <tbody>
              {p.rows.map((r, i) => (
                <tr key={i}>
                  {p.header.map((_, j) => (
                    <td key={j} style={{ maxWidth: 260, fontSize: 12.5 }}>
                      {(r[j] ?? "").slice(0, 160)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {hasExisting && (
          <label style={{ display: "flex", gap: 8, fontSize: 13.5, marginBottom: 12 }}>
            <input type="checkbox" name="replace" defaultChecked />
            <span>Replace the controls already imported. Uncheck to add these alongside them.</span>
          </label>
        )}

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <SubmitButton pending="Importing…">Import {p.total} rows</SubmitButton>
          {step2.error && <span style={{ color: "var(--high)", fontSize: 13.5 }}>{step2.error}</span>}
        </div>
      </form>
    </Card>
  );
}
