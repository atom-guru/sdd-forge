"use client";

import { useState, useTransition } from "react";
import { Card } from "@/components/ui";
import { addUrl, researchFootprint, scanOneDomain, type ScanResult } from "./actions";

type Line = { domain: string; state: "waiting" | "reading" | "done" | "failed"; detail?: string };

export function ScanPanel({ orgSlug, projectSlug, domains, aiAvailable, canEdit }: {
  orgSlug: string; projectSlug: string; domains: string[]; aiAvailable: boolean; canEdit: boolean;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [urlMsg, setUrlMsg] = useState<string | null>(null);
  const [beyond, setBeyond] = useState(false);
  const [research, setResearch] = useState<{ summary?: string; error?: string; claims?: number } | null>(null);
  const [, startTransition] = useTransition();

  const describe = (r: ScanResult) =>
    r.error ? r.error
      : `${r.kept} page${r.kept === 1 ? "" : "s"} kept from ${r.read} address${r.read === 1 ? "" : "es"}` +
        `${r.claims ? `, ${r.claims} claims` : ""}`;

  async function scanAll(rescan: boolean) {
    if (!domains.length || busy) return;
    setBusy(true);
    setNotes([]);
    setLines(domains.map((d) => ({ domain: d, state: "waiting" })));
    const collected: string[] = [];

    for (const domain of domains) {
      setLines((cur) => cur.map((l) => (l.domain === domain ? { ...l, state: "reading" } : l)));
      const res = await scanOneDomain(orgSlug, projectSlug, domain, rescan);
      collected.push(...(res.notes ?? []));
      setLines((cur) => cur.map((l) =>
        l.domain === domain
          ? { ...l, state: res.error ? "failed" : "done", detail: describe(res) }
          : l));
    }
    setNotes(collected);
    setBusy(false);
    startTransition(() => { /* the page revalidated server-side; let it repaint */ });
  }

  async function submitUrl() {
    if (!url.trim() || busy) return;
    setBusy(true);
    setUrlMsg(null);
    const res = await addUrl(orgSlug, projectSlug, url);
    setUrlMsg(res.error ?? `Read it — ${res.claims ?? 0} claims found.`);
    if (!res.error) setUrl("");
    setBusy(false);
  }

  async function runResearch() {
    if (busy) return;
    setBusy(true);
    setResearch(null);
    const res = await researchFootprint(orgSlug, projectSlug, beyond);
    setResearch(res);
    setBusy(false);
  }

  if (!canEdit) {
    return (
      <Card>
        <p className="muted" style={{ fontSize: 13.5, margin: 0 }}>
          Your role can read what was found but cannot start a scan.
        </p>
      </Card>
    );
  }

  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <button className="btn btn-primary" onClick={() => scanAll(false)} disabled={busy || !domains.length}>
          {busy ? "Reading…" : "Read our public pages"}
        </button>
        <button className="btn" onClick={() => scanAll(true)} disabled={busy || !domains.length}>
          Re-read everything
        </button>
        <span className="faint" style={{ fontSize: 12.8 }}>
          {domains.length
            ? `${domains.length} domain${domains.length === 1 ? "" : "s"} · about half a minute each`
            : "Add a domain below first."}
        </span>
      </div>

      {lines.length > 0 && (
        <div style={{ marginTop: 12, display: "grid", gap: 5 }}>
          {lines.map((l) => (
            <div key={l.domain} style={{ fontSize: 13.3, display: "flex", gap: 8, alignItems: "baseline" }}>
              <span className={`pill ${l.state === "done" ? "pill-good" : l.state === "failed" ? "pill-high" : "pill-plain"}`}>
                {l.state === "waiting" ? "queued" : l.state === "reading" ? "reading" : l.state}
              </span>
              <strong style={{ fontSize: 13 }}>{l.domain}</strong>
              <span className="muted">{l.detail ?? ""}</span>
            </div>
          ))}
        </div>
      )}

      {notes.map((n, i) => (
        <p key={i} style={{ fontSize: 13, color: "var(--medium)", margin: "10px 0 0" }}>{n}</p>
      ))}

      <div style={{ borderTop: "1px solid var(--border)", marginTop: 16, paddingTop: 14,
                    display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <input className="input" value={url} placeholder="Or paste one page: https://…/security"
               onChange={(e) => setUrl(e.target.value)}
               onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitUrl(); } }}
               style={{ flex: "1 1 280px", maxWidth: 460 }} />
        <button className="btn" onClick={submitUrl} disabled={busy || !url.trim()}>Read that page</button>
        {urlMsg && <span className="muted" style={{ fontSize: 13 }}>{urlMsg}</span>}
      </div>

      <div style={{ borderTop: "1px solid var(--border)", marginTop: 14, paddingTop: 14 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn" onClick={runResearch} disabled={busy || !aiAvailable || !domains.length}
                  title={aiAvailable ? "" : "Add an Anthropic key in Settings to switch this on."}>
            Search the web as well
          </button>
          <label style={{ fontSize: 13, display: "flex", gap: 7, alignItems: "center" }}>
            <input type="checkbox" checked={beyond} onChange={(e) => setBeyond(e.target.checked)}
                   disabled={!aiAvailable} />
            <span className={aiAvailable ? "" : "faint"}>Look beyond our own domains</span>
          </label>
        </div>
        <p className="muted" style={{ fontSize: 12.8, margin: "8px 0 0", maxWidth: 640 }}>
          The scan above reads pages straight from your server and needs no API key, but it cannot see a site
          that renders in the browser. The search can — it reads the way a person would, and finds pages that
          are not at the usual addresses. Leave the box unticked and it stays on your own domains; tick it and
          it will also look for status pages, trust portals and notices published elsewhere.
        </p>
        {research?.error && (
          <p style={{ color: "var(--high)", fontSize: 13.3, margin: "10px 0 0" }}>{research.error}</p>
        )}
        {research?.summary && (
          <div style={{ marginTop: 10, fontSize: 13.3 }}>
            <p style={{ margin: "0 0 4px" }}>{research.summary}</p>
            <span className="muted">{research.claims ?? 0} claims recorded.</span>
          </div>
        )}
      </div>
    </Card>
  );
}
