"use client";

import { useActionState } from "react";
import { requestLink, type LoginState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { Brand } from "@/components/ui";

export default function LoginPage() {
  const [state, action] = useActionState<LoginState, FormData>(requestLink, {});

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ marginBottom: 22 }}><Brand href="/login" /></div>

        <div className="card" style={{ padding: 24 }}>
          <h1 style={{ fontSize: 19, margin: "0 0 6px" }}>Sign in</h1>
          <p className="muted" style={{ fontSize: 14, margin: "0 0 18px" }}>
            No password. We email you a link that works once.
          </p>

          {state.sent ? (
            <>
              <div style={{
                background: "var(--good-soft)", color: "var(--good)", padding: "12px 14px",
                borderRadius: 8, fontSize: 14,
              }}>
                Check <strong>{state.sent}</strong>. The link expires in 30 minutes.
              </div>
              {state.devLink && (
                <div style={{ marginTop: 14, fontSize: 13 }} className="muted">
                  <p style={{ margin: "0 0 6px" }}>
                    No mail server is configured, so here is the link directly:
                  </p>
                  <a href={state.devLink} style={{ wordBreak: "break-all" }}>{state.devLink}</a>
                </div>
              )}
            </>
          ) : (
            <form action={action}>
              <label className="field">
                <span className="lbl">Work email</span>
                <input className="input" name="email" type="email" required autoFocus
                       placeholder="you@company.com" autoComplete="email" />
              </label>
              {state.error && (
                <p style={{ color: "var(--high)", fontSize: 13.5, margin: "0 0 12px" }}>{state.error}</p>
              )}
              <SubmitButton pending="Sending…" className="btn btn-primary" style={{ width: "100%" }}>
                Email me a link
              </SubmitButton>
            </form>
          )}
        </div>

        <p className="faint" style={{ fontSize: 12.5, marginTop: 16, textAlign: "center" }}>
          Open source, Apache-2.0. Your description never leaves this installation.
        </p>
      </div>
    </div>
  );
}
