import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, memberships, sections, users } from "@/db/schema";
import { requireProject, atLeast, canEditSection } from "@/lib/tenant";
import { FOCUS_WORDS, SECTIONS } from "@/lib/profiles";
import { plain, words } from "@/lib/checks/text";
import { Notice, PageHeader } from "@/components/ui";
import { OutlineList, type Row } from "./list";
import { setFocus, setFocusForMany } from "./actions";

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
    .map((g) => ({
      group: g,
      items: rows
        .filter((r) => SECTIONS.find((s) => s.key === r.key)?.group === g)
        .map<Row>((r) => {
          const owner = r.ownerId ? byId.get(r.ownerId) : null;
          return {
            id: r.id,
            key: r.key,
            title: r.title,
            dcRefs: r.dcRefs ?? [],
            generated: !!SECTIONS.find((t) => t.key === r.key)?.generatedFrom,
            focus: r.focus,
            status: r.status,
            words: words(plain(r.contentMd)),
            target: r.wordTarget ?? FOCUS_WORDS[r.focus as keyof typeof FOCUS_WORDS] ?? 0,
            owner: owner ? (owner.name ?? owner.email) : null,
            openComments: commentCount.get(r.id) ?? 0,
            editable: canEditSection(ctx, r.key),
          };
        }),
    }))
    .filter((g) => g.items.length);

  const canTune = atLeast(ctx.role, "editor");

  return (
    <>
      <PageHeader
        title="The document"
        lead="Set how deep each section goes, then write. Depth changes the target length, the questions you are asked, and how hard the checks push on that section."
      />

      {isNew && (
        <Notice tone="good">
          Outline built from your company type. The depth below is a starting point — change anything that does
          not match how your business actually works, then start with the sections marked deep.
        </Notice>
      )}

      {ctx.role === "contributor" && (
        <Notice>
          You were invited to specific sections. Those are the ones you can edit; the rest are here for context.
        </Notice>
      )}

      <OutlineList
        base={base}
        groups={groups}
        canTune={canTune}
        setOne={setFocus.bind(null, org, slug)}
        setMany={setFocusForMany.bind(null, org, slug)}
      />

      <div className="muted" style={{ fontSize: 13, marginTop: 20, maxWidth: 680 }}>
        <strong>On depth.</strong> Deep sections are where a reader will look hardest, and where the checks
        expect named systems, real frequencies and specifics. Light sections stay short and factual. Setting a
        section to <em>Not included</em> removes it from the document altogether — use it where the topic genuinely
        does not apply, and expect to justify it.
        {canTune && " Tick several sections to change them together."}
      </div>
    </>
  );
}
