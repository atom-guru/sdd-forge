import { requireOrg } from "@/lib/tenant";
import { PROFILES } from "@/lib/profiles";
import { TSC_CATEGORIES } from "@/lib/criteria";
import { createProject } from "./actions";
import { NewProjectForm } from "./form";

export default async function NewProject({ params }: { params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const ctx = await requireOrg(slug);
  const action = createProject.bind(null, slug);

  return (
    <NewProjectForm
      action={action}
      orgName={ctx.org.name}
      legalName={ctx.org.legalName ?? ""}
      profiles={PROFILES.map((p) => ({
        id: p.id, label: p.label, blurb: p.blurb, examples: p.examples,
        suggested: p.suggestedCategories, watchOut: p.watchOut,
        vendors: p.likelyVendors.length, cuecs: p.likelyCuecs.length,
      }))}
      categories={TSC_CATEGORIES.map((c) => ({ id: c.id, label: c.label, note: c.note, always: !!c.always }))}
    />
  );
}
