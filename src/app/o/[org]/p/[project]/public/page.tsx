import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { publicClaims, publicSources, vendors } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { aiConfigured } from "@/lib/ai";
import { publicFootprintEnabled } from "@/lib/features";
import { CLAIM_LABEL } from "@/lib/public/extract";
import { Card, Empty, Field, Notice, PageHeader } from "@/components/ui";
import { ScanPanel } from "./scan-panel";
import { addVendorFromClaim, removeSource, saveDomains, setSourceIncluded, triageClaim } from "./actions";

const KIND_LABEL: Record<string, string> = {
  trust: "Trust centre", security: "Security", privacy: "Privacy notice", terms: "Terms",
  sla: "Service level agreement", subprocessors: "Subprocessors", status: "Status page",
  dpa: "Data processing addendum", about: "About", other: "Other",
};

export default async function PublicFootprint({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  if (!publicFootprintEnabled()) notFound();

  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const [sources, claims, registered] = await Promise.all([
    db.select().from(publicSources)
      .where(and(eq(publicSources.orgId, ctx.org.id), eq(publicSources.projectId, ctx.project.id)))
      .orderBy(asc(publicSources.kind), asc(publicSources.url)),
    db.select().from(publicClaims)
      .where(and(eq(publicClaims.orgId, ctx.org.id), eq(publicClaims.projectId, ctx.project.id)))
      .orderBy(desc(publicClaims.createdAt)),
    db.select({ name: vendors.name }).from(vendors)
      .where(and(eq(vendors.orgId, ctx.org.id), eq(vendors.projectId, ctx.project.id))),
  ]);

  const canEdit = atLeast(ctx.role, "editor");
  const byId = new Map(sources.map((s) => [s.id, s]));
  const known = registered.map((v) => v.name.toLowerCase());
  const live = claims.filter((c) => c.status !== "dismissed");

  const groups = [...new Set(live.map((c) => c.kind))]
    .sort((a, b) => (CLAIM_LABEL[a] ?? a).localeCompare(CLAIM_LABEL[b] ?? b))
    .map((kind) => ({ kind, items: live.filter((c) => c.kind === kind) }));

  const ok = sources.filter((s) => s.status === "ok");

  return (
    <>
      <PageHeader
        title="Public footprint"
        lead="What your customers can already read. Your trust page, privacy notice, subprocessor list and status page are held against you whether or not the description agrees with them — so the checks compare the two."
      />

      {canEdit && (
        <Card style={{ marginBottom: 16 }}>
          <form action={saveDomains.bind(null, org, slug)}>
            <Field
              label="Domains we may read"
              hint="Your own domains only, separated by spaces or commas. Nothing is fetched until one is listed here, and nothing outside these domains is read unless you ask for the wider search.">
              <input className="input" name="domains" defaultValue={ctx.project.publicDomains.join(", ")}
                     placeholder="northwind.com, northwind.io" />
            </Field>
            <button className="btn btn-sm" type="submit">Save domains</button>
          </form>
        </Card>
      )}

      <ScanPanel
        orgSlug={org} projectSlug={slug}
        domains={ctx.project.publicDomains}
        aiAvailable={aiConfigured(ctx.org.aiEnabled ? ctx.org.aiKey : null)}
        canEdit={canEdit}
      />

      {!sources.length ? (
        <Empty title="Nothing read yet">
          Start with your own domain. Most of what this needs is at the addresses companies already use —
          /security, /privacy, /subprocessors, /sla — and it will follow your footer links for the rest.
        </Empty>
      ) : (
        <>
          <h2 style={{ fontSize: 15, margin: "18px 0 8px" }}>
            Pages found <span className="muted" style={{ fontWeight: 400, fontSize: 13.5 }}>
              — untick one to keep it out of the checks
            </span>
          </h2>
          <Card pad={0}>
            <div className="scroll-x">
              <table className="data">
                <thead>
                  <tr>
                    <th style={{ width: 150 }}>Kind</th>
                    <th>Page</th>
                    <th style={{ width: 110 }}>Read</th>
                    <th style={{ width: 110 }}>In checks</th>
                    {canEdit && <th style={{ width: 80 }} />}
                  </tr>
                </thead>
                <tbody>
                  {sources.map((s) => (
                    <tr key={s.id} style={{ opacity: s.status === "ok" ? 1 : 0.6 }}>
                      <td><span className="pill pill-plain">{KIND_LABEL[s.kind] ?? s.kind}</span></td>
                      <td>
                        <a href={s.url} target="_blank" rel="noreferrer noopener"
                           style={{ fontSize: 13.4, wordBreak: "break-all" }}>
                          {s.title || s.url}
                        </a>
                        <div className="faint" style={{ fontSize: 12.2, wordBreak: "break-all" }}>
                          {s.title ? s.url : ""}
                          {s.discoveredBy === "search" ? " · found by search" : ""}
                          {s.discoveredBy === "manual" ? " · added by hand" : ""}
                        </div>
                        {s.error && (
                          <div style={{ color: "var(--medium)", fontSize: 12.5 }}>{s.error}</div>
                        )}
                      </td>
                      <td className="muted" style={{ fontSize: 12.6 }}>
                        {s.text
                          ? `${Math.max(1, Math.round((s.text.length) / 1000))}k chars`
                          : s.discoveredBy === "search" ? "by the search" : "—"}
                      </td>
                      <td>
                        {canEdit ? (
                          <form action={setSourceIncluded.bind(null, org, slug)}>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="include" value={s.includeInChecks ? "no" : "yes"} />
                            <button className={`btn btn-sm ${s.includeInChecks ? "btn-primary" : ""}`} type="submit">
                              {s.includeInChecks ? "Included" : "Excluded"}
                            </button>
                          </form>
                        ) : (
                          <span className="muted">{s.includeInChecks ? "yes" : "no"}</span>
                        )}
                      </td>
                      {canEdit && (
                        <td>
                          <form action={removeSource.bind(null, org, slug)}>
                            <input type="hidden" name="id" value={s.id} />
                            <button className="btn btn-sm btn-danger" type="submit">Remove</button>
                          </form>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {groups.length > 0 && (
        <>
          <h2 style={{ fontSize: 15, margin: "22px 0 4px" }}>What you have published</h2>
          <p className="muted" style={{ fontSize: 13.3, margin: "0 0 12px", maxWidth: 700 }}>
            Every one of these is a statement a customer could hold you to, and the description has to agree
            with it. Run the checks after a scan and anything that disagrees comes back as a finding.
          </p>
          <div style={{ display: "grid", gap: 14 }}>
            {groups.map(({ kind, items }) => (
              <div key={kind}>
                <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: ".05em",
                             color: "var(--text-faint)", margin: "0 0 6px" }}>
                  {CLAIM_LABEL[kind] ?? kind}
                </h3>
                <Card pad={0}>
                  {items.map((c, i) => {
                    const src = c.sourceId ? byId.get(c.sourceId) : null;
                    const inRegister = c.kind === "subprocessor"
                      && known.some((n) => n === c.value.toLowerCase() || n.includes(c.value.toLowerCase()));
                    return (
                      <div key={c.id} style={{
                        padding: "11px 14px", borderTop: i ? "1px solid var(--border)" : "none",
                        display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start",
                        opacity: c.status === "accepted" ? 0.72 : 1,
                      }}>
                        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                          <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                            <strong style={{ fontSize: 14 }}>{c.value}</strong>
                            {c.occurredOn && <span className="pill pill-plain">{c.occurredOn}</span>}
                            {c.source === "ai" && <span className="pill pill-info">found by search</span>}
                            {c.status === "accepted" && <span className="pill pill-good">handled</span>}
                            {c.kind === "subprocessor" && (
                              inRegister
                                ? <span className="pill pill-good">in the register</span>
                                : <span className="pill pill-medium">not in the register</span>
                            )}
                          </div>
                          {c.quote && (
                            <p className="muted" style={{ fontSize: 12.8, margin: "4px 0 0", fontStyle: "italic" }}>
                              &ldquo;{c.quote.slice(0, 260)}&rdquo;
                            </p>
                          )}
                          {src && (
                            <a href={src.url} target="_blank" rel="noreferrer noopener"
                               className="faint" style={{ fontSize: 12.2, wordBreak: "break-all" }}>
                              {src.url}
                            </a>
                          )}
                        </div>
                        {atLeast(ctx.role, "contributor") && (
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {c.kind === "subprocessor" && !inRegister && canEdit && (
                              <form action={addVendorFromClaim.bind(null, org, slug)}>
                                <input type="hidden" name="id" value={c.id} />
                                <button className="btn btn-sm btn-primary" type="submit">
                                  Add to register
                                </button>
                              </form>
                            )}
                            <form action={triageClaim.bind(null, org, slug)}>
                              <input type="hidden" name="id" value={c.id} />
                              <input type="hidden" name="status"
                                     value={c.status === "accepted" ? "new" : "accepted"} />
                              <button className="btn btn-sm" type="submit">
                                {c.status === "accepted" ? "Reopen" : "Mark handled"}
                              </button>
                            </form>
                            <form action={triageClaim.bind(null, org, slug)}>
                              <input type="hidden" name="id" value={c.id} />
                              <input type="hidden" name="status" value="dismissed" />
                              <button className="btn btn-sm btn-danger" type="submit">Not ours</button>
                            </form>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </Card>
              </div>
            ))}
          </div>
        </>
      )}

      {ok.length > 0 && (
        <Notice tone="info">
          <Link href={`${base}/checks`}>Run the checks</Link> to compare these against the description —
          published commitments the description does not mention, subprocessors missing from the register,
          and status-page incidents that never reached the log.
        </Notice>
      )}

      <p className="muted" style={{ fontSize: 12.8, marginTop: 20, maxWidth: 700 }}>
        <strong>How it behaves.</strong> Only the domains listed above are read, one page at a time with a
        pause between them, and robots.txt is honoured. Addresses that resolve inside a private network are
        refused outright. Nothing is submitted, no form is filled, and no page is changed — this only reads
        what is already published.
      </p>
    </>
  );
}
