"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { Card } from "@/components/ui";
import type { PublishState } from "./actions";

export function TakeVersion({ action, next }: {
  action: (prev: PublishState, form: FormData) => Promise<PublishState>;
  next: number;
}) {
  const [state, formAction] = useActionState<PublishState, FormData>(action, {});
  return (
    <Card>
      <form action={formAction} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <SubmitButton pending="Freezing…">Take version {next}</SubmitButton>
        <input className="input" name="label" placeholder="What is this version for? e.g. First draft to the auditor"
               style={{ flex: "1 1 260px", maxWidth: 420, fontSize: 13.5 }} />
        <label style={{ fontSize: 13, display: "flex", gap: 7, alignItems: "center" }}>
          <input type="checkbox" name="acknowledge" />
          <span className="muted">Take it even with high findings open</span>
        </label>
      </form>
      {state.error && <p style={{ color: "var(--high)", fontSize: 13.5, margin: "10px 0 0" }}>{state.error}</p>}
      {state.ok && <p style={{ color: "var(--good)", fontSize: 13.5, margin: "10px 0 0" }}>{state.ok}</p>}
    </Card>
  );
}
