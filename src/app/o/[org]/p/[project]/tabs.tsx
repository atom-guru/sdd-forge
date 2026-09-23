"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "", label: "Overview" },
  { href: "/outline", label: "Write" },
  { href: "/controls", label: "Control matrix" },
  { href: "/coverage", label: "Coverage" },
  { href: "/vendors", label: "Subservice" },
  { href: "/cuecs", label: "User entity controls" },
  { href: "/log", label: "Incidents & changes" },
  { href: "/documents", label: "Documents" },
  { href: "/checks", label: "Checks" },
  { href: "/versions", label: "Versions & sign-off" },
  { href: "/team", label: "People" },
  { href: "/scope", label: "Scope" },
];

export function ProjectTabs({ base, openFindings, showPublic }: {
  base: string; openFindings: number; showPublic: boolean;
}) {
  const path = usePathname();
  const tabs = showPublic
    ? TABS.flatMap((t) => (t.href === "/documents"
        ? [t, { href: "/public", label: "Public footprint" }]
        : [t]))
    : TABS;
  return (
    <nav className="scroll-x" style={{ borderBottom: "1px solid var(--border)" }}>
      <div style={{ display: "flex", gap: 2, minWidth: "max-content" }}>
        {tabs.map((t) => {
          const href = `${base}${t.href}`;
          const active = t.href === "" ? path === base : path.startsWith(href);
          return (
            <Link key={t.href} href={href}
              style={{
                padding: "8px 11px", fontSize: 13.5, whiteSpace: "nowrap",
                color: active ? "var(--text)" : "var(--text-muted)",
                fontWeight: active ? 600 : 400,
                borderBottom: `2px solid ${active ? "var(--accent)" : "transparent"}`,
                marginBottom: -1,
              }}>
              {t.label}
              {t.href === "/checks" && openFindings > 0 && (
                <span className="pill pill-high" style={{ marginLeft: 6 }}>{openFindings}</span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
