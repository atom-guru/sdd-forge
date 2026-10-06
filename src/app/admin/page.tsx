import Link from "next/link";
import { Brand, Card, PageHeader, Shell } from "@/components/ui";
import { defaultProjectQuota } from "@/lib/operator";
import { signupMode } from "@/lib/features";
import { issueInvite, loadAdminData, revokeInvite, setInviteOrgQuota, setOrgQuota } from "./actions";
import { IssueInvite } from "./issue";

export default async function Admin() {
  const { invites, orgs, used } = await loadAdminData();

  const waiting = invites.filter((i) => !i.acceptedAt && !i.revokedAt && i.expiresAt > new Date());
  const settled = invites.filter((i) => !waiting.includes(i));
  const fallback = defaultProjectQuota();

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
                  <th style={{ width: 90 }} />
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
                      <form action={revokeInvite}>
                        <input type="hidden" name="id" value={i.id} />
                        <button className="btn btn-sm" type="submit">Revoke</button>
                      </form>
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
