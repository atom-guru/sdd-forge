"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { renderMarkdown } from "@/lib/markdown";
import { Severity } from "@/components/ui";
import type { DraftState, SaveState } from "./actions";

type Props = {
  orgSlug: string; projectSlug: string; sectionKey: string;
  title: string; guidance: string; prompts: string[];
  dcRefs: { id: string; title: string }[];
  focusLabel: string; focusNote: string; wordTarget: number;
  content: string; status: string;
  canEdit: boolean; canApprove: boolean; generated: boolean; aiAvailable: boolean;
  save: (prev: SaveState, form: FormData) => Promise<SaveState>;
  draft: (prev: DraftState, form: FormData) => Promise<DraftState>;
  regenerate: () => Promise<void>;
  comment: (form: FormData) => Promise<void>;
  resolve: (form: FormData) => Promise<void>;
  restore: (form: FormData) => Promise<void>;
  setStatus: (form: FormData) => Promise<void>;
  comments: { id: string; body: string; status: string; kind: string; who: string; when: string }[];
  versions: { id: string; when: string; who: string; note: string | null; words: number }[];
  findings: { id: string; severity: string; title: string; detail: string | null }[];
  nav: { prev: { href: string; title: string } | null; next: { href: string; title: string } | null; outline: string; checks: string };
};

type Panel = "guidance" | "comments" | "history" | "findings";

export function Editor(p: Props) {
  const [text, setText] = useState(p.content);
  const [preview, setPreview] = useState(false);
  const [panel, setPanel] = useState<Panel>(p.findings.length ? "findings" : "guidance");
  const [showAi, setShowAi] = useState(false);
  const [saveState, saveAction] = useActionState<SaveState, FormData>(p.save, {});
  const [draftState, draftAction] = useActionState<DraftState, FormData>(p.draft, {});
  const area = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const dirty = text !== p.content;
  const count = text.trim().split(/\s+/).filter(Boolean).length;

  useEffect(() => { setText(p.content); }, [p.content]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (dirty && p.canEdit) formRef.current?.requestSubmit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, p.canEdit]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const wrap = (before: string, after = before) => {
    const el = area.current;
    if (!el) return;
    const [s, e] = [el.selectionStart, el.selectionEnd];
    const next = text.slice(0, s) + before + text.slice(s, e) + after + text.slice(e);
    setText(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + before.length, e + before.length); });
  };

  const atLineStart = (prefix: string) => {
    const el = area.current;
    if (!el) return;
    const s = el.selectionStart;
    const lineStart = text.lastIndexOf("\n", s - 1) + 1;
    setText(text.slice(0, lineStart) + prefix + text.slice(lineStart));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + prefix.length, s + prefix.length); });
  };

  const insert = (snippet: string) => {
    const el = area.current;
    const s = el?.selectionStart ?? text.length;
    setText(text.slice(0, s) + snippet + text.slice(s));
  };

  const pct = p.wordTarget ? Math.min(100, Math.round((count / p.wordTarget) * 100)) : 0;

  return (
    <div style={{ display: "grid", gap: 18, gridTemplateColumns: "minmax(0, 1fr) 320px", alignItems: "start" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 4 }}>
          <Link href={p.nav.outline} className="muted" style={{ fontSize: 13 }}>← Outline</Link>
          {p.dcRefs.map((d) => (
            <span key={d.id} className="pill pill-plain" title={d.title}>{d.id}</span>
          ))}
          <span className="pill pill-plain" title={p.focusNote}>{p.focusLabel}</span>
          {p.generated && <span className="pill pill-info">generated from a register</span>}
        </div>

        <h1 style={{ fontSize: 20, margin: "0 0 12px", letterSpacing: "-.015em" }}>{p.title}</h1>

        {!p.canEdit && (
          <div style={{ background: "var(--surface-2)", padding: "9px 12px", borderRadius: 8,
                        fontSize: 13.5, marginBottom: 12 }} className="muted">
            Read-only for you. You can still comment — use the panel on the right.
          </div>
        )}

        {p.generated && p.canEdit && (
          <div style={{ background: "var(--info-soft)", color: "var(--info)", padding: "10px 12px",
                        borderRadius: 8, fontSize: 13.5, marginBottom: 12,
                        display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1 }}>
              This section is built from a register, so the two cannot drift apart. Regenerating replaces
              everything below.
            </span>
            <form action={p.regenerate}>
              <button className="btn btn-sm" type="submit">Regenerate</button>
            </form>
          </div>
        )}

        <form action={saveAction} ref={formRef}>
          <div style={{
            border: "1px solid var(--border)", borderRadius: "10px 10px 0 0", background: "var(--surface)",
            padding: "6px 8px", display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap",
            borderBottom: "none",
          }}>
            {p.canEdit && !preview && (
              <>
                <TB onClick={() => wrap("**")} title="Bold"><strong>B</strong></TB>
                <TB onClick={() => wrap("_")} title="Italic"><em>I</em></TB>
                <TB onClick={() => atLineStart("### ")} title="Heading">H</TB>
                <TB onClick={() => atLineStart("- ")} title="Bullet list">•</TB>
                <TB onClick={() => atLineStart("1. ")} title="Numbered list">1.</TB>
                <TB onClick={() => insert("\n\n| Column | Column |\n| --- | --- |\n| | |\n")} title="Table">▦</TB>
                <span style={{ width: 1, height: 18, background: "var(--border)", margin: "0 4px" }} />
              </>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setPreview(!preview)}>
              {preview ? "Edit" : "Preview"}
            </button>
            {p.aiAvailable && p.canEdit && (
              <button type="button" className="btn btn-sm" onClick={() => setShowAi(!showAi)}>
                Draft from notes
              </button>
            )}
            <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center" }}>
              <span className="faint" style={{ fontSize: 12.5 }}>
                {count} words{p.wordTarget ? ` · target ${p.wordTarget}` : ""}
              </span>
              {p.wordTarget > 0 && (
                <span style={{ width: 54, height: 5, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
                  <span style={{
                    display: "block", height: "100%", width: `${pct}%`,
                    background: pct >= 70 ? "var(--good)" : pct >= 35 ? "var(--medium)" : "var(--border-strong)",
                  }} />
                </span>
              )}
            </div>
          </div>

          {preview ? (
            <div className="card prose" style={{
              borderRadius: "0 0 10px 10px", padding: "16px 18px", minHeight: 380,
            }} dangerouslySetInnerHTML={{ __html: renderMarkdown(text || "_Nothing written yet._") }} />
          ) : (
            <textarea
              ref={area}
              name="contentMd"
              className="textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              readOnly={!p.canEdit}
              spellCheck
              style={{
                borderRadius: "0 0 10px 10px", minHeight: 440, fontSize: 14.5,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", lineHeight: 1.7,
              }}
              placeholder={p.prompts.length
                ? `Answer these, in prose:\n\n${p.prompts.map((q) => `• ${q}`).join("\n")}`
                : "Write the section here. Markdown works: **bold**, ## headings, - lists, and tables."}
            />
          )}
          {preview && <input type="hidden" name="contentMd" value={text} />}

          {p.canEdit && (
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
              <button className="btn btn-primary" type="submit" disabled={!dirty}>
                {dirty ? "Save" : "Saved"}
              </button>
              <input className="input" name="note" placeholder="What changed? (optional, kept with the version)"
                     style={{ flex: "1 1 240px", maxWidth: 360, fontSize: 13 }} />
              {saveState.error && <span style={{ color: "var(--high)", fontSize: 13 }}>{saveState.error}</span>}
              {!dirty && saveState.savedAt && <span className="faint" style={{ fontSize: 13 }}>Saved.</span>}
              {dirty && <span className="faint" style={{ fontSize: 13 }}>Unsaved changes · ⌘S</span>}
            </div>
          )}
        </form>

        {showAi && p.canEdit && (
          <div className="card" style={{ marginTop: 14, padding: 16 }}>
            <h3 style={{ fontSize: 14, margin: "0 0 4px" }}>Draft from your notes</h3>
            <p className="muted" style={{ fontSize: 13, margin: "0 0 10px" }}>
              Bullet points are enough. Nothing is invented — anything important that is missing comes back as a
              &ldquo;still needed&rdquo; list rather than a guess. Read it before you keep it.
            </p>
            <form action={draftAction}>
              <textarea className="textarea" name="notes" rows={6}
                        placeholder={p.prompts.map((q) => `- ${q}\n  `).join("\n")} />
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10 }}>
                <button className="btn" type="submit">Write a draft</button>
                {draftState.error && <span style={{ color: "var(--high)", fontSize: 13 }}>{draftState.error}</span>}
              </div>
            </form>
            {draftState.draft && (
              <div style={{ marginTop: 12 }}>
                <div className="card prose" style={{ padding: 14, background: "var(--surface-2)", maxHeight: 320, overflow: "auto" }}
                     dangerouslySetInnerHTML={{ __html: renderMarkdown(draftState.draft) }} />
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button className="btn btn-primary btn-sm" type="button"
                          onClick={() => { setText(draftState.draft!); setShowAi(false); }}>
                    Replace the section with this
                  </button>
                  <button className="btn btn-sm" type="button"
                          onClick={() => setText(`${text}\n\n${draftState.draft}`.trim())}>
                    Append it
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20, gap: 12, flexWrap: "wrap" }}>
          {p.nav.prev
            ? <Link className="btn btn-sm" href={p.nav.prev.href}>← {p.nav.prev.title}</Link>
            : <span />}
          {p.nav.next && <Link className="btn btn-sm" href={p.nav.next.href}>{p.nav.next.title} →</Link>}
        </div>
      </div>

      <aside style={{ position: "sticky", top: 72, display: "grid", gap: 12 }}>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 12.5, marginBottom: 8 }} className="muted">Status</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["drafting", "in_review", "approved"] as const).map((s) => (
              <form action={p.setStatus} key={s}>
                <input type="hidden" name="key" value={p.sectionKey} />
                <input type="hidden" name="status" value={s} />
                <button className={`btn btn-sm ${p.status === s ? "btn-primary" : ""}`} type="submit"
                        disabled={s === "approved" && !p.canApprove}>
                  {s === "in_review" ? "In review" : s === "approved" ? "Approved" : "Drafting"}
                </button>
              </form>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", borderBottom: "1px solid var(--border)" }}>
            {([
              ["guidance", "Guidance"],
              ["findings", `Findings${p.findings.length ? ` (${p.findings.length})` : ""}`],
              ["comments", `Comments${p.comments.filter((c) => c.status === "open").length ? ` (${p.comments.filter((c) => c.status === "open").length})` : ""}`],
              ["history", "History"],
            ] as [Panel, string][]).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setPanel(id)}
                style={{
                  flex: 1, padding: "8px 4px", fontSize: 12.5, cursor: "pointer", background: "none",
                  border: "none", borderBottom: `2px solid ${panel === id ? "var(--accent)" : "transparent"}`,
                  color: panel === id ? "var(--text)" : "var(--text-muted)",
                  fontWeight: panel === id ? 600 : 400, marginBottom: -1,
                }}>
                {label}
              </button>
            ))}
          </div>

          <div style={{ padding: 14, maxHeight: 520, overflow: "auto" }}>
            {panel === "guidance" && (
              <>
                <p style={{ fontSize: 13.5, margin: "0 0 12px" }}>{p.guidance}</p>
                <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
                  What this section has to answer
                </div>
                <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13.3, display: "grid", gap: 7 }}>
                  {p.prompts.map((q, i) => <li key={i}>{q}</li>)}
                </ul>
                <p className="faint" style={{ fontSize: 12.5, marginTop: 14, marginBottom: 0 }}>
                  {p.focusNote}
                </p>
              </>
            )}

            {panel === "findings" && (
              p.findings.length ? (
                <div style={{ display: "grid", gap: 12 }}>
                  {p.findings.map((f) => (
                    <div key={f.id}>
                      <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                        <Severity level={f.severity} />
                        <span style={{ fontSize: 13.3, fontWeight: 500 }}>{f.title}</span>
                      </div>
                      {f.detail && <p className="muted" style={{ fontSize: 12.8, margin: "4px 0 0" }}>{f.detail}</p>}
                    </div>
                  ))}
                  <Link href={p.nav.checks} style={{ fontSize: 13 }}>All findings →</Link>
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13.3, margin: 0 }}>
                  Nothing open against this section. <Link href={p.nav.checks}>Run the checks</Link> after a
                  round of edits.
                </p>
              )
            )}

            {panel === "comments" && (
              <>
                <form action={p.comment} style={{ marginBottom: 14 }}>
                  <textarea className="textarea" name="body" rows={3} required
                            placeholder="Ask a question, or leave a note for whoever picks this up." />
                  <button className="btn btn-sm" type="submit" style={{ marginTop: 8 }}>Comment</button>
                </form>
                <div style={{ display: "grid", gap: 12 }}>
                  {p.comments.length === 0 && (
                    <p className="muted" style={{ fontSize: 13.3, margin: 0 }}>No comments yet.</p>
                  )}
                  {p.comments.map((c) => (
                    <div key={c.id} style={{ opacity: c.status === "resolved" ? 0.5 : 1 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "baseline", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 12.8 }}>{c.who}</strong>
                        {c.kind === "auditor" && <span className="pill pill-info" style={{ fontSize: 10.5 }}>auditor</span>}
                        <span className="faint" style={{ fontSize: 11.5 }}>{c.when}</span>
                      </div>
                      <p style={{ fontSize: 13.3, margin: "3px 0 4px", whiteSpace: "pre-wrap" }}>{c.body}</p>
                      {c.status === "open" && (
                        <form action={p.resolve}>
                          <input type="hidden" name="id" value={c.id} />
                          <button className="btn btn-sm" type="submit" style={{ fontSize: 11.5, padding: "2px 7px" }}>
                            Resolve
                          </button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            {panel === "history" && (
              p.versions.length ? (
                <div style={{ display: "grid", gap: 11 }}>
                  {p.versions.map((v) => (
                    <div key={v.id} style={{ fontSize: 12.8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span>{v.when}</span>
                        <span className="faint">{v.words} words</span>
                      </div>
                      <div className="muted">{v.who}{v.note ? ` — ${v.note}` : ""}</div>
                      {p.canEdit && (
                        <form action={p.restore}>
                          <input type="hidden" name="id" value={v.id} />
                          <button className="btn btn-sm" type="submit"
                                  style={{ fontSize: 11.5, padding: "2px 7px", marginTop: 4 }}>
                            Restore this
                          </button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13.3, margin: 0 }}>
                  No earlier versions yet. Every save that changes the text keeps the previous one.
                </p>
              )
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function TB({ onClick, title, children }: { onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={title}
      style={{
        border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)",
        padding: "3px 8px", borderRadius: 5, fontSize: 13, minWidth: 28,
      }}>
      {children}
    </button>
  );
}
