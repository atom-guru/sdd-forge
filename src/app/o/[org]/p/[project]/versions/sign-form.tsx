"use client";

import { useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";

/**
 * Kept open across re-renders on purpose. A native <details> collapses every
 * time the page revalidates, which would throw away a half-typed sign-off.
 */
export function SignOff({ action, versionId, hash, statements, canApproveAsManagement, defaults }: {
  action: (form: FormData) => Promise<void>;
  versionId: string;
  hash: string;
  statements: Record<string, string>;
  canApproveAsManagement: boolean;
  defaults: { name: string; title: string };
}) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState("reviewer");

  if (!open) {
    return (
      <button type="button" className="btn btn-sm" style={{ marginTop: 12 }} onClick={() => setOpen(true)}>
        Sign this version
      </button>
    );
  }

  return (
    <form action={action} style={{ marginTop: 12, display: "grid", gap: 9 }}>
      <input type="hidden" name="versionId" value={versionId} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select className="select" name="stage" value={stage} onChange={(e) => setStage(e.target.value)}
                style={{ width: 230 }}>
          <option value="preparer">Prepared by</option>
          <option value="reviewer">Reviewed by</option>
          <option value="approver" disabled={!canApproveAsManagement}>Approved for the auditor</option>
          <option value="management" disabled={!canApproveAsManagement}>Management&rsquo;s assertion</option>
        </select>
        <select className="select" name="decision" defaultValue="approved" style={{ width: 130 }}>
          <option value="approved">Sign</option>
          <option value="rejected">Reject</option>
        </select>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input className="input" name="signerName" required placeholder="Your full name"
               defaultValue={defaults.name} style={{ flex: "1 1 180px" }} />
        <input className="input" name="signerTitle" placeholder="Your title"
               defaultValue={defaults.title} style={{ flex: "1 1 160px" }} />
      </div>
      <input className="input" name="note" placeholder="Note (optional)" />
      <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
        You are agreeing to this, and it is recorded with your name, title, the time, your address and the
        document hash {hash.slice(0, 12)}…
      </p>
      <p style={{ fontSize: 12.8, margin: 0, padding: "9px 11px", background: "var(--surface-2)", borderRadius: 8 }}>
        &ldquo;{statements[stage]}&rdquo;
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <SubmitButton className="btn btn-primary btn-sm" pending="Recording…">Record my sign-off</SubmitButton>
        <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
