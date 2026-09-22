/**
 * The description against what the company has already published.
 *
 * This is the comparison nobody runs, and it catches the most embarrassing
 * problems — a trust page promising 99.99% when the description says 99.9%, a
 * subprocessor list naming vendors the register has never heard of, a status
 * page showing an outage in the period that the incident log does not have.
 *
 * Customers and prospects read the public pages. So does the service auditor.
 */
import { plain } from "../text";
import type { CheckContext, FindingDraft, Rule } from "../types";
import { comparePieces, descriptionPieces, type Piece } from "./documents";
import { sentences } from "@/lib/parse/doc";

const fp = (...parts: (string | number | undefined | null)[]) => parts.filter(Boolean).join("|");

const KIND_NOUN: Record<string, string> = {
  uptime: "an availability commitment",
  notification: "an incident notification window",
  retention: "a data retention period",
  rto: "a recovery time objective",
  rpo: "a recovery point objective",
  encryption: "an encryption standard",
};

/** Does the description state this published value anywhere? */
function statesValue(text: string, kind: string, value: string): boolean {
  const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (kind === "uptime") {
    const n = value.replace("%", "");
    return new RegExp(`\\b${escaped(n)}0*\\s*%`).test(text);
  }
  if (kind === "encryption") {
    return new RegExp(escaped(value).replace(/[\s-]/g, "[\\s-]*"), "i").test(text);
  }
  const m = /^(\d+)\s+(\w+)$/.exec(value);
  if (m) return new RegExp(`\\b${m[1]}\\s*${escaped(m[2])}s?\\b`, "i").test(text);
  return text.toLowerCase().includes(value.toLowerCase());
}

/** Does the description say anything of this kind at all? */
function mentionsKind(text: string, kind: string): boolean {
  const probes: Record<string, RegExp> = {
    uptime: /\b\d{2}(?:\.\d{1,3})?\s*%|\buptime\b|\bavailability commitment\b/i,
    notification: /\bnotif\w+|\binform\w+ (?:customers|user entities)/i,
    retention: /\bretain\w*|\bretention\b|\bdelet\w+/i,
    rto: /\brecovery time objective\b|\bRTO\b/i,
    rpo: /\brecovery point objective\b|\bRPO\b/i,
    encryption: /\bencrypt\w*|\bTLS\b|\bAES\b/i,
  };
  return probes[kind] ? probes[kind].test(text) : false;
}

const liveSources = (ctx: CheckContext) =>
  ctx.publicSources.filter((s) => s.includeInChecks && s.status === "ok");

const liveClaims = (ctx: CheckContext) => {
  const ids = new Set(liveSources(ctx).map((s) => s.id));
  return ctx.publicClaims.filter(
    (c) => c.status !== "dismissed" && (!c.sourceId || ids.has(c.sourceId)),
  );
};

const sourceUrl = (ctx: CheckContext, sourceId: string | null) =>
  ctx.publicSources.find((s) => s.id === sourceId)?.url ?? "a public page";

export const publicRules: Rule[] = [
  {
    id: "public.commitment_mismatch",
    label: "A published commitment the description contradicts",
    kind: "contradiction",
    needs: ["public"],
    run: (ctx) => {
      const text = plain(descriptionText(ctx));
      const out: FindingDraft[] = [];
      const seen = new Set<string>();

      for (const claim of liveClaims(ctx)) {
        if (!KIND_NOUN[claim.kind]) continue;
        if (statesValue(text, claim.kind, claim.value)) continue;
        const key = fp(claim.kind, claim.value);
        if (seen.has(key)) continue;
        seen.add(key);

        const contradicts = mentionsKind(text, claim.kind);
        out.push({
          ruleId: "public.commitment_mismatch",
          kind: "contradiction",
          severity: contradicts ? "high" : "medium",
          title: contradicts
            ? `Your website publishes ${claim.value} and the description says something else`
            : `Your website publishes ${claim.value}, and the description never mentions it`,
          detail: contradicts
            ? `The description states ${KIND_NOUN[claim.kind]}, but not this one. Customers hold you to what ` +
              `you published, and your auditor tests against what the description says. They have to agree.`
            : `${claim.value} is ${KIND_NOUN[claim.kind]} you have made publicly. DC 200 asks for the principal ` +
              `service commitments — a commitment on your own website that the description omits is exactly the ` +
              `kind of gap a reader notices.`,
          left: { label: "Published", where: "public", quote: claim.quote ?? claim.value },
          right: {
            label: "Principal service commitments",
            where: "s/commitments",
            quote: contradicts ? undefined : "Nothing of this kind appears in the description.",
          },
          fingerprint: fp("public.commitment_mismatch", claim.kind, claim.value),
        });
      }
      return out;
    },
  },
  {
    id: "public.subprocessor_not_registered",
    label: "A subprocessor you publish but have not recorded",
    kind: "registers",
    needs: ["public"],
    run: (ctx) => {
      const registered = ctx.vendors.map((v) => v.name.toLowerCase());
      const known = (name: string) => {
        const n = name.toLowerCase();
        return registered.some((r) => r === n || r.includes(n) || n.includes(r));
      };
      return liveClaims(ctx)
        .filter((c) => c.kind === "subprocessor" && !known(c.value))
        .map((c) => ({
          ruleId: "public.subprocessor_not_registered",
          kind: "registers" as const, severity: "high" as const,
          title: `${c.value} is on your public subprocessor list but not in the register`,
          detail:
            "You have told customers this provider handles their data. Decide whether it is a subservice " +
            "organisation for this report — and if it is carved out, the controls you assume it operates have " +
            "to be stated.",
          left: { label: sourceUrl(ctx, c.sourceId), where: "public", quote: c.quote ?? undefined },
          right: { label: "Subservice register", where: "vendors" },
          fingerprint: fp("public.subprocessor_not_registered", c.value),
        }));
    },
  },
  {
    id: "public.vendor_not_published",
    label: "A carved-out provider your customers cannot see",
    kind: "registers",
    needs: ["public"],
    run: (ctx) => {
      const hasList = liveSources(ctx).some((s) => s.kind === "subprocessors" || s.kind === "dpa");
      if (!hasList) return [];
      const published = liveClaims(ctx).filter((c) => c.kind === "subprocessor")
        .map((c) => c.value.toLowerCase());
      if (!published.length) return [];
      return ctx.vendors
        .filter((v) => v.method === "carve_out")
        .filter((v) => {
          const n = v.name.toLowerCase();
          return !published.some((p) => p === n || p.includes(n) || n.includes(p));
        })
        .map((v) => ({
          ruleId: "public.vendor_not_published",
          kind: "registers" as const, severity: "low" as const,
          title: `${v.name} is a carved-out provider but is not on your public subprocessor list`,
          detail:
            "Your report will name it and your customers' own auditors will ask about it. If it handles " +
            "customer data, the public list is usually where it has to appear too — and under most data " +
            "processing agreements, adding one is a notifiable change.",
          left: { label: "Subservice register", where: "vendors" },
          right: { label: "Public subprocessor list", where: "public" },
          fingerprint: fp("public.vendor_not_published", v.id),
        }));
    },
  },
  {
    id: "public.incident_not_logged",
    label: "A publicly disclosed incident missing from the log",
    kind: "period",
    needs: ["public"],
    run: (ctx) => {
      const { periodStart, periodEnd, reportType } = ctx.project;
      if (reportType !== "type2" || !periodStart || !periodEnd) return [];

      const within = (a: string, b: string, days: number) =>
        Math.abs(new Date(a).getTime() - new Date(b).getTime()) <= days * 864e5;

      return liveClaims(ctx)
        .filter((c) => c.kind === "incident" && c.occurredOn)
        .filter((c) => c.occurredOn! >= periodStart && c.occurredOn! <= periodEnd)
        .filter((c) => !ctx.incidents.some((i) => within(i.occurredOn, c.occurredOn!, 3)))
        .map((c) => ({
          ruleId: "public.incident_not_logged",
          kind: "period" as const, severity: "high" as const,
          title: `Your status page shows an incident on ${c.occurredOn} that the log does not have`,
          detail:
            "It happened inside the report period and you told your customers about it publicly. Either it " +
            "belongs in the incident log and the description, or you need a reason it does not — and your " +
            "auditor can read the same status page you can.",
          left: { label: sourceUrl(ctx, c.sourceId), where: "public", quote: c.quote ?? c.value },
          right: { label: "Incident log", where: "log" },
          fingerprint: fp("public.incident_not_logged", c.occurredOn, c.value.slice(0, 40)),
        }));
    },
  },
  {
    id: "public.certification_claimed",
    label: "Other certifications you claim publicly",
    kind: "scope",
    needs: ["public"],
    run: (ctx) => {
      const others = [...new Set(
        liveClaims(ctx)
          .filter((c) => c.kind === "certification" && !/^SOC 2/i.test(c.value))
          .map((c) => c.value),
      )];
      if (!others.length) return [];
      return [{
        ruleId: "public.certification_claimed",
        kind: "scope" as const, severity: "info" as const,
        title: `Your website also claims ${others.join(", ")}`,
        detail:
          "Nothing is wrong with that. It is worth checking two things: that the description does not imply " +
          "this report covers those frameworks, and that the scope you describe here matches the scope you " +
          "certified under them. A boundary that differs between two published documents is a fair question " +
          "for a customer to ask.",
        left: { label: "Published", where: "public" },
        right: { label: "Scope", where: "scope" },
        fingerprint: fp("public.certification_claimed", others.join(",")),
      }];
    },
  },
  {
    id: "public.contradiction",
    label: "The description disagrees with a public page",
    kind: "contradiction",
    needs: ["public"],
    run: (ctx) => {
      const out: FindingDraft[] = [];
      for (const source of liveSources(ctx)) {
        if (!source.text) continue;
        // Marketing pages generate noise rather than findings: they share
        // vocabulary with the description and assert nothing testable.
        if (source.kind === "other" || source.kind === "about") continue;
        const right: Piece[] = sentences(source.text).slice(0, 500)
          .map((t) => ({ text: t, label: source.title ?? source.url, where: "public" }));
        if (!right.length) continue;
        out.push(...comparePieces(
          descriptionPieces(ctx), right, "public.contradiction",
          source.title ?? "your website",
        ));
      }
      return out.slice(0, 40);
    },
  },
];

function descriptionText(ctx: CheckContext) {
  return ctx.sections
    .filter((s) => s.focus !== "excluded")
    .sort((a, b) => a.position - b.position)
    .map((s) => s.contentMd)
    .join("\n\n");
}
