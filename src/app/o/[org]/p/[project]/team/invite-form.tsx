"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card } from "@/components/ui";
import { ROLE_HELP, ROLE_LABEL, ROLE_RANK, type Role } from "@/lib/roles";
import type { InviteState } from "./actions";

export function InviteForm({ action, sections, maxRole }: {
  action: (prev: InviteState, form: FormData) => Promise<InviteState>;
  sections: { key: string; title: string }[];
  maxRole: Role;
}) {
  const [state, formAction] = useActionState<InviteState, FormData>(action, {});
  const [role, setRole] = useState<Role>("contributor");
  const roles = (["admin", "editor", "reviewer", "contributor", "auditor"] as Role[])
    .filter((r) => ROLE_RANK[r] <= ROLE_RANK[maxRole]);

  return (
    <Card>
      <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>Invite someone</h2>
      <form action={formAction}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <input className="input" name="email" type="email" required placeholder="colleague@company.com"
                 style={{ flex: "1 1 220px" }} />
          <select className="select" name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}
                  style={{ width: 190 }}>
            {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 12px" }}>{ROLE_HELP[role]}</p>

        {role === "contributor" && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12.8, fontWeight: 600, marginBottom: 6 }}>
              Which sections? They will see only these.
            </div>
            <div style={{
              display: "grid", gap: 4, gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
              maxHeight: 200, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: 10,
            }}>
              {sections.map((s) => (
                <label key={s.key} style={{ fontSize: 13, display: "flex", gap: 7, alignItems: "center" }}>
                  <input type="checkbox" name="sectionKeys" value={s.key} />
                  <span>{s.title}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <textarea className="textarea" name="message" rows={2}
                  placeholder="A line about what you need from them. It goes in the email."
                  style={{ marginBottom: 12 }} />

        <SubmitButton pending="Sending…">Send the invitation</SubmitButton>
      </form>

      {state.error && <p style={{ color: "var(--high)", fontSize: 13.5, margin: "10px 0 0" }}>{state.error}</p>}
      {state.ok && (
        <div style={{ marginTop: 10, fontSize: 13.5 }}>
          <p style={{ color: "var(--good)", margin: 0 }}>{state.ok}</p>
          {state.link && (
            <p className="muted" style={{ margin: "6px 0 0", wordBreak: "break-all" }}>
              <a href={state.link}>{state.link}</a>
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
