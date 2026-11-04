import Link from "next/link";
import { Brand, Card, PageHeader, Shell } from "@/components/ui";
import { defaultProjectQuota } from "@/lib/operator";
import { signupMode } from "@/lib/features";
import { issueInvite, loadAdminData, newPlatformInviteLink, revokeInvite, setInviteOrgQuota, setOrgQuota } from "./actions";
import { ReissueLink } from "@/components/ReissueLink";
import { IssueInvite } from "./issue";

/**
 * Every action the audit log records, in words. The fallback below turns an
 * unknown one into something readable rather than printing a database value at
 * somebody, but the point is for the fallback never to be needed.
 */
const ACTION_LABEL: Record<string, string> = {
  signed_in: "Sign-ins",
  invitation_sent: "Invitations sent",
  invitation_accepted: "Invitations accepted",
  member_role_changed: "Roles changed",
  member_removed: "People removed",
  sessions_revoked: "Sessions revoked",
  org_created: "Organisation created",
  org_settings_changed: "Settings changed",
  org_quota_changed: "Description limit changed",
  platform_invite_issued: "Platform invitations issued",
  platform_invite_revoked: "Platform invitations revoked",
  platform_invite_org_quota_changed: "Organisation allowance changed",
  project_created: "Descriptions started",
  scope_changed: "Scope changed",
  criterion_scope_changed: "Criteria scope changed",
  section_saved: "Sections written",
  section_generated: "Sections generated",
  section_drafted_with_ai: "Sections drafted with AI",
  section_restored: "Sections restored",
  section_status_changed: "Section status changed",
  section_depth_changed: "Section depth changed",
  section_depth_changed_in_bulk: "Section depth changed in bulk",
  section_focus_changed: "Section focus changed",
  checks_run: "Checks run",
  finding_triaged: "Findings triaged",
  version_taken: "Versions taken",
  version_signed: "Versions signed",
  document_uploaded: "Documents uploaded",
  document_exported: "Exports",
  control_matrix_imported: "Control matrices imported",
  control_matrix_cleared: "Control matrix cleared",
  incident_recorded: "Incidents recorded",
  change_recorded: "System changes recorded",
  cuecs_rolled_forward: "User entity controls rolled forward",
  public_domains_set: "Public domains set",
  public_pages_scanned: "Public pages scanned",
  public_footprint_searched: "Public footprint searched",
};
const actionLabel = (a: string) => ACTION_LABEL[a] ?? a.replace(/_/g, " ");

export default async function Admin() {
  const { invites, orgs, used, activity, activityDays } = await loadAdminData();

  const waiting = invites.filter((i) => !i.acceptedAt && !i.revokedAt && i.expiresAt > new Date());
  const settled = invites.filter((i) => !waiting.includes(i));
  const fallback = defaultProjectQuota();

  // Grouped by organisation, because the question is almost always about one of
  // them — "has that company sent an invitation yet". Ordered by most recent.
  const orgName = new Map(orgs.map((o) => [o.id, o.name]));
  const byOrg = new Map<string, typeof activity>();
  for (const row of activity) {
    const list = byOrg.get(row.orgId) ?? [];
    list.push(row);
    byOrg.set(row.orgId, list);
  }
  const groups = [...byOrg.entries()]
    .map(([orgId, rows]) => ({
      orgId,
      name: orgId === "platform" ? "Platform (your own actions)" : orgName.get(orgId) ?? orgId,
      rows: [...rows].sort((a, b) => +new Date(b.last) - +new Date(a.last)),
      last: rows.reduce((m, r) => (+new Date(r.last) > +new Date(m) ? r.last : m), rows[0].last),
    }))
    .sort((a, b) => +new Date(b.last) - +new Date(a.last));

  const when = (d: Date | string) => {
    const t = new Date(d);
    const mins = Math.round((Date.now() - t.getTime()) / 60000);
    if (mins < 60) return `${mins} min ago`;
    if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
    return `${Math.round(mins / 1440)} d ago`;
  };

  return (
    <Shell nav={<>
      <Brand href="/" />
      <span className="faint">/</span>
      <strong style={{ fontSize: 14 }}>Operator</strong>
      <div style={{ marginLeft: "auto" }}>
        <Link href="/" style={{ fontSize: 13.5, color: "var(--text-muted)" }}>Back to your organisations</Link>
      </div>
    </>}>
      <PageHeader
        title="Who is on this installation"
        lead={`Sign-in is set to ${signupMode().replace("_", " ")}. An invitation here brings a whole new organisation on and decides how many system descriptions it may hold.`}
      />

      <IssueInvite action={issueInvite} defaultQuota={fallback} />

      {waiting.length > 0 && (
        <>
          <h2 style={{ fontSize: 15, margin: "22px 0 8px" }}>Waiting to be accepted</h2>
          <Card pad={0}>
            <table className="data">
              <thead>
                <tr>
                  <th>Invited</th>
                  <th style={{ width: 120 }}>Descriptions</th>
                  <th style={{ width: 190 }}>Organisations</th>
                  <th style={{ width: 120 }}>Expires</th>
                  <th style={{ width: 190 }} />
                </tr>
              </thead>
              <tbody>
                {waiting.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong style={{ fontSize: 13.6 }}>{i.email}</strong>
                      <div className="faint" style={{ fontSize: 12.3 }}>
                        {i.organisationName ?? "organisation not named"}
                        {i.note ? ` — ${i.note}` : ""}
                      </div>
                    </td>
                    <td>
                      <span className="pill pill-plain">
                        {i.projectQuota === null ? "no limit" : i.projectQuota}
                      </span>
                    </td>
                    {/* Set to more than one only for somebody working across
                        unrelated companies: an organisation each is what keeps
                        those companies from seeing one another. */}
                    <td>
                      <form action={setInviteOrgQuota}
                            style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input type="hidden" name="id" value={i.id} />
                        <input className="input" name="orgQuota" type="number" min="1" max="50"
                               defaultValue={i.orgQuota} style={{ width: 66, padding: "4px 7px", fontSize: 13 }} />
                        <button className="btn btn-sm" type="submit">Set</button>
                        {i.orgsCreated > 0 && (
                          <span className="faint" style={{ fontSize: 12 }}>{i.orgsCreated} used</span>
                        )}
                      </form>
                    </td>
                    <td className="muted" style={{ fontSize: 12.8 }}>
                      {i.expiresAt.toISOString().slice(0, 10)}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, alignItems: "flex-start", flexWrap: "wrap" }}>
                        {/* Shown once at creation and never retrievable, since only
                            the hash is stored. This issues a fresh one. */}
                        <ReissueLink id={i.id} action={newPlatformInviteLink} />
                        <form action={revokeInvite}>
                          <input type="hidden" name="id" value={i.id} />
                          <button className="btn btn-sm" type="submit">Revoke</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <h2 style={{ fontSize: 15, margin: "22px 0 4px" }}>Organisations</h2>
      <p className="muted" style={{ fontSize: 13.3, margin: "0 0 10px" }}>
        Change a limit here when somebody rolls into a new period and needs another description.
        Leave it empty for no limit.
      </p>
      <Card pad={0}>
        <table className="data">
          <thead>
            <tr>
              <th>Organisation</th>
              <th style={{ width: 110 }}>In use</th>
              <th style={{ width: 210 }}>Limit</th>
              <th style={{ width: 120 }}>Created</th>
            </tr>
          </thead>
          <tbody>
            {orgs.map((o) => {
              const n = used.get(o.id) ?? 0;
              const atLimit = o.projectQuota !== null && n >= o.projectQuota;
              return (
                <tr key={o.id}>
                  <td>
                    <Link href={`/o/${o.slug}`} style={{ fontSize: 13.6, fontWeight: 600 }}>{o.name}</Link>
                    <div className="faint" style={{ fontSize: 12.3 }}>{o.legalName ?? o.slug}</div>
                  </td>
                  <td>
                    <span className={`pill ${atLimit ? "pill-medium" : "pill-plain"}`}>
                      {n}{o.projectQuota !== null ? ` / ${o.projectQuota}` : ""}
                    </span>
                  </td>
                  <td>
                    <form action={setOrgQuota} style={{ display: "flex", gap: 6 }}>
                      <input type="hidden" name="orgId" value={o.id} />
                      <input className="input" name="projectQuota" type="number" min="0" max="100"
                             defaultValue={o.projectQuota ?? ""} placeholder="no limit"
                             style={{ width: 110, fontSize: 13 }} />
                      <button className="btn btn-sm" type="submit">Set</button>
                    </form>
                  </td>
                  <td className="muted" style={{ fontSize: 12.8 }}>
                    {o.createdAt.toISOString().slice(0, 10)}
                  </td>
                </tr>
              );
            })}
            {!orgs.length && (
              <tr><td className="muted">Nobody yet. Issue the first invitation above.</td></tr>
            )}
          </tbody>
        </table>
      </Card>

      <h2 style={{ fontSize: 15, margin: "22px 0 4px" }}>Activity, last {activityDays} days</h2>
      <p className="muted" style={{ fontSize: 13.3, margin: "0 0 10px" }}>
        How much happened and when, so you can answer whether an organisation has got going
        without reading what they wrote. Deliberately no names, addresses or content: who was
        invited is their business, and their own log inside the description shows it to them.
      </p>
      {groups.length === 0 ? (
        <Card><span className="muted" style={{ fontSize: 13.4 }}>
          Nothing recorded in the last {activityDays} days.
        </span></Card>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {groups.map((g) => (
            <Card key={g.orgId} pad={0}>
              <div style={{
                padding: "10px 14px", borderBottom: "1px solid var(--border)",
                display: "flex", alignItems: "baseline", gap: 10,
              }}>
                <strong style={{ fontSize: 13.6 }}>{g.name}</strong>
                <span className="faint" style={{ fontSize: 12.3 }}>last activity {when(g.last)}</span>
              </div>
              <table className="data">
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.action}>
                      <td style={{ fontSize: 13.3 }}>{actionLabel(r.action)}</td>
                      <td style={{ width: 70 }}>
                        <span className="pill pill-plain">{r.n}</span>
                      </td>
                      <td style={{ width: 150 }} className="muted">
                        {new Date(r.last).toISOString().slice(0, 16).replace("T", " ")}
                      </td>
                      <td style={{ width: 110 }} className="faint" title="Most recent">
                        {when(r.last)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ))}
        </div>
      )}

      {settled.length > 0 && (
        <>
          <h2 style={{ fontSize: 15, margin: "22px 0 4px" }}>Earlier invitations</h2>
          <p className="muted" style={{ fontSize: 13.3, margin: "0 0 10px" }}>
            An accepted invitation that has not expired can still be raised: give it another
            organisation and the person may open one, without being invited a second time.
          </p>
          <Card pad={0}>
            <table className="data">
              <tbody>
                {settled.slice(0, 40).map((i) => {
                  // Revoked means no, and an expired token cannot be redeemed —
                  // raising either would be a control that does nothing.
                  const live = !i.revokedAt && i.expiresAt > new Date();
                  return (
                    <tr key={i.id}>
                      <td>{i.email}</td>
                      <td style={{ width: 130 }}>
                        <span className="pill pill-plain">
                          {i.acceptedAt ? "accepted" : i.revokedAt ? "revoked" : "expired"}
                        </span>
                      </td>
                      <td style={{ width: 210 }}>
                        {live ? (
                          <form action={setInviteOrgQuota}
                                style={{ display: "flex", gap: 6, alignItems: "center" }}>
                            <input type="hidden" name="id" value={i.id} />
                            <input className="input" name="orgQuota" type="number" min="1" max="50"
                                   defaultValue={i.orgQuota}
                                   style={{ width: 66, padding: "4px 7px", fontSize: 13 }} />
                            <button className="btn btn-sm" type="submit">Set</button>
                            <span className="faint" style={{ fontSize: 12 }}>
                              {i.orgsCreated} of {i.orgQuota} used
                            </span>
                          </form>
                        ) : (
                          <span className="faint" style={{ fontSize: 12 }}>
                            {i.orgsCreated} of {i.orgQuota} used — invite again to give more
                          </span>
                        )}
                      </td>
                      <td style={{ width: 120 }} className="muted">
                        {(i.acceptedAt ?? i.revokedAt ?? i.expiresAt).toISOString().slice(0, 10)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <p className="muted" style={{ fontSize: 12.8, marginTop: 20, maxWidth: 700 }}>
        Operators are listed in <code>OPERATOR_EMAILS</code> on the server. Nobody can grant it to
        themselves from in here, because there is no code that writes it.
      </p>
    </Shell>
  );
}
