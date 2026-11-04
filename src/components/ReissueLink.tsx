"use client";

import { useActionState } from "react";
import { InviteLink } from "@/components/InviteLink";

type State = { error?: string; ok?: string; link?: string };

/**
 * "New link" against an invitation that is still waiting.
 *
 * The original cannot be shown again — only its hash was kept — so this issues
 * a fresh one and retires the old. That is the answer to the question people
 * actually ask, which is not "what was the link" but "how do I get this person
 * in", usually after an email went somewhere nobody can find.
 */
export function ReissueLink({ id, action, label = "New link" }: {
  id: string;
  action: (prev: State, form: FormData) => Promise<State>;
  label?: string;
}) {
  const [state, formAction, pending] = useActionState<State, FormData>(action, {});

  return (
    <>
      <form action={formAction}>
        <input type="hidden" name="id" value={id} />
        <button className="btn btn-sm" type="submit" disabled={pending}>
          {pending ? "Issuing…" : label}
        </button>
      </form>
      {state.error && (
        <p style={{ color: "var(--high)", fontSize: 12.5, margin: "6px 0 0" }}>{state.error}</p>
      )}
      {state.link && (
        <InviteLink
          url={state.link}
          note="The previous link stopped working the moment this one was issued. Send this to them and nobody else — it signs in whoever opens it."
        />
      )}
    </>
  );
}
