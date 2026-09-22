import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, memberships, sections, users } from "@/db/schema";
import { requireProject, atLeast, canEditSection } from "@/lib/tenant";
import { FOCUS_LABEL, FOCUS_NOTE, FOCUS_WORDS, SECTIONS } from "@/lib/profiles";
import { plain, words } from "@/lib/checks/text";
import { Card, Notice, PageHeader, SectionStatus } from "@/components/ui";
import { setFocus } from "./actions";

export default async function Outline({
  params, searchParams,
}: {
  params: Promise<{ org: string; project: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { org, project: slug } = await params;
  const { new: isNew } = await searchParams;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const rows = await db.select().from(sections)
    .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id)))
    .orderBy(sections.position);

  const people = await db.select({ id: users.id, email: users.email, name: users.name })
    .from(memberships).innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.orgId, ctx.org.id));
  const byId = new Map(people.map((p) => [p.id, p]));

  const openComments = await db.select({ sectionId: comments.sectionId })
    .from(comments)
    .where(and(eq(comments.orgId, ctx.org.id), eq(comments.projectId, ctx.project.id), eq(comments.status, "open")));
  const commentCount = new Map<string, number>();
  for (const c of openComments) {
    if (c.sectionId) commentCount.set(c.sectionId, (commentCount.get(c.sectionId) ?? 0) + 1);
  }

  const groups = [...new Set(SECTIONS.map((s) => s.group))]
    .map((g) => ({ group: g, items: rows.filter((r) => SECTIONS.find((s) => s.key === r.key)?.group === g) }))
    .filter((g) => g.items.length);

  const canTune = atLeast(ctx.role, "editor");
  const action = setFocus.bind(null, org, slug);

  return (
    <>
      <PageHeader
        title="The document"
        lead="Set how deep each section goes, then write. Emphasis changes the target length, the questions you are asked, and how hard the checks push on that section."
      />

      {isNew && (
        <Notice tone="good">
          Outline built from your company type. The emphasis below is a starting point — change anything that does
          not match how your business actually works, then start with the sections marked deep.
        </Notice>
      )}

      {ctx.role === "contributor" && (
        <Notice>
          You were invited to specific sections. Those are the ones you can edit; the rest are here for context.
        </Notice>
      )}

      <div style={{ display: "grid", gap: 18 }}>
        {groups.map(({ group, items }) => (
          <div key={group}>
            <h2 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: ".05em",
                         color: "var(--text-faint)", margin: "0 0 8px" }}>{group}</h2>
            <Card pad={0}>
              {items.map((s, i) => {
                const template = SECTIONS.find((t) => t.key === s.key);
                const n = words(plain(s.contentMd));
                const target = s.wordTarget ?? FOCUS_WORDS[s.focus as keyof typeof FOCUS_WORDS] ?? 0;
                const owner = s.ownerId ? byId.get(s.ownerId) : null;
                const mine = canEditSection(ctx, s.key);
                const excluded = s.focus === "excluded";
                return (
                  <div key={s.id} style={{
                    display: "flex", gap: 14, padding: "13px 16px", alignItems: "center", flexWrap: "wrap",
                    borderTop: i ? "1px solid var(--border)" : "none",
                    opacity: excluded ? 0.55 : 1,
                  }}>
                    <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                        <Link href={`${base}/s/${s.key}`} style={{ fontSize: 14.5, fontWeight: 600 }}>
                          {s.title}
                        </Link>
                        {(s.dcRefs ?? []).map((d) => (
                          <span key={d} className="pill pill-plain" style={{ fontSize: 11 }}>{d}</span>
                        ))}
                        {template?.generatedFrom && (
                          <span className="pill pill-info" style={{ fontSize: 11 }}>generated</span>
                        )}
                        {!mine && !excluded && (
                          <span className="faint" style={{ fontSize: 11.5 }}>read-only for you</span>
                        )}
                      </div>
                      <div className="muted" style={{ fontSize: 12.8, marginTop: 3 }}>
                        {excluded
                          ? "Not included in the document."
                          : <>{n} words{target ? ` of about ${target}` : ""}
                              {owner ? ` · ${owner.name ?? owner.email}` : " · nobody assigned"}
                              {commentCount.get(s.id) ? ` · ${commentCount.get(s.id)} open comment${commentCount.get(s.id) === 1 ? "" : "s"}` : ""}
                            </>}
                      </div>
                    </div>

                    <SectionStatus status={s.status} />

                    {canTune ? (
                      <form action={action} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input type="hidden" name="key" value={s.key} />
                        <select className="select" name="focus" defaultValue={s.focus}
                                style={{ width: 132, fontSize: 13 }}
                                title={FOCUS_NOTE[s.focus as keyof typeof FOCUS_NOTE]}>
                          {(["deep", "standard", "light", "excluded"] as const).map((f) => (
                            <option key={f} value={f}>{FOCUS_LABEL[f]}</option>
                          ))}
                        </select>
                        <button className="btn btn-sm" type="submit">Set</button>
                      </form>
                    ) : (
                      <span className="pill pill-plain">{FOCUS_LABEL[s.focus as keyof typeof FOCUS_LABEL]}</span>
                    )}
                  </div>
                );
              })}
            </Card>
          </div>
        ))}
      </div>

      <div className="muted" style={{ fontSize: 13, marginTop: 20, maxWidth: 680 }}>
        <strong>On emphasis.</strong> Deep sections are where a reader will look hardest, and where the checks
        expect named systems, real frequencies and specifics. Light sections stay short and factual. Setting a
        section to <em>Not included</em> removes it from the document altogether — use it where the topic genuinely
        does not apply, and expect to justify it.
      </div>
    </>
  );
}
