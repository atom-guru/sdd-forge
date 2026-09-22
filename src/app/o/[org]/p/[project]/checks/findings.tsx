"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Empty, Severity } from "@/components/ui";
import type { RunState } from "./actions";

type Side = { label: string; where?: string; quote?: string } | null;
type Item = {
  id: string; severity: string; kind: string; title: string; detail: string | null;
  left: Side; right: Side; status: string; note: string | null; source: string; ruleId: string;
};

const KIND_LABEL: Record<string, string> = {
  coverage: "Coverage", contradiction: "Contradiction", scope: "Scope", registers: "Registers",
  period: "The period", language: "Language", hygiene: "Before it leaves the building",
  completeness: "Completeness",
};

export function Findings({ base, status, items, tally, lastRun, aiAvailable, run, triage }: {
  base: string; status: string; items: Item[];
  tally: { open: number; accepted: number; dismissed: number; fixed: number; high: number };
  lastRun: { when: string; mode: string; finished: boolean } | null;
  aiAvailable: boolean;
  run: (prev: RunState, form: FormData) => Promise<RunState>;
  triage: (form: FormData) => Promise<void>;
}) {
  const [state, runAction] = useActionState<RunState, FormData>(run, {});
  const [kind, setKind] = useState<string>("all");

  const kinds = [...new Set(items.map((i) => i.kind))];
  const shown = kind === "all" ? items : items.filter((i) => i.kind === kind);

  return (
    <>
      <Card style={{ marginBottom: 16 }}>
        <form action={runAction} style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          <SubmitButton pending="Checking…">Run the checks</SubmitButton>
          <label style={{ fontSize: 13.5, display: "flex", gap: 7, alignItems: "center" }}
                 title={aiAvailable ? "" : "Add an Anthropic key in Settings to switch this on."}>
            <input type="checkbox" name="withAi" disabled={!aiAvailable} />
            <span className={aiAvailable ? "" : "faint"}>
              Also run the AI pass
              <span className="muted"> — finds contradictions that share no words. Slower, and every finding it
              raises is labelled.</span>
            </span>
          </label>
          <span className="faint" style={{ fontSize: 12.8, marginLeft: "auto" }}>
            {lastRun ? `Last run ${lastRun.when}${lastRun.mode === "rules_ai" ? " with AI" : ""}` : "Never run"}
          </span>
        </form>

        {state.error && <p style={{ color: "var(--high)", fontSize: 13.5, margin: "10px 0 0" }}>{state.error}</p>}

        {state.ran !== undefined && (
          <div style={{ marginTop: 12, fontSize: 13.5 }}>
            <p style={{ margin: 0 }}>
              {state.ran} rules ran and raised {state.found} finding{state.found === 1 ? "" : "s"}.
              Anything you had already dismissed stayed dismissed.
            </p>
            {!!state.skipped?.length && (
              <details style={{ marginTop: 6 }}>
                <summary className="muted" style={{ cursor: "pointer", fontSize: 13 }}>
                  {state.skipped.length} checks did not run
                </summary>
                <ul className="muted" style={{ fontSize: 12.8, margin: "6px 0 0", paddingLeft: 18 }}>
                  {state.skipped.map((s, i) => <li key={i}>{s.rule} — {s.because}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}
      </Card>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
        {(["open", "accepted", "dismissed", "fixed", "all"] as const).map((s) => (
          <Link key={s} href={`${base}/checks?status=${s}`}
                className={`btn btn-sm ${status === s ? "btn-primary" : ""}`}>
            {s === "all" ? "Everything" : s[0].toUpperCase() + s.slice(1)}
            {s !== "all" && <span style={{ opacity: .7 }}> {tally[s]}</span>}
          </Link>
        ))}
        {kinds.length > 1 && (
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value)}
                  style={{ width: 200, marginLeft: "auto", fontSize: 13 }}>
            <option value="all">All kinds</option>
            {kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k] ?? k}</option>)}
          </select>
        )}
      </div>

      {shown.length === 0 ? (
        <Empty title={status === "open" ? "Nothing open" : "Nothing here"}>
          {status === "open"
            ? "Either the checks have not run yet, or the description currently agrees with everything you have given it."
            : "Try another filter."}
        </Empty>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {shown.map((f) => (
            <Card key={f.id}>
              <div style={{ display: "flex", gap: 9, alignItems: "baseline", flexWrap: "wrap" }}>
                <Severity level={f.severity} />
                <span className="pill pill-plain">{KIND_LABEL[f.kind] ?? f.kind}</span>
                {f.source === "ai" && <span className="pill pill-info">AI</span>}
                <strong style={{ fontSize: 14.3, flex: "1 1 260px" }}>{f.title}</strong>
                {f.status !== "open" && <span className="pill pill-plain">{f.status}</span>}
              </div>

              {f.detail && (
                <p className="muted" style={{ fontSize: 13.3, margin: "8px 0 0", whiteSpace: "pre-wrap" }}>
                  {f.detail}
                </p>
              )}

              {(f.left?.quote || f.right?.quote) && (
                <div style={{
                  display: "grid", gap: 10, marginTop: 12,
                  gridTemplateColumns: f.right?.quote ? "repeat(auto-fit, minmax(240px, 1fr))" : "1fr",
                }}>
                  {[f.left, f.right].filter((s): s is NonNullable<Side> => !!s?.quote).map((s, i) => (
                    <div key={i} style={{
                      background: "var(--surface-2)", borderRadius: 8, padding: "9px 11px", fontSize: 12.8,
                    }}>
                      <div className="faint" style={{ fontSize: 11.5, marginBottom: 3 }}>{s.label}</div>
                      <div style={{ fontStyle: "italic" }}>&ldquo;{s.quote}&rdquo;</div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: 10, marginTop: 12, alignItems: "center", flexWrap: "wrap" }}>
                {[f.left, f.right].filter((s): s is NonNullable<Side> => !!s?.where).map((s, i) => (
                  <Link key={i} href={`${base}/${s.where}`} className="btn btn-sm">
                    Go to {s.label.replace(/^Description — /, "")}
                  </Link>
                ))}
                <form action={triage} style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
                  <input type="hidden" name="id" value={f.id} />
                  <input className="input" name="note" defaultValue={f.note ?? ""} placeholder="Why, in a few words"
                         style={{ width: 210, fontSize: 12.5 }} />
                  <select className="select" name="status" defaultValue={f.status} style={{ width: 128, fontSize: 12.5 }}>
                    <option value="open">Open</option>
                    <option value="accepted">Accepted risk</option>
                    <option value="dismissed">Not a problem</option>
                    <option value="fixed">Fixed</option>
                  </select>
                  <button className="btn btn-sm" type="submit">Set</button>
                </form>
              </div>
            </Card>
          ))}
        </div>
      )}

      <p className="muted" style={{ fontSize: 13, marginTop: 18, maxWidth: 720 }}>
        Dismissing a finding is a decision that sticks: re-running the checks will not resurrect it, and the
        reason you typed stays with it. Anything a rule stops reporting is closed as fixed rather than deleted,
        so the record of what was once wrong survives.
      </p>
    </>
  );
}
