/**
 * Criterion identifiers and our own short labels.
 *
 * IMPORTANT, and deliberate: the AICPA's trust services criteria and the DC 200
 * description criteria are copyrighted. This file carries the *identifiers*
 * (CC6.1, DC3, ...) and plain-English labels written for this project. It does
 * not reproduce the criteria text, and nothing here is a substitute for the
 * published standards. An org that holds a licensed copy can paste the official
 * wording into Settings, where it is stored against their tenant only.
 */

export type TscCategory = "security" | "availability" | "confidentiality" | "processing_integrity" | "privacy";

export const TSC_CATEGORIES: { id: TscCategory; code: string; label: string; note: string; always?: boolean }[] = [
  { id: "security", code: "CC", label: "Security", always: true,
    note: "The common criteria. Every SOC 2 report includes these — you cannot opt out." },
  { id: "availability", code: "A", label: "Availability",
    note: "Include if you make uptime or recovery commitments to customers." },
  { id: "confidentiality", code: "C", label: "Confidentiality",
    note: "Include if customers entrust you with information they have designated confidential." },
  { id: "processing_integrity", code: "PI", label: "Processing integrity",
    note: "Include if you process transactions on a customer's behalf and correctness is the product." },
  { id: "privacy", code: "P", label: "Privacy",
    note: "Include if you collect, use or disclose personal information about individuals. Heavier than it looks." },
];

type Crit = { id: string; category: TscCategory; label: string };

const cc = (id: string, label: string): Crit => ({ id, category: "security", label });
const a = (id: string, label: string): Crit => ({ id, category: "availability", label });
const c = (id: string, label: string): Crit => ({ id, category: "confidentiality", label });
const pi = (id: string, label: string): Crit => ({ id, category: "processing_integrity", label });
const p = (id: string, label: string): Crit => ({ id, category: "privacy", label });

/** Labels are ours, written to be recognisable — not the standard's wording. */
export const CRITERIA: Crit[] = [
  cc("CC1.1", "Commitment to integrity and ethical values"),
  cc("CC1.2", "Board independence and oversight of internal control"),
  cc("CC1.3", "Structures, reporting lines, authority and responsibility"),
  cc("CC1.4", "Attracting, developing and retaining competent people"),
  cc("CC1.5", "Holding people accountable for internal control duties"),
  cc("CC2.1", "Quality information to support internal control"),
  cc("CC2.2", "Internal communication of control responsibilities"),
  cc("CC2.3", "External communication with customers and other outside parties"),
  cc("CC3.1", "Objectives set clearly enough to identify risk against them"),
  cc("CC3.2", "Identification and analysis of risks to those objectives"),
  cc("CC3.3", "Consideration of fraud risk"),
  cc("CC3.4", "Identification and assessment of significant change"),
  cc("CC4.1", "Ongoing and separate evaluations of controls"),
  cc("CC4.2", "Evaluating and communicating control deficiencies"),
  cc("CC5.1", "Selecting control activities that mitigate risk"),
  cc("CC5.2", "Control activities over technology"),
  cc("CC5.3", "Deploying controls through policy and procedure"),
  cc("CC6.1", "Logical access security — architecture and protection of assets"),
  cc("CC6.2", "Registering, authorising and removing user access"),
  cc("CC6.3", "Access rights granted, modified and removed on the basis of need"),
  cc("CC6.4", "Physical access to facilities and protected assets"),
  cc("CC6.5", "Disposal of assets and data no longer needed"),
  cc("CC6.6", "Protection against threats from outside the system boundary"),
  cc("CC6.7", "Restricting movement of information to authorised users and destinations"),
  cc("CC6.8", "Preventing and detecting unauthorised or malicious software"),
  cc("CC7.1", "Detecting configuration changes and new vulnerabilities"),
  cc("CC7.2", "Monitoring for anomalies that indicate a security event"),
  cc("CC7.3", "Evaluating security events and deciding whether they are incidents"),
  cc("CC7.4", "Responding to identified security incidents"),
  cc("CC7.5", "Recovering from identified security incidents"),
  cc("CC8.1", "Authorising, designing, testing and approving changes"),
  cc("CC9.1", "Identifying and mitigating disruptions to business"),
  cc("CC9.2", "Assessing and managing risks from vendors and business partners"),
  a("A1.1", "Capacity is monitored and demand is planned for"),
  a("A1.2", "Environmental protections, backup and recovery infrastructure"),
  a("A1.3", "Recovery plans are tested"),
  c("C1.1", "Confidential information is identified and protected"),
  c("C1.2", "Confidential information is disposed of when no longer needed"),
  pi("PI1.1", "Information about processing objectives is made available"),
  pi("PI1.2", "Inputs are complete, accurate and authorised"),
  pi("PI1.3", "Processing is complete, accurate, timely and authorised"),
  pi("PI1.4", "Outputs are complete, accurate and delivered to the right place"),
  pi("PI1.5", "Stored information stays complete, accurate and available"),
  p("P1.1", "Notice about privacy practices is given to data subjects"),
  p("P2.1", "Choice and consent are obtained where required"),
  p("P3.1", "Personal information is collected consistently with the notice"),
  p("P3.2", "Explicit consent for sensitive personal information"),
  p("P4.1", "Personal information is used only as described in the notice"),
  p("P4.2", "Personal information is retained only as long as needed"),
  p("P4.3", "Personal information is disposed of securely"),
  p("P5.1", "Data subjects can access the personal information held about them"),
  p("P5.2", "Data subjects can correct, amend or delete their information"),
  p("P6.1", "Disclosure to third parties happens only with consent or authority"),
  p("P6.2", "Authorised disclosures are recorded"),
  p("P6.3", "Unauthorised disclosures are recorded"),
  p("P6.4", "Third parties are obliged to protect what they receive"),
  p("P6.5", "Notification of third-party breaches"),
  p("P6.6", "Notification of privacy incidents to affected parties"),
  p("P6.7", "Accounting of personal information held and disclosed"),
  p("P7.1", "Personal information is accurate and complete for its purpose"),
  p("P8.1", "Privacy complaints and disputes are handled"),
];

export const CRITERIA_BY_ID = new Map(CRITERIA.map((x) => [x.id, x]));

export function criteriaFor(categories: string[]): Crit[] {
  const set = new Set(categories);
  set.add("security"); // always
  return CRITERIA.filter((x) => set.has(x.category));
}

export function criterionLabel(id: string) {
  return CRITERIA_BY_ID.get(id.toUpperCase())?.label ?? null;
}

/**
 * Pull criterion references out of free text. Ported from the reference shapes
 * Atom already uses: CC6.1, A1.2, PI1.5, C1.1, P6.7 — with or without spaces,
 * dots or dashes.
 */
const CRITERION_RE = /\b(CC[1-9]|A1|PI1|C1|P[1-8])\s*[.\-]\s*(\d{1,2})\b/gi;

export function extractCriteria(text: string | null | undefined): string[] {
  if (!text) return [];
  const out = new Set<string>();
  for (const m of text.matchAll(CRITERION_RE)) {
    const id = `${m[1].toUpperCase()}.${Number(m[2])}`;
    if (CRITERIA_BY_ID.has(id)) out.add(id);
  }
  return [...out].sort(compareCriteria);
}

export function compareCriteria(x: string, y: string) {
  const parse = (s: string) => {
    const [head, tail] = s.split(".");
    return [head, Number(tail ?? 0)] as const;
  };
  const [hx, nx] = parse(x);
  const [hy, ny] = parse(y);
  if (hx !== hy) return hx.localeCompare(hy);
  return nx - ny;
}

/**
 * DC 200 description criteria, by our own short titles. The numbering follows
 * the published criteria so an auditor's comment ("DC7 is thin") lands somewhere.
 */
export const DC_CRITERIA: { id: string; title: string; type2Only?: boolean; summary: string }[] = [
  { id: "DC1", title: "Types of services provided",
    summary: "What the system does for user entities, and for whom." },
  { id: "DC2", title: "Principal service commitments and system requirements",
    summary: "What you promised customers, and what the system must do to keep those promises." },
  { id: "DC3", title: "Components of the system",
    summary: "Infrastructure, software, people, procedures and data — and the boundary around them." },
  { id: "DC4", title: "System incidents during the period", type2Only: true,
    summary: "Incidents that mattered to service commitments, and what was done about them." },
  { id: "DC5", title: "Applicable trust services criteria and related controls",
    summary: "The controls that meet each criterion, including control environment, risk assessment, information and communication, and monitoring." },
  { id: "DC6", title: "Complementary user entity controls",
    summary: "What your customers must do for the controls to work as described." },
  { id: "DC7", title: "Subservice organisations and the method used",
    summary: "Who you depend on, carve-out or inclusive, and the controls you assume they run." },
  { id: "DC8", title: "Criteria not addressed by a control, and why",
    summary: "Any applicable criterion with no control, stated openly with the reason." },
  { id: "DC9", title: "Significant changes during the period", type2Only: true,
    summary: "Changes to the system inside the period that a reader needs to know about." },
];

export const DC_BY_ID = new Map(DC_CRITERIA.map((d) => [d.id, d]));
