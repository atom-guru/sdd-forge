/**
 * The outline, and how it bends to the kind of company you are.
 *
 * A payments company and a staffing company both have to answer DC 200, but the
 * sections that carry the weight are not the same ones. A profile sets the
 * starting emphasis, the prompts, the vendors you probably depend on and the
 * user-entity controls you probably rely on. All of it is a starting point the
 * user can override — nothing here is a conclusion about your business.
 */
import type { TscCategory } from "./criteria";

export type Focus = "excluded" | "light" | "standard" | "deep";

export const FOCUS_LABEL: Record<Focus, string> = {
  excluded: "Not included",
  light: "Light",
  standard: "Standard",
  deep: "Deep",
};

export const FOCUS_NOTE: Record<Focus, string> = {
  excluded: "Left out of the document. Use only where the topic genuinely does not apply.",
  light: "A short, factual passage. Around 150 words.",
  standard: "The normal level of detail for a SOC 2 description. Around 400 words.",
  deep: "Where a reader will look hardest. Around 900 words, with specifics and named systems.",
};

export const FOCUS_WORDS: Record<Focus, number> = { excluded: 0, light: 150, standard: 400, deep: 900 };

export type SectionTemplate = {
  key: string;
  title: string;
  group: string;
  dcRefs: string[];
  guidance: string;
  prompts: string[];
  defaultFocus: Focus;
  /** Only included when one of these TSC categories is in scope. */
  requiresCategory?: TscCategory;
  type2Only?: boolean;
  /** Section is generated from structured data rather than typed by hand. */
  generatedFrom?: "vendors" | "cuecs" | "incidents" | "changes" | "controls" | "criteria_na";
};

export const SECTIONS: SectionTemplate[] = [
  {
    key: "overview", title: "Company background and overview", group: "Overview",
    dcRefs: ["DC1"], defaultFocus: "standard",
    guidance: "Who the company is, what it sells, and to whom. Keep it factual — this is not the website.",
    prompts: [
      "What is the legal entity name, and does it differ from the trading name customers know?",
      "When was the company founded, and roughly how many people work there?",
      "Which offices or countries do employees work from?",
      "Who are the user entities — the kinds of customers who rely on this system?",
    ],
  },
  {
    key: "services", title: "Types of services provided", group: "Overview",
    dcRefs: ["DC1"], defaultFocus: "deep",
    guidance: "The services in scope for this report, in enough detail that a reader knows what was examined. Name what is out of scope too.",
    prompts: [
      "Which products or services are covered by this report?",
      "Which products, environments or customer segments are deliberately out of scope, and why?",
      "How is the service delivered — multi-tenant cloud, single tenant, on-premise, managed by people?",
      "What does a customer actually do with the system, end to end?",
    ],
  },
  {
    key: "commitments", title: "Principal service commitments and system requirements", group: "Overview",
    dcRefs: ["DC2"], defaultFocus: "deep",
    guidance: "What you promise customers (contracts, SLAs, published policies) and what the system has to do to keep those promises. Auditors read this first and test against it.",
    prompts: [
      "What do your customer contracts and SLAs actually commit you to — uptime, recovery time, response time, encryption, retention, deletion?",
      "Which commitments are published rather than contractual (trust page, privacy notice, DPAs)?",
      "What internal requirements follow from those commitments — the standards the system must meet?",
      "Which laws or regulations set requirements for this system (GDPR, HIPAA, PCI DSS, state privacy law)?",
    ],
  },
  {
    key: "boundaries", title: "System boundaries", group: "The system",
    dcRefs: ["DC3"], defaultFocus: "deep",
    guidance: "Draw the line. Everything inside is examined; everything outside is not. Ambiguity here causes more auditor comments than any other section.",
    prompts: [
      "Which applications, environments, accounts and networks are inside the boundary?",
      "Which corporate systems (laptops, email, HR tooling) are inside, and which are outside?",
      "Are non-production environments in scope?",
      "Which physical locations or cloud regions are in scope?",
      "Where does your responsibility stop and the customer's begin?",
    ],
  },
  {
    key: "infrastructure", title: "Components — infrastructure", group: "The system",
    dcRefs: ["DC3"], defaultFocus: "standard",
    guidance: "The physical and virtual infrastructure the service runs on. Name real things: providers, regions, network segmentation.",
    prompts: [
      "Which cloud providers and regions host the service?",
      "How is the network segmented, and what sits at the edge?",
      "What is the compute model — VMs, containers, serverless, managed services?",
      "Which datastores hold customer data, and where?",
      "Is there any owned hardware, office network or data centre in scope?",
    ],
  },
  {
    key: "software", title: "Components — software", group: "The system",
    dcRefs: ["DC3"], defaultFocus: "standard",
    guidance: "The software that makes up the system, including the tooling that supports it. Do not list every library — list what a reader needs to understand the architecture.",
    prompts: [
      "What are the main application components and how do they fit together?",
      "Which operating systems, runtimes and databases are in use?",
      "Which supporting tools are in scope — CI/CD, logging, monitoring, ticketing, identity?",
      "What third-party software or open-source components are material to the service?",
    ],
  },
  {
    key: "people", title: "Components — people", group: "The system",
    dcRefs: ["DC3", "DC5"], defaultFocus: "standard",
    guidance: "The teams involved in operating and controlling the system, and how the organisation is structured. Roles, not names.",
    prompts: [
      "Which teams build, run and secure the system, and roughly how many people are in each?",
      "Who is accountable for security, privacy and availability, and who do they report to?",
      "Which functions are outsourced or staffed by contractors?",
      "Is there a board, an audit committee or an equivalent oversight body?",
    ],
  },
  {
    key: "procedures", title: "Components — procedures", group: "The system",
    dcRefs: ["DC3"], defaultFocus: "standard",
    guidance: "The automated and manual procedures that run the service day to day. Point at the policies that govern them.",
    prompts: [
      "Which documented policies and procedures govern the system?",
      "How are changes made, from a developer's commit to production?",
      "How is access granted and removed as people join, move and leave?",
      "How are incidents detected, triaged and closed?",
      "Which of these procedures are automated, and which depend on a person doing something?",
    ],
  },
  {
    key: "data", title: "Components — data", group: "The system",
    dcRefs: ["DC3"], defaultFocus: "standard",
    guidance: "What data the system handles, how it moves, how it is classified and how long it is kept. A data flow figure belongs here.",
    prompts: [
      "What categories of customer data does the system hold?",
      "Does the system process personal or sensitive personal information? Whose?",
      "How does data enter, move through and leave the system?",
      "How is data classified, and what protection does each class get?",
      "How long is data retained, and how is deletion handled at the end of a contract?",
    ],
  },
  {
    key: "control_environment", title: "Control environment", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard",
    guidance: "Tone at the top, structure, competence and accountability — the CC1 territory. Say what exists, not what is aspired to.",
    prompts: [
      "How does management set expectations on integrity and ethics — code of conduct, acknowledgement, consequences?",
      "Who provides oversight of internal control, and how often do they meet?",
      "How are roles, responsibilities and reporting lines defined?",
      "How do hiring, background checks, onboarding and training work?",
      "How is accountability for control responsibilities enforced?",
    ],
  },
  {
    key: "risk_assessment", title: "Risk assessment process", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard",
    guidance: "How risks to your service commitments get identified, analysed and acted on — including fraud risk and the risk that comes with change.",
    prompts: [
      "How often is a formal risk assessment performed, and who runs it?",
      "How are risks scored, and what happens to a risk once it is accepted or treated?",
      "How is fraud risk specifically considered?",
      "How are significant changes — new products, acquisitions, migrations — brought into the assessment?",
      "How does vendor risk feed into this process?",
    ],
  },
  {
    key: "info_comm", title: "Information and communication", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "light",
    guidance: "How information about the system reaches the people who need it, inside and outside the company.",
    prompts: [
      "How are policies, changes and security responsibilities communicated to staff?",
      "How do customers learn about incidents, changes and their own responsibilities?",
      "How can staff or outsiders report a concern, and can they do it anonymously?",
      "What information does management receive to run the system, and how often?",
    ],
  },
  {
    key: "monitoring", title: "Monitoring activities", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "light",
    guidance: "Ongoing and separate evaluations of whether controls are still working, and what happens when they are not.",
    prompts: [
      "What continuous monitoring is in place over the system?",
      "What separate evaluations happen — internal audit, penetration tests, vulnerability scans, access reviews?",
      "Who reviews the results, and how are deficiencies tracked to closure?",
      "How are deficiencies communicated to the people who can fix them?",
    ],
  },
  {
    key: "control_activities", title: "Applicable criteria and related control activities", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard", generatedFrom: "controls",
    guidance: "The narrative that introduces your control activities. The control-by-criterion detail comes from your control matrix — import it rather than retyping it here.",
    prompts: [
      "How are controls organised — by domain, by system, by team?",
      "How do automated and manual controls divide up?",
      "Which control frameworks did you map from, if any?",
    ],
  },
  {
    key: "availability_detail", title: "Availability — capacity, backup and recovery", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard", requiresCategory: "availability",
    guidance: "Only included because Availability is in scope. Capacity planning, resilience, backup, and recovery testing.",
    prompts: [
      "What availability commitment do you make, and how is it measured?",
      "How is capacity monitored and forecast?",
      "What is the backup regime, and when was a restore last proven?",
      "What are the RTO and RPO, and how were they tested during the period?",
    ],
  },
  {
    key: "confidentiality_detail", title: "Confidentiality — identification and disposal", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard", requiresCategory: "confidentiality",
    guidance: "Only included because Confidentiality is in scope. How confidential information is identified, protected and eventually destroyed.",
    prompts: [
      "How is information designated confidential, and by whom?",
      "What protections apply to it in transit, at rest and in use?",
      "How and when is it disposed of, and how is disposal evidenced?",
    ],
  },
  {
    key: "pi_detail", title: "Processing integrity — inputs, processing and outputs", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard", requiresCategory: "processing_integrity",
    guidance: "Only included because Processing integrity is in scope. Be concrete about what 'correct' means for your processing.",
    prompts: [
      "What processing does the system perform on the customer's behalf?",
      "How are inputs validated for completeness, accuracy and authorisation?",
      "How are processing errors detected, corrected and reported?",
      "How is output delivery confirmed?",
    ],
  },
  {
    key: "privacy_detail", title: "Privacy — notice, choice and data subject rights", group: "Controls",
    dcRefs: ["DC5"], defaultFocus: "standard", requiresCategory: "privacy",
    guidance: "Only included because Privacy is in scope. This section must agree with your published privacy notice word for word on the substance.",
    prompts: [
      "Where is your privacy notice published, and when was it last updated?",
      "What personal information do you collect, and on what lawful basis?",
      "How do data subjects exercise access, correction and deletion rights, and in what timeframe?",
      "How is consent captured and withdrawn?",
      "How are privacy complaints handled?",
    ],
  },
  {
    key: "subservice", title: "Subservice organisations", group: "Dependencies",
    dcRefs: ["DC7"], defaultFocus: "standard", generatedFrom: "vendors",
    guidance: "Built from your vendor register. State the method — carve-out or inclusive — and be consistent everywhere else in the document.",
    prompts: [
      "Which vendors perform functions that are necessary for you to meet your commitments?",
      "For each, is it carved out or included?",
      "What report do you obtain over each one, and who reviews it?",
    ],
  },
  {
    key: "csoc", title: "Complementary subservice organisation controls", group: "Dependencies",
    dcRefs: ["DC7"], defaultFocus: "standard", generatedFrom: "vendors",
    guidance: "Built from your vendor register. Every carved-out subservice organisation needs the controls you assume it operates, mapped to criteria.",
    prompts: [
      "What do you assume each carved-out provider does that you are therefore not doing?",
      "Which criteria would not be met if that assumption failed?",
    ],
  },
  {
    key: "cuec", title: "Complementary user entity controls", group: "Dependencies",
    dcRefs: ["DC6"], defaultFocus: "standard", generatedFrom: "cuecs",
    guidance: "Built from your CUEC register. Your auditor reproduces these in the report and your customers act on them, so write them as instructions, not disclaimers.",
    prompts: [
      "What must the customer do for your controls to work — provision users, configure SSO, review access, protect their own credentials?",
      "Which criterion does each one support?",
    ],
  },
  {
    key: "criteria_na", title: "Criteria not addressed by a control", group: "Controls",
    dcRefs: ["DC8"], defaultFocus: "light", generatedFrom: "criteria_na",
    guidance: "Built from your coverage matrix. If every applicable criterion has a control, say so in one line and move on.",
    prompts: ["For each criterion with no control, why does it not apply to your system?"],
  },
  {
    key: "incidents", title: "System incidents during the period", group: "The period",
    dcRefs: ["DC4"], defaultFocus: "standard", type2Only: true, generatedFrom: "incidents",
    guidance: "Built from your incident log. If there were none to disclose, say that plainly — an empty section is a finding, a clear statement is not.",
    prompts: [
      "Which incidents affected your ability to meet a service commitment?",
      "Which were disclosed to user entities, and when?",
      "What was done about each, and is it closed?",
    ],
  },
  {
    key: "changes", title: "Significant changes during the period", group: "The period",
    dcRefs: ["DC9"], defaultFocus: "standard", type2Only: true, generatedFrom: "changes",
    guidance: "Built from your change log. Migrations, acquisitions, new regions, re-platforming, org changes, new subservice organisations.",
    prompts: [
      "What changed about the system between the start and end of the period?",
      "Did any change alter the control environment or the boundary?",
      "Were any subservice organisations added or dropped?",
    ],
  },
  {
    key: "assertion", title: "Management's assertion", group: "Front matter",
    dcRefs: ["DC1", "DC2", "DC3", "DC5", "DC7"], defaultFocus: "standard",
    guidance: "The letter management signs. It must agree with the description on entity name, period, TSC categories and subservice method — the checks will tell you when it does not.",
    prompts: [
      "Who signs on behalf of management, and with what title?",
      "Is the assertion's period identical to the description's?",
      "Does the assertion name the same subservice method the description uses?",
    ],
  },
];

export type ProfileId =
  | "saas_multitenant" | "fintech_payments" | "healthcare_phi" | "infra_platform"
  | "marketplace" | "ai_ml" | "data_analytics" | "managed_services"
  | "hardware_iot" | "professional_services";

export type Profile = {
  id: ProfileId;
  label: string;
  blurb: string;
  examples: string;
  suggestedCategories: TscCategory[];
  /** Where this kind of company gets read hardest. */
  focus: Partial<Record<string, Focus>>;
  likelyVendors: string[];
  likelyCuecs: string[];
  watchOut: string;
};

export const PROFILES: Profile[] = [
  {
    id: "saas_multitenant", label: "Multi-tenant B2B SaaS",
    blurb: "One application, many customers, logical separation between them.",
    examples: "CRM, HR tooling, project management, developer tools",
    suggestedCategories: ["security", "availability", "confidentiality"],
    focus: { boundaries: "deep", infrastructure: "deep", data: "deep", cuec: "deep" },
    likelyVendors: ["Amazon Web Services", "Google Cloud", "Microsoft Azure", "Cloudflare", "Datadog", "Auth0", "Okta", "SendGrid", "Stripe"],
    likelyCuecs: [
      "User entities are responsible for provisioning and de-provisioning their own users within the application.",
      "User entities are responsible for configuring single sign-on and enforcing multi-factor authentication for their users.",
      "User entities are responsible for reviewing the access their administrators hold at least annually.",
      "User entities are responsible for the accuracy of data they submit to the system.",
      "User entities are responsible for notifying the company promptly of suspected unauthorised access to their tenant.",
    ],
    watchOut: "Tenant isolation is the question every reader has. Describe how separation is enforced, not merely that it is.",
  },
  {
    id: "fintech_payments", label: "Fintech, payments or lending",
    blurb: "Money movement, transaction processing or credit decisions on a customer's behalf.",
    examples: "Payment facilitation, payouts, lending platforms, treasury",
    suggestedCategories: ["security", "availability", "confidentiality", "processing_integrity"],
    focus: { pi_detail: "deep", commitments: "deep", boundaries: "deep", subservice: "deep", monitoring: "standard" },
    likelyVendors: ["Amazon Web Services", "Stripe", "Plaid", "Marqeta", "Modern Treasury", "Unit", "Sponsor bank", "Snowflake"],
    likelyCuecs: [
      "User entities are responsible for reviewing transaction reports for completeness and accuracy within the agreed period.",
      "User entities are responsible for the accuracy and authorisation of instructions submitted to the system.",
      "User entities are responsible for maintaining their own records supporting settlement.",
      "User entities are responsible for notifying the company of disputed or unrecognised transactions within the contractual window.",
    ],
    watchOut: "Processing integrity is not optional here in practice. Also expect questions about the sponsor bank and any regulated entity in the chain.",
  },
  {
    id: "healthcare_phi", label: "Healthcare or health data",
    blurb: "Protected health information handled for covered entities or business associates.",
    examples: "EHR integrations, telehealth, claims, clinical tooling",
    suggestedCategories: ["security", "availability", "confidentiality", "privacy"],
    focus: { data: "deep", privacy_detail: "deep", confidentiality_detail: "deep", commitments: "deep", subservice: "standard" },
    likelyVendors: ["Amazon Web Services", "Google Cloud", "Twilio", "Redox", "Datadog", "Salesforce Health Cloud"],
    likelyCuecs: [
      "User entities are responsible for determining that their use of the system is permitted under their own HIPAA obligations.",
      "User entities are responsible for the accuracy of patient records they submit.",
      "User entities are responsible for managing their own workforce's access to the system.",
      "User entities are responsible for executing and maintaining a business associate agreement with the company.",
    ],
    watchOut: "State how HIPAA obligations sit alongside the SOC 2 scope. Do not let the BAA and the description disagree about what you do with PHI.",
  },
  {
    id: "infra_platform", label: "Infrastructure or developer platform",
    blurb: "You are somebody else's subservice organisation.",
    examples: "Hosting, CI/CD, observability, database-as-a-service",
    suggestedCategories: ["security", "availability", "confidentiality"],
    focus: { boundaries: "deep", infrastructure: "deep", availability_detail: "deep", cuec: "deep", changes: "deep" },
    likelyVendors: ["Amazon Web Services", "Equinix", "Cloudflare", "Google Cloud", "Datadog"],
    likelyCuecs: [
      "User entities are responsible for the configuration of the resources they provision on the platform.",
      "User entities are responsible for the security of the code and images they deploy.",
      "User entities are responsible for managing their own encryption keys where the platform offers customer-managed keys.",
      "User entities are responsible for setting appropriate retention and backup options for their own workloads.",
    ],
    watchOut: "Your customers will lift your CUECs straight into their own reports. Write them so they can.",
  },
  {
    id: "marketplace", label: "Marketplace or two-sided platform",
    blurb: "You connect two sets of users and handle what flows between them.",
    examples: "Booking, gig platforms, e-commerce marketplaces",
    suggestedCategories: ["security", "availability", "confidentiality", "privacy"],
    focus: { services: "deep", data: "deep", privacy_detail: "standard", boundaries: "standard" },
    likelyVendors: ["Amazon Web Services", "Stripe", "Twilio", "SendGrid", "Cloudflare"],
    likelyCuecs: [
      "User entities are responsible for the accuracy of listings and profile information they publish.",
      "User entities are responsible for their own account credentials.",
      "User entities are responsible for handling personal information they receive through the platform in line with their own obligations.",
    ],
    watchOut: "Be explicit about which side of the marketplace is the user entity for this report, and what happens to the other side's data.",
  },
  {
    id: "ai_ml", label: "AI or ML product",
    blurb: "Customer data goes into models — yours, or somebody else's.",
    examples: "AI assistants, document processing, model APIs, ML platforms",
    suggestedCategories: ["security", "availability", "confidentiality", "processing_integrity"],
    focus: { data: "deep", subservice: "deep", boundaries: "deep", pi_detail: "standard", commitments: "deep" },
    likelyVendors: ["Amazon Web Services", "Anthropic", "OpenAI", "Azure OpenAI", "Google Cloud", "Pinecone", "Snowflake"],
    likelyCuecs: [
      "User entities are responsible for determining whether the data they submit is appropriate for processing by the service.",
      "User entities are responsible for reviewing model output before relying on it for a decision.",
      "User entities are responsible for configuring data retention and training-opt-out settings available to them.",
    ],
    watchOut: "Say plainly whether customer data is used to train models, where inference runs, and which model providers are subservice organisations. Readers check this first.",
  },
  {
    id: "data_analytics", label: "Data processing or analytics provider",
    blurb: "You take customer data, transform it, and hand results back.",
    examples: "ETL, BI, data enrichment, reporting services",
    suggestedCategories: ["security", "availability", "confidentiality", "processing_integrity"],
    focus: { pi_detail: "deep", data: "deep", boundaries: "standard" },
    likelyVendors: ["Amazon Web Services", "Snowflake", "Databricks", "Fivetran", "Google Cloud"],
    likelyCuecs: [
      "User entities are responsible for the completeness and accuracy of data they transmit for processing.",
      "User entities are responsible for reconciling output they receive against their own records.",
      "User entities are responsible for defining the retention period applied to their data.",
    ],
    watchOut: "Define what a complete and accurate result means for your pipeline, and how you would know if it were not.",
  },
  {
    id: "managed_services", label: "Managed services, BPO or staffing",
    blurb: "People do the work, often inside the customer's own systems.",
    examples: "Managed IT, outsourced finance, customer support, recruitment",
    suggestedCategories: ["security", "confidentiality"],
    focus: { people: "deep", procedures: "deep", control_environment: "deep", boundaries: "deep", infrastructure: "light" },
    likelyVendors: ["Microsoft 365", "Amazon Web Services", "Okta", "Zendesk", "Background check provider"],
    likelyCuecs: [
      "User entities are responsible for granting and revoking company personnel's access to user entity systems.",
      "User entities are responsible for defining the procedures company personnel are to follow.",
      "User entities are responsible for reviewing the output of work performed on their behalf.",
    ],
    watchOut: "When your staff work inside the customer's systems, the boundary runs through people rather than servers. Say exactly where it runs.",
  },
  {
    id: "hardware_iot", label: "Hardware, device or IoT with a cloud service",
    blurb: "Physical devices in the field, reporting to a service you run.",
    examples: "Connected devices, fleet telemetry, point-of-sale, medical devices",
    suggestedCategories: ["security", "availability", "confidentiality"],
    focus: { infrastructure: "deep", boundaries: "deep", data: "deep", changes: "deep" },
    likelyVendors: ["Amazon Web Services", "Contract manufacturer", "Cellular connectivity provider", "Cloudflare"],
    likelyCuecs: [
      "User entities are responsible for the physical security of devices deployed at their sites.",
      "User entities are responsible for applying firmware updates the company makes available.",
      "User entities are responsible for the network on which the devices operate.",
    ],
    watchOut: "Decide whether the device firmware is inside the boundary. Whichever you choose, hold to it everywhere.",
  },
  {
    id: "professional_services", label: "Professional services or advisory",
    blurb: "Client data handled by a practice rather than a product.",
    examples: "Accounting, legal, consulting, audit support",
    suggestedCategories: ["security", "confidentiality"],
    focus: { people: "deep", control_environment: "deep", procedures: "standard", infrastructure: "light", availability_detail: "light" },
    likelyVendors: ["Microsoft 365", "Google Workspace", "Amazon Web Services", "DocuSign"],
    likelyCuecs: [
      "User entities are responsible for providing complete and accurate information to the company.",
      "User entities are responsible for reviewing and approving deliverables before relying on them.",
      "User entities are responsible for managing access to shared workspaces the company provides.",
    ],
    watchOut: "Independence, confidentiality and staff vetting carry this report. Infrastructure detail matters much less than who your people are and what they may see.",
  },
];

export const PROFILE_BY_ID = new Map(PROFILES.map((p) => [p.id, p]));

/** The outline a new project starts with, already tuned to the answers given. */
export function buildOutline(input: {
  profile: ProfileId; reportType: "type1" | "type2"; categories: string[];
}) {
  const profile = PROFILE_BY_ID.get(input.profile);
  const cats = new Set(input.categories);
  return SECTIONS
    .filter((s) => !(s.type2Only && input.reportType !== "type2"))
    .filter((s) => !s.requiresCategory || cats.has(s.requiresCategory))
    .map((s, i) => ({
      ...s,
      position: i,
      focus: profile?.focus?.[s.key] ?? s.defaultFocus,
    }));
}
