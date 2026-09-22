"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Field, PageHeader } from "@/components/ui";
import type { State } from "./actions";

type ProfileView = {
  id: string; label: string; blurb: string; examples: string;
  suggested: string[]; watchOut: string; vendors: number; cuecs: number;
};

export function NewProjectForm({ action, orgName, legalName, profiles, categories }: {
  action: (prev: State, form: FormData) => Promise<State>;
  orgName: string; legalName: string;
  profiles: ProfileView[];
  categories: { id: string; label: string; note: string; always: boolean }[];
}) {
  const [state, formAction] = useActionState<State, FormData>(action, {});
  const [profile, setProfile] = useState<string>("");
  const [reportType, setReportType] = useState("type2");
  const [picked, setPicked] = useState<string[]>(["security"]);

  const chosen = profiles.find((p) => p.id === profile);

  const choose = (id: string) => {
    setProfile(id);
    const p = profiles.find((x) => x.id === id);
    if (p) setPicked(Array.from(new Set(["security", ...p.suggested])));
  };

  const toggle = (id: string) => {
    if (id === "security") return;
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const thisYear = new Date().getFullYear();

  return (
    <form action={formAction}>
      <PageHeader
        title="Start a system description"
        lead="Four questions. They set the outline, which sections get the depth, and what the checks look for. Everything is changeable afterwards."
      />

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>1. What kind of company is this?</h2>
        <p className="muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>
          This decides where the description goes deep. A payments company and a staffing company both answer
          DC 200, but not with the same emphasis.
        </p>

        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(268px, 1fr))" }}>
          {profiles.map((p) => {
            const on = profile === p.id;
            return (
              <button type="button" key={p.id} onClick={() => choose(p.id)}
                style={{
                  textAlign: "left", cursor: "pointer", padding: "12px 13px", borderRadius: 9,
                  border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`,
                  background: on ? "var(--accent-soft)" : "var(--surface)",
                  outline: on ? "1px solid var(--accent)" : "none",
                  color: "var(--text)", font: "inherit",
                }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{p.label}</div>
                <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>{p.blurb}</div>
                <div className="faint" style={{ fontSize: 12.5, marginTop: 5 }}>{p.examples}</div>
              </button>
            );
          })}
        </div>
        <input type="hidden" name="profile" value={profile} />

        {chosen && (
          <div style={{
            marginTop: 14, padding: "11px 13px", background: "var(--medium-soft)",
            color: "var(--medium)", borderRadius: 8, fontSize: 13.5,
          }}>
            <strong>Worth knowing: </strong>{chosen.watchOut}
          </div>
        )}
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 14px" }}>2. Which report, over what period?</h2>

        <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          {[
            { id: "type2", label: "Type 2", note: "Controls over a period of time. The usual one." },
            { id: "type1", label: "Type 1", note: "Design of controls at a single date." },
          ].map((t) => (
            <label key={t.id} style={{
              flex: "1 1 220px", padding: "11px 13px", borderRadius: 9, cursor: "pointer",
              border: `1px solid ${reportType === t.id ? "var(--accent)" : "var(--border)"}`,
              background: reportType === t.id ? "var(--accent-soft)" : "var(--surface)",
            }}>
              <input type="radio" name="reportType" value={t.id} checked={reportType === t.id}
                     onChange={() => setReportType(t.id)} style={{ marginRight: 8 }} />
              <strong style={{ fontSize: 14 }}>{t.label}</strong>
              <div className="muted" style={{ fontSize: 13, marginTop: 3, marginLeft: 22 }}>{t.note}</div>
            </label>
          ))}
        </div>

        {reportType === "type2" ? (
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 180px" }}>
              <Field label="Period start"><input className="input" type="date" name="periodStart"
                defaultValue={`${thisYear}-01-01`} /></Field>
            </div>
            <div style={{ flex: "1 1 180px" }}>
              <Field label="Period end"><input className="input" type="date" name="periodEnd"
                defaultValue={`${thisYear}-12-31`} /></Field>
            </div>
          </div>
        ) : (
          <div style={{ maxWidth: 220 }}>
            <Field label="As at date"><input className="input" type="date" name="asOfDate"
              defaultValue={`${thisYear}-12-31`} /></Field>
          </div>
        )}
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>3. Which trust services categories?</h2>
        <p className="muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>
          Every category you add brings its own criteria, its own section and its own evidence.
          {chosen && " Pre-selected from the company type you chose — change them freely."}
        </p>
        <div style={{ display: "grid", gap: 8 }}>
          {categories.map((c) => {
            const on = picked.includes(c.id);
            return (
              <label key={c.id} style={{
                display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px",
                borderRadius: 8, cursor: c.always ? "default" : "pointer",
                border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`,
                background: on ? "var(--accent-soft)" : "var(--surface)",
                opacity: c.always ? 0.9 : 1,
              }}>
                <input type="checkbox" name="categories" value={c.id} checked={on}
                       onChange={() => toggle(c.id)} disabled={c.always} style={{ marginTop: 3 }} />
                <span>
                  <strong style={{ fontSize: 14 }}>{c.label}</strong>
                  {c.always && <span className="pill pill-plain" style={{ marginLeft: 8 }}>always included</span>}
                  <span className="muted" style={{ display: "block", fontSize: 13, marginTop: 2 }}>{c.note}</span>
                </span>
              </label>
            );
          })}
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 14px" }}>4. The details on the cover</h2>
        <Field label="Name for this description" hint="Usually the period. It is how you will find it later.">
          <input className="input" name="name" required placeholder={`SOC 2 Type 2 — ${thisYear}`} />
        </Field>
        <Field label="Legal entity name"
               hint="Exactly as it appears on contracts. The checks compare the document against this.">
          <input className="input" name="legalEntityName" defaultValue={legalName} placeholder={`${orgName}, Inc.`} />
        </Field>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 240px" }}>
            <Field label="Subservice organisations" hint="Changeable per provider later.">
              <select className="select" name="subserviceMethod" defaultValue="carve_out">
                <option value="carve_out">Carve-out method</option>
                <option value="inclusive">Inclusive method</option>
              </select>
            </Field>
          </div>
          <div style={{ flex: "1 1 240px" }}>
            <Field label="Service auditor" hint="Optional. Useful when you share review comments.">
              <input className="input" name="auditFirmName" placeholder="Firm name" />
            </Field>
          </div>
        </div>
        <label style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13.5 }}>
          <input type="checkbox" name="seedRegisters" defaultChecked style={{ marginTop: 3 }} />
          <span>
            Pre-fill the vendor and user-entity-control registers with what a company of this type usually has
            {chosen ? ` (${chosen.vendors} vendors, ${chosen.cuecs} user entity controls)` : ""}.
            <span className="muted"> Every entry is marked as a suggestion for you to confirm, correct or delete.
            Nothing suggested reaches the document until you accept it.</span>
          </span>
        </label>
      </Card>

      {state.error && (
        <p style={{ color: "var(--high)", fontSize: 14, marginBottom: 12 }}>{state.error}</p>
      )}

      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <SubmitButton pending="Building the outline…" disabled={!profile}>
          Create the outline
        </SubmitButton>
        {!profile && <span className="faint" style={{ fontSize: 13 }}>Choose a company type first.</span>}
      </div>
    </form>
  );
}
