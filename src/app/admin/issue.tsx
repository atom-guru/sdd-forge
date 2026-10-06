"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Field } from "@/components/ui";
import type { InviteState } from "./actions";

export function IssueInvite({ action, defaultQuota }: {
  action: (prev: InviteState, form: FormData) => Promise<InviteState>;
  defaultQuota: number | null;
}) {
  const [state, formAction] = useActionState<InviteState, FormData>(action, {});
  return (
    <Card>
      <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>Invite an organisation</h2>
      <form action={formAction}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: "2 1 240px" }}>
            <Field label="Their email" hint="The person who will set it up.">
              <input className="input" name="email" type="email" required placeholder="cto@northwind.com" />
            </Field>
          </div>
          <div style={{ flex: "1 1 180px" }}>
            <Field label="Company (optional)" hint="Only so you can tell invitations apart.">
              <input className="input" name="organisationName" placeholder="Northwind" />
            </Field>
          </div>
          <div style={{ flex: "0 1 170px" }}>
            <Field label="Descriptions" hint="Each. Blank means no limit.">
              <input className="input" name="projectQuota" type="number" min="1" max="100"
                     defaultValue={defaultQuota ?? 1} placeholder="no limit" />
            </Field>
          </div>
          <div style={{ flex: "0 1 170px" }}>
            <Field label="Organisations"
                   hint="One per company they write for. Raise it only for somebody working across unrelated companies — the two cannot see each other.">
              <input className="input" name="orgQuota" type="number" min="1" max="50" defaultValue={1} />
            </Field>
          </div>
        </div>
        <Field label="A line for the email (optional)">
          <input className="input" name="note" placeholder="Here's the tool we discussed for your SOC 2 description." />
        </Field>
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
