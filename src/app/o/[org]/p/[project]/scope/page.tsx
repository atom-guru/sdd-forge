import { requireProject } from "@/lib/tenant";
import { TSC_CATEGORIES } from "@/lib/criteria";
import { PROFILE_BY_ID, type ProfileId } from "@/lib/profiles";
import { saveScope } from "./actions";
import { ScopeForm } from "./form";

export default async function Scope({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const p = ctx.project;
  const profile = PROFILE_BY_ID.get(p.profile as ProfileId);

  return (
    <ScopeForm
      action={saveScope.bind(null, org, slug)}
      categories={TSC_CATEGORIES.map((c) => ({ id: c.id, label: c.label, note: c.note, always: !!c.always }))}
      profileLabel={profile?.label ?? p.profile}
      project={{
        name: p.name, legalEntityName: p.legalEntityName ?? "", reportType: p.reportType,
        periodStart: p.periodStart ?? "", periodEnd: p.periodEnd ?? "", asOfDate: p.asOfDate ?? "",
        tscCategories: p.tscCategories, subserviceMethod: p.subserviceMethod,
        auditFirmName: p.auditFirmName ?? "", serviceAuditorContact: p.serviceAuditorContact ?? "",
      }}
    />
  );
}
