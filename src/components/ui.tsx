import Link from "next/link";
import type { ReactNode } from "react";

export function Shell({ children, nav, sub }: { children: ReactNode; nav?: ReactNode; sub?: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{
        borderBottom: "1px solid var(--border)", background: "var(--surface)",
        position: "sticky", top: 0, zIndex: 20,
      }}>
        <div style={{
          maxWidth: 1180, margin: "0 auto", padding: "0 16px", height: 56,
          display: "flex", alignItems: "center", gap: 18,
        }}>
          {nav}
        </div>
        {sub}
      </header>
      <main style={{ maxWidth: 1180, margin: "0 auto", padding: "26px 16px 64px", width: "100%", flex: 1 }}>
        {children}
      </main>
    </div>
  );
}

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text)" }}>
      <span style={{
        width: 22, height: 22, borderRadius: 6, background: "var(--accent)",
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        color: "var(--accent-text)", fontSize: 12, fontWeight: 700,
      }}>S</span>
      <strong style={{ fontSize: 15, letterSpacing: "-.01em" }}>SDD Forge</strong>
    </Link>
  );
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div style={{
      display: "flex", gap: 16, alignItems: "flex-start", justifyContent: "space-between",
      flexWrap: "wrap", marginBottom: 20,
    }}>
      <div style={{ maxWidth: 680 }}>
        <h1 style={{ fontSize: 22, margin: 0, letterSpacing: "-.015em" }}>{title}</h1>
        {lead && <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>{lead}</p>}
      </div>
      {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div>}
    </div>
  );
}

export function Card({ children, pad = 18, style }: { children: ReactNode; pad?: number; style?: React.CSSProperties }) {
  return <div className="card" style={{ padding: pad, ...style }}>{children}</div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card" style={{ padding: "34px 22px", textAlign: "center" }}>
      <p style={{ margin: "0 0 6px", fontWeight: 600 }}>{title}</p>
      <div className="muted" style={{ fontSize: 14, maxWidth: 520, margin: "0 auto" }}>{children}</div>
    </div>
  );
}

const SEV_CLASS: Record<string, string> = {
  high: "pill-high", medium: "pill-medium", low: "pill-low", info: "pill-info",
};

export function Severity({ level }: { level: string }) {
  return <span className={`pill ${SEV_CLASS[level] ?? "pill-plain"}`}>{level}</span>;
}

const STATUS_CLASS: Record<string, string> = {
  approved: "pill-good", in_review: "pill-info", drafting: "pill-plain", not_started: "pill-plain",
};
const STATUS_LABEL: Record<string, string> = {
  approved: "Approved", in_review: "In review", drafting: "Drafting", not_started: "Not started",
};

export function SectionStatus({ status }: { status: string }) {
  return <span className={`pill ${STATUS_CLASS[status] ?? "pill-plain"}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function Bar({ value, total, tone = "var(--accent)" }: { value: number; total: number; tone?: string }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div style={{ background: "var(--surface-2)", borderRadius: 999, height: 6, overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: tone, transition: "width .3s" }} />
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "good"; children: ReactNode }) {
  const bg = tone === "warn" ? "var(--medium-soft)" : tone === "good" ? "var(--good-soft)" : "var(--info-soft)";
  const fg = tone === "warn" ? "var(--medium)" : tone === "good" ? "var(--good)" : "var(--info)";
  return (
    <div style={{
      background: bg, color: fg, borderRadius: 8, padding: "10px 12px", fontSize: 13.5,
      border: "1px solid color-mix(in srgb, currentColor 22%, transparent)", marginBottom: 16,
    }}>{children}</div>
  );
}
