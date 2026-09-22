"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card } from "@/components/ui";
import type { UploadState } from "./actions";

export function UploadForm({ action }: { action: (prev: UploadState, form: FormData) => Promise<UploadState> }) {
  const [state, formAction] = useActionState<UploadState, FormData>(action, {});
  return (
    <Card>
      <form action={formAction} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label style={{ flex: "1 1 220px", fontSize: 12.8 }}>
          <span className="muted" style={{ display: "block", marginBottom: 3 }}>File (.docx, .pdf, .md, .txt)</span>
          <input className="input" type="file" name="file" accept=".docx,.pdf,.md,.txt" required style={{ padding: 6 }} />
        </label>
        <label style={{ flex: "0 1 200px", fontSize: 12.8 }}>
          <span className="muted" style={{ display: "block", marginBottom: 3 }}>What is it?</span>
          <select className="select" name="docType" defaultValue="policy">
            <option value="policy">Policy</option>
            <option value="prior_sdd">Last year&rsquo;s description</option>
            <option value="assertion">Management&rsquo;s assertion</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label style={{ flex: "1 1 160px", fontSize: 12.8 }}>
          <span className="muted" style={{ display: "block", marginBottom: 3 }}>Name (optional)</span>
          <input className="input" name="name" placeholder="Access Control Policy v4" />
        </label>
        <label style={{ flex: "0 1 150px", fontSize: 12.8 }}>
          <span className="muted" style={{ display: "block", marginBottom: 3 }}>Effective date</span>
          <input className="input" type="date" name="effectiveDate" />
        </label>
        <SubmitButton pending="Reading…">Upload</SubmitButton>
      </form>
      {state.error && <p style={{ color: "var(--high)", fontSize: 13.5, margin: "10px 0 0" }}>{state.error}</p>}
      {state.ok && <p style={{ color: "var(--good)", fontSize: 13.5, margin: "10px 0 0" }}>{state.ok}</p>}
      {state.warnings?.map((w, i) => (
        <p key={i} style={{ color: "var(--medium)", fontSize: 13, margin: "6px 0 0" }}>{w}</p>
      ))}
    </Card>
  );
}
