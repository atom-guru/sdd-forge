import Link from "next/link";
import { requireProject } from "@/lib/tenant";
import { loadContext } from "@/lib/checks/run";
import { publicFootprintEnabled } from "@/lib/features";
import { DC_CRITERIA } from "@/lib/criteria";
import { words, plain } from "@/lib/checks/text";
import { Bar, Card, PageHeader, Severity } from "@/components/ui";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { findings } from "@/db/schema";

export default async function Overview({ params }: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;
  const data = await loadContext(ctx.org.id, ctx.project.id);

  const live = data.sections.filter((s) => s.focus !== "excluded");
  const written = live.filter((s) => words(plain(s.contentMd)) >= 15);
  const approved = live.filter((s) => s.status === "approved");

  const controlled = new Set(data.controls.flatMap((c) => c.criteria ?? []));
  const excused = new Set(data.scope.filter((s) => !s.applicable).map((s) => s.criterionId));
  const covered = data.applicableCriteria.filter((id) => controlled.has(id) || excused.has(id));

  const open = await db.select().from(findings)
    .where(and(eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id), eq(findings.status, "open")));
  const bySeverity = ["high", "medium", "low", "info"]
    .map((s) => ({ severity: s, n: open.filter((f) => f.severity === s).length }))
    .filter((x) => x.n > 0);

  const dcState = DC_CRITERIA
    .filter((d) => !(d.type2Only && ctx.project.reportType !== "type2"))
    .map((d) => {
      const secs = live.filter((s) => (s.dcRefs ?? []).includes(d.id));
      const done = secs.filter((s) => words(plain(s.contentMd)) >= 15);
      return { ...d, total: secs.length, done: done.length };
    });

  const next = nextSteps({
    sections: live.length, written: written.length, approved: approved.length,
    controls: data.controls.length, coverage: covered.length, applicable: data.applicableCriteria.length,
    vendors: data.vendors.length, cuecs: data.cuecs.length,
    docs: data.documents.length, high: open.filter((f) => f.severity === "high").length,
    publicPages: publicFootprintEnabled()
      ? data.publicSources.filter((s) => s.status === "ok").length
      : -1,   // -1 means "do not suggest it"
    base,
  });

  return (
    <>
      <PageHeader
        title="Where this stands"
        lead="What a service auditor will look for, and what is still missing."
        actions={<Link className="btn btn-primary" href={`${base}/outline`}>Open the document</Link>}
      />

      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", marginBottom: 20 }}>
        <Stat label="Sections written" value={`${written.length}/${live.length}`}
              bar={{ value: written.length, total: live.length }} href={`${base}/outline`} />
        <Stat label="Sections approved" value={`${approved.length}/${live.length}`}
              bar={{ value: approved.length, total: live.length, tone: "var(--good)" }} href={`${base}/outline`} />
        <Stat label="Criteria with a control or a reason" value={`${covered.length}/${data.applicableCriteria.length}`}
              bar={{ value: covered.length, total: data.applicableCriteria.length, tone: covered.length === data.applicableCriteria.length ? "var(--good)" : "var(--medium)" }}
              href={`${base}/coverage`} />
        <Stat label="Open findings" value={String(open.length)} href={`${base}/checks`}
              extra={bySeverity.length
                ? <div style={{ display: "flex", gap: 5, marginTop: 8 }}>
                    {bySeverity.map((s) => <span key={s.severity} className="pill pill-plain">{s.n} <Severity level={s.severity} /></span>)}
                  </div>
                : <p className="muted" style={{ fontSize: 13, margin: "8px 0 0" }}>Nothing open.</p>} />
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))" }}>
        <Card>
          <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>What to do next</h2>
          <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>
            In the order that unblocks the most.
          </p>
          {next.length ? (
            <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 10 }}>
              {next.map((s, i) => (
                <li key={i} style={{ fontSize: 13.8 }}>
                  <Link href={s.href}>{s.title}</Link>
                  <div className="muted" style={{ fontSize: 13 }}>{s.why}</div>
                </li>
              ))}
            </ol>
          ) : (
            <p style={{ fontSize: 14, margin: 0 }}>
              Everything that can be checked mechanically is clear. Take a version and send it for sign-off.
            </p>
          )}
        </Card>

        <Card>
          <h2 style={{ fontSize: 15, margin: "0 0 4px" }}>Description criteria</h2>
          <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>
            Whether each DC 200 criterion has something written against it. Written is not the same as adequate —
            that judgement is your auditor&rsquo;s.
          </p>
          <div style={{ display: "grid", gap: 9 }}>
            {dcState.map((d) => (
              <div key={d.id} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13.5 }}>
                <span className={`pill ${d.done === d.total && d.total > 0 ? "pill-good" : d.done > 0 ? "pill-low" : "pill-plain"}`}
                      style={{ minWidth: 46, justifyContent: "center" }}>
                  {d.id}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  {d.title}
                  <span className="faint" style={{ display: "block", fontSize: 12.5 }}>{d.summary}</span>
                </span>
                <span className="muted" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>{d.done}/{d.total}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, bar, href, extra }: {
  label: string; value: string; href: string;
  bar?: { value: number; total: number; tone?: string }; extra?: React.ReactNode;
}) {
  return (
    <Link href={href} className="card" style={{ padding: 15, color: "var(--text)", display: "block" }}>
      <div className="muted" style={{ fontSize: 12.5 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600, margin: "3px 0 9px", letterSpacing: "-.02em" }}>{value}</div>
      {bar && <Bar value={bar.value} total={bar.total} tone={bar.tone} />}
      {extra}
    </Link>
  );
}

function nextSteps(x: {
  sections: number; written: number; approved: number; controls: number; coverage: number;
  applicable: number; vendors: number; cuecs: number; docs: number; high: number;
  publicPages: number; base: string;
}) {
  const out: { title: string; why: string; href: string }[] = [];
  if (x.high > 0) {
    out.push({
      title: `Clear ${x.high} finding${x.high === 1 ? "" : "s"} marked high`,
      why: "These are the ones a service auditor raises on a first read.",
      href: `${x.base}/checks`,
    });
  }
  if (!x.controls) {
    out.push({
      title: "Import your control matrix",
      why: "Half the checks stay switched off until the tool can see your controls.",
      href: `${x.base}/controls`,
    });
  } else if (x.coverage < x.applicable) {
    out.push({
      title: `Close ${x.applicable - x.coverage} criteria with no control`,
      why: "Every applicable criterion needs a control or a stated reason it does not apply.",
      href: `${x.base}/coverage`,
    });
  }
  if (x.written < x.sections) {
    out.push({
      title: `Write ${x.sections - x.written} remaining section${x.sections - x.written === 1 ? "" : "s"}`,
      why: "Invite the people who actually know the answers rather than guessing on their behalf.",
      href: `${x.base}/outline`,
    });
  }
  if (!x.vendors) {
    out.push({
      title: "Record your subservice organisations",
      why: "Carve-out is the usual choice, and it obliges you to state the controls you are relying on.",
      href: `${x.base}/vendors`,
    });
  }
  if (!x.docs) {
    out.push({
      title: "Upload a policy or last year's description",
      why: "The contradiction checks need something to compare against.",
      href: `${x.base}/documents`,
    });
  }
  if (x.publicPages === 0) {
    out.push({
      title: "Read your own public pages",
      why: "Your trust page and subprocessor list are already promises. Customers read them, and so will your auditor.",
      href: `${x.base}/public`,
    });
  }
  if (x.written === x.sections && x.approved < x.sections) {
    out.push({
      title: "Send sections for review",
      why: "Approvals are recorded per section, so sign-off at the end is a formality rather than a scramble.",
      href: `${x.base}/outline`,
    });
  }
  return out.slice(0, 5);
}
