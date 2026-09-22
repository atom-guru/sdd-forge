"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui";
import { SectionStatus } from "@/components/ui";
import { FOCUS_LABEL, FOCUS_NOTE, type Focus } from "@/lib/profiles";

export type Row = {
  id: string;
  key: string;
  title: string;
  dcRefs: string[];
  generated: boolean;
  focus: string;
  status: string;
  words: number;
  target: number;
  owner: string | null;
  openComments: number;
  editable: boolean;
};

const DEPTHS: Focus[] = ["deep", "standard", "light", "excluded"];

export function OutlineList({ base, groups, canTune, setOne, setMany }: {
  base: string;
  groups: { group: string; items: Row[] }[];
  canTune: boolean;
  setOne: (form: FormData) => Promise<void>;
  setMany: (form: FormData) => Promise<void>;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkDepth, setBulkDepth] = useState<Focus>("standard");

  const all = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const chosen = all.filter((r) => picked.has(r.key));

  const toggle = (key: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });

  const toggleMany = (keys: string[], on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      for (const k of keys) { if (on) next.add(k); else next.delete(k); }
      return next;
    });

  const clear = () => setPicked(new Set());

  return (
    <>
      {/*
        Fixed to the bottom rather than in the flow: a bar that appears above the
        list pushes every row down the moment you tick the first box, and your
        second tick lands on the wrong section.
      */}
      {canTune && chosen.length > 0 && (
        <div style={{
          position: "fixed", left: 16, right: 16, bottom: 16, zIndex: 40,
          maxWidth: 1148, margin: "0 auto",
          background: "var(--surface)", border: "1px solid var(--accent)",
          borderRadius: 10, padding: "11px 14px",
          boxShadow: "0 6px 24px rgba(16, 24, 40, .18)",
        }}>
          <form action={setMany} onSubmit={() => setTimeout(clear, 0)}
                style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {chosen.map((r) => <input key={r.key} type="hidden" name="keys" value={r.key} />)}
            <strong style={{ fontSize: 13.5 }}>
              {chosen.length} section{chosen.length === 1 ? "" : "s"} selected
            </strong>
            <span className="muted" style={{ fontSize: 13 }}>· set depth to</span>
            <select className="select" name="focus" value={bulkDepth}
                    onChange={(e) => setBulkDepth(e.target.value as Focus)}
                    style={{ width: 140, fontSize: 13 }}>
              {DEPTHS.map((f) => <option key={f} value={f}>{FOCUS_LABEL[f]}</option>)}
            </select>
            <button className="btn btn-primary btn-sm" type="submit">Apply to all {chosen.length}</button>
            <button className="btn btn-sm" type="button" onClick={clear}>Clear</button>
            <span className="muted" style={{ fontSize: 12.5, flexBasis: "100%" }}>
              {FOCUS_NOTE[bulkDepth]}
            </span>
          </form>
        </div>
      )}

      <div style={{ display: "grid", gap: 18, paddingBottom: canTune && chosen.length ? 92 : 0 }}>
        {groups.map(({ group, items }) => {
          const keys = items.map((i) => i.key);
          const allOn = keys.every((k) => picked.has(k));
          return (
            <div key={group}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 0 8px" }}>
                <h2 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: ".05em",
                             color: "var(--text-faint)", margin: 0 }}>{group}</h2>
                {canTune && (
                  <button type="button" onClick={() => toggleMany(keys, !allOn)}
                          style={{ background: "none", border: "none", cursor: "pointer", padding: 0,
                                   fontSize: 12.3, color: "var(--accent)" }}>
                    {allOn ? "none" : "all"}
                  </button>
                )}
              </div>

              <Card pad={0}>
                {/* Column headings, so the two controls on the right say what they are. */}
                <div style={{
                  display: "flex", gap: 14, padding: "7px 16px", alignItems: "center",
                  borderBottom: "1px solid var(--border)", background: "var(--surface-2)",
                  borderRadius: "10px 10px 0 0",
                }}>
                  {canTune && (
                    <input type="checkbox" checked={allOn && keys.length > 0}
                           onChange={(e) => toggleMany(keys, e.target.checked)}
                           aria-label={`Select every section in ${group}`}
                           style={{ margin: 0 }} />
                  )}
                  <span style={{ flex: "1 1 280px", minWidth: 0, ...HEADING }}>Section</span>
                  <span style={{ width: 92, ...HEADING }}>Status</span>
                  <span style={{ width: canTune ? 176 : 110, ...HEADING }}>Depth</span>
                </div>

                {items.map((s, i) => {
                  const excluded = s.focus === "excluded";
                  const on = picked.has(s.key);
                  return (
                    <div key={s.id} style={{
                      display: "flex", gap: 14, padding: "13px 16px", alignItems: "center", flexWrap: "wrap",
                      borderTop: i ? "1px solid var(--border)" : "none",
                      background: on ? "var(--accent-soft)" : undefined,
                      opacity: excluded && !on ? 0.55 : 1,
                    }}>
                      {canTune && (
                        <input type="checkbox" checked={on} onChange={() => toggle(s.key)}
                               aria-label={`Select ${s.title}`} style={{ margin: 0 }} />
                      )}

                      <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                          <Link href={`${base}/s/${s.key}`} style={{ fontSize: 14.5, fontWeight: 600 }}>
                            {s.title}
                          </Link>
                          {s.dcRefs.map((d) => (
                            <span key={d} className="pill pill-plain" style={{ fontSize: 11 }}>{d}</span>
                          ))}
                          {s.generated && <span className="pill pill-info" style={{ fontSize: 11 }}>generated</span>}
                          {!s.editable && !excluded && (
                            <span className="faint" style={{ fontSize: 11.5 }}>read-only for you</span>
                          )}
                        </div>
                        <div className="muted" style={{ fontSize: 12.8, marginTop: 3 }}>
                          {excluded
                            ? "Not included in the document."
                            : <>{s.words} words{s.target ? ` of about ${s.target}` : ""}
                                {s.owner ? ` · ${s.owner}` : " · nobody assigned"}
                                {s.openComments
                                  ? ` · ${s.openComments} open comment${s.openComments === 1 ? "" : "s"}`
                                  : ""}
                              </>}
                        </div>
                      </div>

                      <div style={{ width: 92 }}>
                        <SectionStatus status={s.status} />
                      </div>

                      {canTune ? (
                        <form action={setOne} style={{ display: "flex", gap: 6, alignItems: "center", width: 176 }}>
                          <input type="hidden" name="key" value={s.key} />
                          {/*
                            Keyed on the value: an uncontrolled select keeps its
                            first defaultValue across re-renders, so after a bulk
                            change the row would show the old depth while the
                            target beside it showed the new one.
                          */}
                          <select className="select" name="focus" key={s.focus} defaultValue={s.focus}
                                  style={{ width: 132, fontSize: 13 }}
                                  title={FOCUS_NOTE[s.focus as Focus]}>
                            {DEPTHS.map((f) => <option key={f} value={f}>{FOCUS_LABEL[f]}</option>)}
                          </select>
                          <button className="btn btn-sm" type="submit">Set</button>
                        </form>
                      ) : (
                        <span className="pill pill-plain" style={{ width: 110 }}>
                          {FOCUS_LABEL[s.focus as Focus]}
                        </span>
                      )}
                    </div>
                  );
                })}
              </Card>
            </div>
          );
        })}
      </div>
    </>
  );
}

const HEADING: React.CSSProperties = {
  fontSize: 11, textTransform: "uppercase", letterSpacing: ".05em",
  color: "var(--text-faint)", fontWeight: 600,
};
