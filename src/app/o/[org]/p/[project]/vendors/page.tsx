import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { vendors } from "@/db/schema";
import { atLeast, requireProject } from "@/lib/tenant";
import { Card, Empty, Notice, PageHeader } from "@/components/ui";
import { deleteVendor, saveVendor } from "./actions";

const METHOD_LABEL: Record<string, string> = {
  carve_out: "Carve-out", inclusive: "Inclusive", vendor_only: "Vendor, not subservice",
};

export default async function Vendors({
  params,
}: { params: Promise<{ org: string; project: string }> }) {
  const { org, project: slug } = await params;
  const ctx = await requireProject(org, slug);
  const base = `/o/${org}/p/${slug}`;

  const rows = await db.select().from(vendors)
    .where(and(eq(vendors.orgId, ctx.org.id), eq(vendors.projectId, ctx.project.id)))
    .orderBy(asc(vendors.name));

  const canEdit = atLeast(ctx.role, "editor");
  const save = saveVendor.bind(null, org, slug);
  const remove = deleteVendor.bind(null, org, slug);
  const missingCsoc = rows.filter((v) => v.method === "carve_out" && !(v.csocs ?? []).length);

  return (
    <>
      <PageHeader
        title="Subservice organisations"
        lead="Who you depend on to keep your commitments, how each is presented, and — for anything carved out — the controls you are assuming they run."
      />

      {missingCsoc.length > 0 && (
        <Notice tone="warn">
          {missingCsoc.length} carved-out provider{missingCsoc.length === 1 ? " has" : "s have"} no complementary
          controls recorded. Carving a provider out means relying on controls you do not operate, and DC 200
          expects those to be stated.
        </Notice>
      )}

      {rows.length === 0 ? (
        <Empty title="No providers recorded">
          A vendor is a subservice organisation when you could not meet your commitments without it. Your cloud
          provider almost always is; your ticketing system usually is not.
        </Empty>
      ) : (
        <div style={{ display: "grid", gap: 10, marginBottom: 20 }}>
          {rows.map((v) => (
            <Card key={v.id}>
              <details>
                <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", gap: 10,
                                  alignItems: "center", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 14.5 }}>{v.name}</strong>
                  <span className={`pill ${v.method === "carve_out" ? "pill-info" : v.method === "inclusive" ? "pill-good" : "pill-plain"}`}>
                    {METHOD_LABEL[v.method] ?? v.method}
                  </span>
                  {v.method === "carve_out" && (
                    (v.csocs ?? []).length
                      ? <span className="pill pill-plain">{(v.csocs ?? []).length} complementary controls</span>
                      : <span className="pill pill-high">no complementary controls</span>
                  )}
                  <span className="muted" style={{ fontSize: 13, flex: 1, minWidth: 0 }}>
                    {v.servicesProvided ?? "services not stated"}
                  </span>
                  <span className="faint" style={{ fontSize: 12.5 }}>edit ▾</span>
                </summary>
                <div style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                  <VendorForm v={v} action={save} remove={remove} canEdit={canEdit} />
                </div>
              </details>
            </Card>
          ))}
        </div>
      )}

      {canEdit && (
        <Card>
          <h2 style={{ fontSize: 15, margin: "0 0 12px" }}>Add a provider</h2>
          <VendorForm v={null} action={save} remove={remove} canEdit />
        </Card>
      )}

      <p className="muted" style={{ fontSize: 13, marginTop: 18, maxWidth: 700 }}>
        Once this register is right, generate the two subservice sections from it on the{" "}
        <Link href={`${base}/s/subservice`}>Subservice</Link> and{" "}
        <Link href={`${base}/s/csoc`}>complementary controls</Link> screens, so the text and the register cannot
        drift apart.
      </p>
    </>
  );
}

function VendorForm({ v, action, remove, canEdit }: {
  v: typeof vendors.$inferSelect | null;
  action: (form: FormData) => Promise<void>;
  remove: (form: FormData) => Promise<void>;
  canEdit: boolean;
}) {
  const csocText = (v?.csocs ?? [])
    .map((c) => `${c.text}${c.criteria?.length ? ` :: ${c.criteria.join(", ")}` : ""}`)
    .join("\n");

  return (
    <>
      <form action={action}>
        {v && <input type="hidden" name="id" value={v.id} />}
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Name</span>
            <input className="input" name="name" defaultValue={v?.name ?? ""} required disabled={!canEdit} />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Services provided to you</span>
            <input className="input" name="servicesProvided" defaultValue={v?.servicesProvided ?? ""}
                   placeholder="Cloud hosting and managed databases" disabled={!canEdit} />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Method</span>
            <select className="select" name="method" defaultValue={v?.method ?? "carve_out"} disabled={!canEdit}>
              <option value="carve_out">Carve-out</option>
              <option value="inclusive">Inclusive</option>
              <option value="vendor_only">Vendor, not a subservice organisation</option>
            </select>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Criteria you rely on them for</span>
            <input className="input" name="criteriaRelied"
                   defaultValue={(v?.criteriaRelied ?? []).join(", ")}
                   placeholder="CC6.4, A1.2" disabled={!canEdit} />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Data they hold or can see</span>
            <input className="input" name="dataShared" defaultValue={v?.dataShared ?? ""}
                   placeholder="Customer data at rest" disabled={!canEdit} />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span className="lbl">Assurance report you obtain</span>
            <input className="input" name="reportObtained" defaultValue={v?.reportObtained ?? ""}
                   placeholder="SOC 2 Type 2, reviewed annually" disabled={!canEdit} />
          </label>
        </div>

        <label className="field" style={{ marginTop: 14 }}>
          <span className="lbl">Complementary controls you assume they operate</span>
          <textarea className="textarea" name="csocs" rows={4} defaultValue={csocText} disabled={!canEdit}
                    placeholder={"One per line. Add the criteria after a double colon:\nPhysical access to data centres is restricted to authorised personnel :: CC6.4"} />
          <span className="hint">
            Required for anything carved out. These appear verbatim in the description, so write them as
            statements about what the provider does.
          </span>
        </label>

        {canEdit && (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary btn-sm" type="submit">{v ? "Save" : "Add"}</button>
          </div>
        )}
      </form>
      {v && canEdit && (
        <form action={remove} style={{ marginTop: 8 }}>
          <input type="hidden" name="id" value={v.id} />
          <button className="btn btn-sm btn-danger" type="submit">Remove {v.name}</button>
        </form>
      )}
    </>
  );
}
