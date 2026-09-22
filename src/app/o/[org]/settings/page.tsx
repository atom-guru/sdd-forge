import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";
import { atLeast, requireOrg } from "@/lib/tenant";
import { aiConfigured } from "@/lib/ai";
import { Card, PageHeader } from "@/components/ui";
import { saveOrg, saveProfile, signOutEverywhere } from "./actions";
import { SettingsForms } from "./forms";

export default async function Settings({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await requireOrg(slug);

  const trail = await db.select({
    action: auditLog.action, target: auditLog.target, createdAt: auditLog.createdAt, who: users.email,
  })
    .from(auditLog).leftJoin(users, eq(users.id, auditLog.actorId))
    .where(eq(auditLog.orgId, ctx.org.id))
    .orderBy(desc(auditLog.createdAt))
    .limit(40);

  return (
    <>
      <PageHeader title="Settings" lead={ctx.org.name} />

      <SettingsForms
        saveOrg={saveOrg.bind(null, slug)}
        saveProfile={saveProfile.bind(null, slug)}
        signOutEverywhere={signOutEverywhere.bind(null, slug)}
        canManage={atLeast(ctx.role, "admin")}
        org={{
          name: ctx.org.name, legalName: ctx.org.legalName ?? "",
          aiEnabled: ctx.org.aiEnabled, hasKey: !!ctx.org.aiKey,
          serverKey: aiConfigured(null),
        }}
        me={{ name: ctx.user.name ?? "", title: ctx.user.title ?? "", email: ctx.user.email }}
      />

      <Card style={{ marginTop: 16 }} pad={0}>
        <div style={{ padding: "11px 16px", borderBottom: "1px solid var(--border)", fontSize: 13.5 }}>
          <strong>Activity</strong>
          <span className="muted"> — everything that changed anything, most recent first.</span>
        </div>
        <table className="data">
          <tbody>
            {trail.map((a, i) => (
              <tr key={i}>
                <td style={{ width: 150 }} className="muted">
                  {a.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                </td>
                <td style={{ width: 220 }}>{a.who ?? "system"}</td>
                <td>{a.action.replace(/_/g, " ")}{a.target ? ` — ${a.target}` : ""}</td>
              </tr>
            ))}
            {!trail.length && <tr><td className="muted">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
