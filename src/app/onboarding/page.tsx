"use client";

import { useActionState } from "react";
import { createOrg, type State } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Brand, Field } from "@/components/ui";

export default function Onboarding() {
  const [state, action] = useActionState<State, FormData>(createOrg, {});
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 480 }}>
        <div style={{ marginBottom: 22 }}><Brand href="/" /></div>
        <div className="card" style={{ padding: 24 }}>
          <h1 style={{ fontSize: 19, margin: "0 0 6px" }}>Set up your organisation</h1>
          <p className="muted" style={{ fontSize: 14, margin: "0 0 20px" }}>
            Everything you write lives under this organisation. You can invite colleagues in a moment.
          </p>
          <form action={action}>
            <Field label="Organisation name" hint="What people call the company day to day.">
              <input className="input" name="name" required autoFocus placeholder="Northwind" />
            </Field>
            <Field label="Legal entity name"
                   hint="The name that appears on contracts. The report is about this entity, and the checks compare against it.">
              <input className="input" name="legalName" placeholder="Northwind Technologies, Inc." />
            </Field>
            <Field label="Your name" hint="Printed on sign-offs.">
              <input className="input" name="fullName" placeholder="Alex Rivera" />
            </Field>
            <Field label="Your job title">
              <input className="input" name="jobTitle" placeholder="Head of Security" />
            </Field>
            {state.error && <p style={{ color: "var(--high)", fontSize: 13.5 }}>{state.error}</p>}
            <SubmitButton pending="Creating…">Create and start a description</SubmitButton>
          </form>
        </div>
      </div>
    </div>
  );
}
