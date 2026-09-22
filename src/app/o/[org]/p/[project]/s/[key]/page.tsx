import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, findings, sections, users } from "@/db/schema";
import { canEditSection, requireProject } from "@/lib/tenant";
import { GENERATED_KEYS } from "@/lib/assemble";
import { aiConfigured } from "@/lib/ai";
import { FOCUS_LABEL, FOCUS_NOTE } from "@/lib/profiles";
import { DC_BY_ID } from "@/lib/criteria";
import { Editor } from "./editor";
import { addComment, draftFromNotes, listVersions, regenerate, resolveComment, restoreVersion, saveSection } from "./actions";
import { setStatus } from "../../outline/actions";

export default async function SectionPage({
  params,
}: { params: Promise<{ org: string; project: string; key: string }> }) {
  const { org, project: slug, key } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const all = await db.select().from(sections)
    .where(and(eq(sections.orgId, ctx.org.id), eq(sections.projectId, ctx.project.id)))
    .orderBy(asc(sections.position));
  const section = all.find((s) => s.key === key);
  if (!section) notFound();

  const idx = all.findIndex((s) => s.key === key);
  const prev = all[idx - 1], next = all[idx + 1];

  const thread = await db.select({
    id: comments.id, body: comments.body, createdAt: comments.createdAt, status: comments.status,
    kind: comments.kind, authorEmail: users.email, authorName: users.name,
  })
    .from(comments).leftJoin(users, eq(users.id, comments.authorId))
    .where(and(eq(comments.orgId, ctx.org.id), eq(comments.sectionId, section.id)))
    .orderBy(asc(comments.createdAt));

  const versions = await listVersions(ctx.org.id, section.id);
  const authorIds = [...new Set(versions.map((v) => v.authorId))];
  const authors = authorIds.length
    ? await db.select({ id: users.id, email: users.email, name: users.name }).from(users)
    : [];
  const authorById = new Map(authors.map((a) => [a.id, a]));

  const related = await db.select().from(findings)
    .where(and(
      eq(findings.orgId, ctx.org.id), eq(findings.projectId, ctx.project.id), eq(findings.status, "open"),
    ));
  const mine = related.filter((f) => f.left?.where === `s/${key}` || f.right?.where === `s/${key}`);

  return (
    <Editor
      orgSlug={org} projectSlug={slug} sectionKey={key}
      title={section.title}
      guidance={section.guidance ?? ""}
      prompts={section.prompts ?? []}
      dcRefs={(section.dcRefs ?? []).map((d) => ({ id: d, title: DC_BY_ID.get(d)?.title ?? d }))}
      focusLabel={FOCUS_LABEL[section.focus as keyof typeof FOCUS_LABEL]}
      focusNote={FOCUS_NOTE[section.focus as keyof typeof FOCUS_NOTE]}
      wordTarget={section.wordTarget ?? 0}
      content={section.contentMd}
      status={section.status}
      canEdit={canEditSection(ctx, key)}
      canApprove={["owner", "admin", "editor", "reviewer"].includes(ctx.role)}
      generated={GENERATED_KEYS.includes(key)}
      aiAvailable={aiConfigured(ctx.org.aiEnabled ? ctx.org.aiKey : null)}
      save={saveSection.bind(null, org, slug, key)}
      draft={draftFromNotes.bind(null, org, slug, key)}
      regenerate={regenerate.bind(null, org, slug, key)}
      comment={addComment.bind(null, org, slug, key)}
      resolve={resolveComment.bind(null, org, slug, key)}
      restore={restoreVersion.bind(null, org, slug, key)}
      setStatus={setStatus.bind(null, org, slug)}
      comments={thread.map((t) => ({
        id: t.id, body: t.body, status: t.status, kind: t.kind,
        who: t.authorName ?? t.authorEmail ?? "Someone",
        when: t.createdAt.toISOString().slice(0, 16).replace("T", " "),
      }))}
      versions={versions.map((v) => ({
        id: v.id,
        when: v.createdAt.toISOString().slice(0, 16).replace("T", " "),
        who: authorById.get(v.authorId)?.name ?? authorById.get(v.authorId)?.email ?? "Someone",
        note: v.note,
        words: v.contentMd.trim().split(/\s+/).filter(Boolean).length,
      }))}
      findings={mine.map((f) => ({ id: f.id, severity: f.severity, title: f.title, detail: f.detail }))}
      nav={{
        prev: prev ? { href: `${base}/s/${prev.key}`, title: prev.title } : null,
        next: next ? { href: `${base}/s/${next.key}`, title: next.title } : null,
        outline: `${base}/outline`,
        checks: `${base}/checks`,
      }}
    />
  );
}
