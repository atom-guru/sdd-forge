"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, Field } from "@/components/ui";
import type { SettingsState } from "./actions";

export function SettingsForms({ saveOrg, saveProfile, signOutEverywhere, canManage, org, me }: {
  saveOrg: (prev: SettingsState, form: FormData) => Promise<SettingsState>;
  saveProfile: (prev: SettingsState, form: FormData) => Promise<SettingsState>;
  signOutEverywhere: () => Promise<void>;
  canManage: boolean;
  org: { name: string; legalName: string; aiEnabled: boolean; hasKey: boolean; serverKey: boolean };
  me: { name: string; title: string; email: string };
}) {
  const [orgState, orgAction] = useActionState<SettingsState, FormData>(saveOrg, {});
  const [meState, meAction] = useActionState<SettingsState, FormData>(saveProfile, {});

  return (
    <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))" }}>
      <Card>
        <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>You</h2>
        <form action={meAction}>
          <Field label="Full name" hint="Printed against your sign-offs.">
            <input className="input" name="name" defaultValue={me.name} />
          </Field>
          <Field label="Job title">
            <input className="input" name="title" defaultValue={me.title} placeholder="Head of Security" />
          </Field>
          <p className="faint" style={{ fontSize: 12.8, margin: "0 0 12px" }}>Signed in as {me.email}</p>
          <SubmitButton pending="Saving…">Save</SubmitButton>
          {meState.ok && <p style={{ color: "var(--good)", fontSize: 13.3 }}>{meState.ok}</p>}
        </form>

        <div style={{ borderTop: "1px solid var(--border)", marginTop: 16, paddingTop: 14 }}>
          <form action={signOutEverywhere}>
            <button className="btn btn-sm btn-danger" type="submit">Sign out everywhere</button>
          </form>
          <p className="muted" style={{ fontSize: 12.8, margin: "6px 0 0" }}>
            Ends every session you have, on every device. Use it if a laptop goes missing.
          </p>
        </div>
      </Card>

      <Card>
        <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>Organisation</h2>
        <form action={orgAction}>
          <Field label="Name"><input className="input" name="name" defaultValue={org.name} disabled={!canManage} /></Field>
          <Field label="Legal entity name" hint="The default for new descriptions.">
            <input className="input" name="legalName" defaultValue={org.legalName} disabled={!canManage} />
          </Field>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14, marginTop: 4 }}>
            <label style={{ display: "flex", gap: 8, fontSize: 13.5, marginBottom: 10 }}>
              <input type="checkbox" name="aiEnabled" defaultChecked={org.aiEnabled} disabled={!canManage} />
              <span>
                Use AI review for this organisation
                <span className="muted" style={{ display: "block", fontSize: 12.8 }}>
                  The rule checks need no key and always run. AI adds a pass that finds contradictions sharing no
                  vocabulary. Your description and any uploaded documents are sent to Anthropic when it runs.
                </span>
              </span>
            </label>
            <Field label="Anthropic API key"
                   hint={org.hasKey
                     ? "A key is stored for this organisation. Type a new one to replace it."
                     : org.serverKey
                       ? "This server has a key configured. Set one here only if this organisation should use its own."
                       : "No key anywhere yet. Without one, the AI pass stays switched off and everything else works."}>
              <input className="input" name="aiKey" type="password" placeholder={org.hasKey ? "••••••••" : "sk-ant-…"}
                     disabled={!canManage} autoComplete="off" />
            </Field>
            {org.hasKey && canManage && (
              <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 12 }}>
                <input type="checkbox" name="clearKey" />
                <span>Remove the stored key</span>
              </label>
            )}
          </div>

          {canManage && <SubmitButton pending="Saving…">Save</SubmitButton>}
          {orgState.ok && <p style={{ color: "var(--good)", fontSize: 13.3 }}>{orgState.ok}</p>}
          {orgState.error && <p style={{ color: "var(--high)", fontSize: 13.3 }}>{orgState.error}</p>}
        </form>
      </Card>
    </div>
  );
}
