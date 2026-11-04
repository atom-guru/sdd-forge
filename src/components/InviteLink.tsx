"use client";

import { useState } from "react";

/**
 * The invitation link, shown once, with a button that copies it.
 *
 * Email is the first way in and this is the second: paste it into whatever the
 * person actually reads. It exists because mail is unreliable in ways nobody
 * inviting a colleague can diagnose — a filter, a quarantine, an unsigned
 * sender — and waiting for a support thread to establish that is worse than
 * handing over the link.
 *
 * Shown once and never again. Only the hash of the token is stored, so there is
 * nothing to show later; a pending invitation gets a fresh link instead, which
 * retires the old one. That is a deliberate trade: a stolen database should not
 * be a set of working invitations.
 */
export function InviteLink({ url, note }: { url: string; note?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard access can be refused, and an unreachable clipboard must not
      // look like a broken link. The field is selectable either way.
      const el = document.getElementById("invite-link-field") as HTMLInputElement | null;
      el?.select();
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div style={{
      marginTop: 12, padding: "12px 13px", borderRadius: 8,
      background: "var(--accent-soft)", border: "1px solid var(--border)",
    }}>
      <div style={{ fontSize: 12.6, fontWeight: 600, marginBottom: 7 }}>
        Or send this link yourself
      </div>
      <div style={{ display: "flex", gap: 7 }}>
        <input
          id="invite-link-field"
          className="input"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          style={{ flex: 1, fontSize: 12.4, fontFamily: "Menlo, monospace" }}
        />
        <button type="button" className="btn btn-sm btn-primary" onClick={copy} style={{ whiteSpace: "nowrap" }}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="muted" style={{ fontSize: 12.2, margin: "8px 0 0", lineHeight: 1.45 }}>
        {note ?? "It signs in whoever opens it, as the person it was addressed to — so send it to them and nobody else. It is shown only now; afterwards you can issue a fresh one, which retires this."}
      </p>
    </div>
  );
}
