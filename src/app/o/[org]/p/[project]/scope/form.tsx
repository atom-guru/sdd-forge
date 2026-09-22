"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Field, Notice, PageHeader } from "@/components/ui";
import type { ScopeState } from "./actions";

export function ScopeForm({ action, project, categories, profileLabel }: {
  action: (prev: ScopeState, form: FormData) => Promise<ScopeState>;
  project: {
    name: string; legalEntityName: string; reportType: string; periodStart: string; periodEnd: string;
    asOfDate: string; tscCategories: string[]; subserviceMethod: string; auditFirmName: string;
    serviceAuditorContact: string;
  };
  categories: { id: string; label: string; note: string; always: boolean }[];
  profileLabel: string;
}) {
  const [state, formAction] = useActionState<ScopeState, FormData>(action, {});
  const [reportType, setReportType] = useState(project.reportType);
  const [picked, setPicked] = useState<string[]>(project.tscCategories);

  const toggle = (id: string) => {
    if (id === "security") return;
    setPicked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  };

  return (
    <form action={formAction}>
      <PageHeader
        title="Scope"
        lead={`Company type: ${profileLabel}. Everything on this page is compared against the document — the entity name, the dates, the categories and the subservice method all have checks behind them.`}
      />

      {state.ok && <Notice tone="good">{state.ok}</Notice>}
      {state.error && <Notice tone="warn">{state.error}</Notice>}

      <Card style={{ marginBottom: 16 }}>
        <Field label="Name of this description">
          <input className="input" name="name" defaultValue={project.name} />
        </Field>
        <Field label="Legal entity name"
               hint="Exactly as on contracts. If this does not appear in the description, a check will say so.">
          <input className="input" name="legalEntityName" defaultValue={project.legalEntityName} />
        </Field>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 230px" }}>
            <Field label="Service auditor">
              <input className="input" name="auditFirmName" defaultValue={project.auditFirmName} />
            </Field>
          </div>
          <div style={{ flex: "1 1 230px" }}>
            <Field label="Auditor contact">
              <input className="input" name="serviceAuditorContact" defaultValue={project.serviceAuditorContact}
                     placeholder="name@firm.com" />
            </Field>
          </div>
        </div>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>Report and period</h2>
        <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
          {["type2", "type1"].map((t) => (
            <label key={t} style={{
              padding: "9px 14px", borderRadius: 8, cursor: "pointer", fontSize: 14,
              border: `1px solid ${reportType === t ? "var(--accent)" : "var(--border)"}`,
              background: reportType === t ? "var(--accent-soft)" : "var(--surface)",
            }}>
              <input type="radio" name="reportType" value={t} checked={reportType === t}
                     onChange={() => setReportType(t)} style={{ marginRight: 8 }} />
              {t === "type2" ? "Type 2" : "Type 1"}
            </label>
          ))}
        </div>
        {reportType === "type2" ? (
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 170px" }}>
              <Field label="Period start">
                <input className="input" type="date" name="periodStart" defaultValue={project.periodStart} />
              </Field>
            </div>
            <div style={{ flex: "1 1 170px" }}>
              <Field label="Period end">
                <input className="input" type="date" name="periodEnd" defaultValue={project.periodEnd} />
              </Field>
            </div>
          </div>
        ) : (
          <div style={{ maxWidth: 210 }}>
            <Field label="As at">
              <input className="input" type="date" name="asOfDate" defaultValue={project.asOfDate} />
            </Field>
          </div>
        )}
        <Field label="Subservice organisations"
               hint="The default for new providers. Individual providers can differ, and a check will make sure the description says so.">
          <select className="select" name="subserviceMethod" defaultValue={project.subserviceMethod}
                  style={{ maxWidth: 260 }}>
            <option value="carve_out">Carve-out method</option>
            <option value="inclusive">Inclusive method</option>
          </select>
        </Field>
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>Trust services categories</h2>
        <p className="muted" style={{ fontSize: 13.3, margin: "0 0 12px" }}>
          Adding one brings in its criteria and its section. Removing one hides the section rather than deleting
          it, so nothing anybody wrote is lost.
        </p>
        <div style={{ display: "grid", gap: 7 }}>
          {categories.map((c) => {
            const on = picked.includes(c.id);
            return (
              <label key={c.id} style={{
                display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 11px", borderRadius: 8,
                cursor: c.always ? "default" : "pointer",
                border: `1px solid ${on ? "var(--accent)" : "var(--border)"}`,
                background: on ? "var(--accent-soft)" : "var(--surface)",
              }}>
                <input type="checkbox" name="categories" value={c.id} checked={on}
                       onChange={() => toggle(c.id)} disabled={c.always} style={{ marginTop: 3 }} />
                <span>
                  <strong style={{ fontSize: 13.8 }}>{c.label}</strong>
                  <span className="muted" style={{ display: "block", fontSize: 12.8 }}>{c.note}</span>
                </span>
              </label>
            );
          })}
        </div>
      </Card>

      <SubmitButton pending="Saving…">Save the scope</SubmitButton>
    </form>
  );
}
