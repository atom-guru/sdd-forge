import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { invitations, memberships, sections, users } from "@/db/schema";
import { atLeast, requireProject, ROLE_HELP, ROLE_LABEL, type Role } from "@/lib/tenant";
import { Card, PageHeader } from "@/components/ui";
import { changeMember, invite, newInviteLink, removeMember, revokeInvite } from "./actions";
import { ReissueLink } from "@/components/ReissueLink";
import { InviteForm } from "./invite-form";

export default async function Team({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);

  const [people, secs, pending] = await Promise.all([
    db.select({
      id: memberships.id, role: memberships.role, sectionKeys: memberships.sectionKeys,
      userId: users.id, email: users.email, name: users.name, lastLoginAt: users.lastLoginAt,
    })
      .from(memberships).innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.orgId, ctx.org.id))
      .orderBy(asc(users.email)),
    db.select({ key: sections.key, title: sections.title, focus: sections.focus })
      .from(sections)
      .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id)))
      .orderBy(asc(sections.position)),
    db.select().from(invitations)
      .where(and(
        eq(invitations.orgId, ctx.org.id), isNull(invitations.acceptedAt), isNull(invitations.revokedAt),
      ))
      .orderBy(desc(invitations.createdAt)),
  ]);

  const canInvite = atLeast(ctx.role, "editor");
  const canManage = atLeast(ctx.role, "admin");
  const sectionTitle = new Map(secs.map((s) => [s.key, s.title]));

  return (
    <>
      <PageHeader
        title="People"
        lead="Invite the people who actually know the answers. A contributor sees only the sections you name, which is how you get an engineer to answer three questions without handing them the whole document."
      />

      {canInvite && (
        <InviteForm
          action={invite.bind(null, org, slug)}
          sections={secs.filter((s) => s.focus !== "excluded").map((s) => ({ key: s.key, title: s.title }))}
          maxRole={ctx.role}
        />
      )}

      {pending.length > 0 && (
        <Card style={{ marginTop: 16 }} pad={0}>
          <div style={{ padding: "11px 16px", borderBottom: "1px solid var(--border)", fontSize: 13.5 }}>
            <strong>Waiting to be accepted</strong>
          </div>
          <table className="data">
            <tbody>
              {pending.map((i) => (
                <tr key={i.id}>
                  <td>{i.email}</td>
                  <td><span className="pill pill-plain">{ROLE_LABEL[i.role as Role] ?? i.role}</span></td>
                  <td className="muted" style={{ fontSize: 12.8 }}>
                    {i.sectionKeys?.length
                      ? i.sectionKeys.map((k) => sectionTitle.get(k) ?? k).join(", ")
                      : "all sections"}
                  </td>
                  <td className="faint" style={{ fontSize: 12.5 }}>
                    expires {i.expiresAt.toISOString().slice(0, 10)}
                  </td>
                  <td style={{ width: 190 }}>
                    {canInvite && (
                      <div style={{ display: "flex", gap: 6, alignItems: "flex-start", flexWrap: "wrap" }}>
                        {/* The link nobody can look up, because only its hash was
                            kept. Issuing a new one is how somebody gets in when
                            the email went astray. */}
                        <ReissueLink id={i.id} action={newInviteLink.bind(null, org, slug)} />
                        <form action={revokeInvite.bind(null, org, slug)}>
                          <input type="hidden" name="id" value={i.id} />
                          <button className="btn btn-sm" type="submit">Revoke</button>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card style={{ marginTop: 16 }} pad={0}>
        <div style={{ padding: "11px 16px", borderBottom: "1px solid var(--border)", fontSize: 13.5 }}>
          <strong>In this organisation</strong>
        </div>
        <table className="data">
          <thead>
            <tr>
              <th>Person</th>
              <th style={{ width: canManage ? 380 : 190 }}>Role and scope</th>
              <th style={{ width: 120 }}>Last seen</th>
              {canManage && <th style={{ width: 80 }} />}
            </tr>
          </thead>
          <tbody>
            {people.map((m) => (
              <tr key={m.id}>
                <td>
                  <strong style={{ fontSize: 13.6 }}>{m.name ?? m.email}</strong>
                  {m.name && <div className="faint" style={{ fontSize: 12.3 }}>{m.email}</div>}
                </td>
                <td>
                  {canManage ? (
                    <form action={changeMember.bind(null, org, slug)}
                          style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "flex-start" }}>
                      <input type="hidden" name="id" value={m.id} />
                      <select className="select" name="role" defaultValue={m.role} style={{ width: 150, fontSize: 12.5 }}>
                        {(["owner", "admin", "editor", "reviewer", "contributor", "auditor"] as Role[]).map((r) => (
                          <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                        ))}
                      </select>
                      {m.role === "contributor" && (
                        <select className="select" name="sectionKeys" multiple
                                defaultValue={m.sectionKeys ?? []}
                                style={{ width: 180, height: 84, fontSize: 12 }}>
                          {secs.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
                        </select>
                      )}
                      <button className="btn btn-sm" type="submit">Set</button>
                    </form>
                  ) : (
                    <>
                      <span className="pill pill-plain">{ROLE_LABEL[m.role as Role] ?? m.role}</span>
                      <div className="faint" style={{ fontSize: 12.3, marginTop: 3 }}>
                        {m.sectionKeys?.length
                          ? m.sectionKeys.map((k) => sectionTitle.get(k) ?? k).join(", ")
                          : ROLE_HELP[m.role as Role]}
                      </div>
                    </>
                  )}
                </td>
                <td className="muted" style={{ fontSize: 12.8 }}>
                  {m.lastLoginAt ? m.lastLoginAt.toISOString().slice(0, 10) : "never"}
                </td>
                {canManage && (
                  <td>
                    {m.role !== "owner" && (
                      <form action={removeMember.bind(null, org, slug)}>
                        <input type="hidden" name="id" value={m.id} />
                        <button className="btn btn-sm btn-danger" type="submit">Remove</button>
                      </form>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="muted" style={{ fontSize: 13, marginTop: 18, maxWidth: 720, display: "grid", gap: 5 }}>
        {(["owner", "admin", "editor", "reviewer", "contributor", "auditor"] as Role[]).map((r) => (
          <div key={r}><strong>{ROLE_LABEL[r]}</strong> — {ROLE_HELP[r]}</div>
        ))}
      </div>
    </>
  );
}
