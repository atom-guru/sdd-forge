/**
 * A worked example you can log into.
 *
 * It builds one organisation with a description that is deliberately wrong in
 * the ways real ones are wrong: a policy that says ninety days where the
 * description says thirty, an access review the matrix runs annually and the
 * text claims is quarterly, a carved-out provider with no complementary
 * controls, a criterion nothing is mapped to, and a paragraph of marketing copy.
 *
 * Run it, sign in as the address it prints, and press "Run the checks".
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq } from "drizzle-orm";
import * as s from "../src/db/schema";
import { newId, slugify } from "../src/lib/ids";
import { buildOutline, FOCUS_WORDS } from "../src/lib/profiles";
import { criteriaFor } from "../src/lib/criteria";

const EMAIL = process.env.SEED_EMAIL ?? "demo@example.com";

const SECTION_TEXT: Record<string, string> = {
  overview:
    "Northwind Technologies, Inc. was founded in 2019 and employs 84 people across offices in Austin and " +
    "Lisbon. The Company provides a multi-tenant document processing service to business customers, who are " +
    "referred to in this description as user entities.",
  services:
    "The Company provides a document processing platform that extracts structured data from customer " +
    "documents. The service is delivered as a multi-tenant cloud application. Customers submit documents " +
    "through a web application or an API, and receive structured results through the same channels.\n\n" +
    "The Company's professional services engagements and its on-premise appliance product are not covered " +
    "by this report.",
  commitments:
    "The Company commits to 99.9% availability measured monthly, and to notifying affected customers of a " +
    "confirmed security incident within 72 hours. Customer data is encrypted in transit using TLS 1.2 or " +
    "above and at rest using AES-256. Customer data is retained for 30 days after termination of the " +
    "agreement, after which it is deleted.\n\nThe Company will implement customer-managed encryption keys " +
    "during the coming year.",
  boundaries:
    "The system comprises the production environment hosted in Amazon Web Services in the us-east-1 and " +
    "eu-west-1 regions, the application source code and its deployment pipeline, and the corporate identity " +
    "provider used to authenticate employees to those systems. Development and staging environments hold no " +
    "customer data and are outside the boundary. The Company's finance and human resources systems are " +
    "outside the boundary except where they support the controls described in this section.",
  infrastructure:
    "Production runs on Amazon Web Services. Compute is provided by Amazon ECS on Fargate. Customer data is " +
    "stored in Amazon RDS for PostgreSQL and Amazon S3, both encrypted with AWS KMS keys. Network traffic " +
    "enters through Cloudflare and an AWS Application Load Balancer. Internal services communicate on a " +
    "private VPC with no public addresses. Database servers are at 10.0.14.22 and 10.0.14.23.",
  software:
    "The application is written in TypeScript and Python. It runs on Node 22 and Python 3.12. PostgreSQL 16 " +
    "is the primary datastore. Datadog is used for logging and monitoring, GitHub for source control and " +
    "continuous integration, and Okta as the identity provider for employees.",
  people:
    "The engineering team of 31 builds and operates the service. A platform team of 6 within engineering is " +
    "responsible for infrastructure and production access. The Head of Security reports to the Chief " +
    "Technology Officer and is accountable for the security programme. The Company has a board of directors " +
    "which meets quarterly and receives a security report at each meeting.",
  procedures:
    "Changes are made through pull requests, which require review by a second engineer and a passing test " +
    "suite before merge. Deployment to production is automated. Access is granted on joining through a " +
    "ticket approved by the employee's manager, and removed within one business day of leaving. User access " +
    "is reviewed quarterly by the system owner. Incidents are raised in PagerDuty and triaged by the " +
    "on-call engineer.",
  data:
    "The system holds documents submitted by customers and the structured data extracted from them. " +
    "Documents may contain personal information about the customer's own end users. Data is classified as " +
    "Confidential by default. Customer data is retained for 30 days after termination, and backups are " +
    "retained for 35 days. Documents are processed by a third-party model provider under contract.",
  control_environment:
    "The Company maintains a code of conduct which all employees acknowledge on joining and annually " +
    "thereafter. Background checks are performed on all employees before their start date. Security " +
    "awareness training is completed on joining and annually. The board receives a report on the security " +
    "programme at each quarterly meeting.\n\nThe Company operates a world-class, best-in-class security " +
    "programme that ensures customer data is 100% secure at all times.",
  risk_assessment:
    "Management performs a formal risk assessment annually, which identifies risks to the Company's service " +
    "commitments and system requirements. Risks are scored for likelihood and impact and assigned an owner. " +
    "Fraud risk is considered as part of the assessment. Significant changes are assessed as they arise.",
  info_comm:
    "Policies are published in the Company's internal wiki and communicated to staff on joining and when " +
    "they change. Customers are notified of incidents and material changes by email and through the status " +
    "page. Staff may raise concerns anonymously through a reporting channel.",
  monitoring:
    "Datadog monitors the production environment continuously and alerts the on-call engineer. An " +
    "independent penetration test is performed annually. Vulnerability scans run weekly. Deficiencies are " +
    "tracked to closure in the engineering backlog and reviewed monthly by the Head of Security.",
  availability_detail:
    "The Company commits to 99.9% availability measured monthly. Capacity is monitored continuously and " +
    "reviewed monthly against forecast growth. Databases are backed up daily with point-in-time recovery. " +
    "The recovery time objective is 4 hours and the recovery point objective is 1 hour. A recovery test is " +
    "performed annually and the results are reviewed by the platform team.",
  confidentiality_detail:
    "Information received from customers is treated as Confidential by default. Confidential information is " +
    "encrypted in transit and at rest, and access is restricted to personnel with a business need. On " +
    "termination, customer data is deleted within 30 days and its deletion is logged.",
};

const CONTROLS: [string, string, string, string, string][] = [
  ["AC-01", "Access to production systems requires multi-factor authentication through Okta.", "Platform Lead", "continuous", "CC6.1"],
  ["AC-02", "New starters are granted access through a ticket approved by their manager.", "IT Manager", "event_driven", "CC6.2"],
  ["AC-03", "User access to production systems is reviewed annually by the system owner.", "Platform Lead", "annual", "CC6.3"],
  ["AC-04", "Access is revoked within one business day of an employee leaving.", "IT Manager", "event_driven", "CC6.3"],
  ["CM-01", "Changes require review by a second engineer before merge.", "Engineering Manager", "event_driven", "CC8.1"],
  ["CM-02", "Automated tests must pass before a change is deployed to production.", "Engineering Manager", "event_driven", "CC8.1"],
  ["OP-01", "Datadog alerts the on-call engineer on defined anomaly conditions.", "Platform Lead", "continuous", "CC7.2"],
  ["OP-02", "Security events are triaged by the on-call engineer against the incident procedure.", "Head of Security", "event_driven", "CC7.3"],
  ["OP-03", "Incidents are responded to and closed under the incident response plan.", "Head of Security", "event_driven", "CC7.4, CC7.5"],
  ["VM-01", "Vulnerability scans are run weekly and findings triaged by severity.", "Platform Lead", "weekly", "CC7.1"],
  ["VM-02", "An independent penetration test is performed annually.", "Head of Security", "annual", "CC4.1"],
  ["HR-01", "Background checks are completed before a new employee starts.", "People Lead", "event_driven", "CC1.4"],
  ["HR-02", "All employees acknowledge the code of conduct annually.", "People Lead", "annual", "CC1.1"],
  ["HR-03", "Security awareness training is completed annually by all employees.", "People Lead", "annual", "CC1.4, CC2.2"],
  ["RM-01", "A formal risk assessment is performed annually and reviewed by management.", "Head of Security", "annual", "CC3.1, CC3.2, CC3.4"],
  ["RM-02", "Fraud risk is considered as part of the annual risk assessment.", "Head of Security", "annual", "CC3.3"],
  ["VN-01", "Subservice organisation assurance reports are reviewed annually.", "Head of Security", "annual", "CC9.2"],
  ["BC-01", "Databases are backed up daily with point-in-time recovery enabled.", "Platform Lead", "daily", "A1.2"],
  ["BC-02", "A recovery test is performed annually and the results reviewed.", "Platform Lead", "annual", "A1.3"],
  ["BC-03", "Capacity is monitored continuously and reviewed monthly against forecast.", "Platform Lead", "monthly", "A1.1"],
  ["DP-01", "Customer data is encrypted at rest using AWS KMS managed keys.", "Platform Lead", "continuous", "C1.1"],
  ["DP-02", "Customer data is deleted within 30 days of contract termination.", "Platform Lead", "event_driven", "C1.2"],
  ["GV-01", "The board receives a security report at each quarterly meeting.", "CTO", "quarterly", "CC1.2"],
  ["GV-02", "Roles and responsibilities for security are documented and maintained.", "Head of Security", "annual", "CC1.3, CC1.5"],
  ["GV-03", "Policies are reviewed and approved annually by management.", "Head of Security", "annual", "CC5.3, CC2.1"],
  ["EP-01", "Endpoint protection is deployed on all company laptops.", "IT Manager", "continuous", "CC6.8"],
  ["NW-01", "Production is segmented from corporate networks and has no public ingress except through the load balancer.", "Platform Lead", "continuous", "CC6.6"],
  ["NW-02", "Data in transit is encrypted using TLS 1.2 or above.", "Platform Lead", "continuous", "CC6.7"],
  ["PH-01", "Physical access to offices requires a badge issued by the office manager.", "Office Manager", "continuous", "CC6.4"],
  ["AS-01", "Media and equipment are securely wiped before disposal.", "IT Manager", "event_driven", "CC6.5"],
  ["EX-01", "Customers are notified of confirmed security incidents within 72 hours.", "Head of Security", "event_driven", "CC2.3"],
];

const POLICY_TEXT = `NORTHWIND TECHNOLOGIES — INFORMATION SECURITY POLICY

4. Access Management

4.1 All access to production systems requires multi-factor authentication.

4.2 User access to production systems is reviewed quarterly by the system owner. The reviewer
records the outcome of the review in the access review register.

4.3 Access for leavers is revoked within one business day of their last working day.

5. Data Retention and Disposal

5.1 Customer data is retained for 90 days following termination of the customer agreement, after
which it is permanently deleted from production systems and backups.

5.2 Backups are retained for 35 days.

6. Encryption

6.1 Data in transit is encrypted using TLS 1.2 or above.

6.2 Data at rest is encrypted using AES-256.

7. Business Continuity

7.1 A recovery test is performed semi-annually. The results are documented and reviewed by the
platform team.

7.2 The recovery time objective is 4 hours.

8. Sub-processors

8.1 The Company does not permit customer data to be used for training third-party models.`;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const client = postgres(url, { max: 1 });
  const db = drizzle(client, { schema: s });

  const slug = "northwind-demo";
  const existing = await db.select().from(s.orgs).where(eq(s.orgs.slug, slug)).limit(1);
  if (existing.length) {
    console.log(`The demo organisation already exists at /o/${slug}. Delete it first to rebuild it.`);
    await client.end();
    return;
  }

  let [user] = await db.select().from(s.users).where(eq(s.users.email, EMAIL)).limit(1);
  if (!user) {
    [user] = await db.insert(s.users)
      .values({ id: newId("usr"), email: EMAIL, name: "Demo Owner", title: "Head of Security" })
      .returning();
  }

  const orgId = newId("org");
  await db.insert(s.orgs).values({
    id: orgId, slug, name: "Northwind (demo)", legalName: "Northwind Technologies, Inc.",
  });
  await db.insert(s.memberships).values({
    id: newId("mem"), orgId, userId: user.id, role: "owner", sectionKeys: null,
  });

  const projectId = newId("prj");
  const categories = ["security", "availability", "confidentiality"];
  await db.insert(s.projects).values({
    id: projectId, orgId, name: "SOC 2 Type 2 — 2025", slug: slugify("SOC 2 Type 2 2025"),
    legalEntityName: "Northwind Technologies, Inc.", profile: "saas_multitenant",
    reportType: "type2", periodStart: "2025-01-01", periodEnd: "2025-12-31",
    tscCategories: categories, subserviceMethod: "carve_out",
    auditFirmName: "Example & Co LLP", createdBy: user.id,
  });

  const outline = buildOutline({ profile: "saas_multitenant", reportType: "type2", categories });
  await db.insert(s.sections).values(outline.map((sec) => ({
    id: newId("sec"), orgId, projectId, key: sec.key, title: sec.title, position: sec.position,
    dcRefs: sec.dcRefs, focus: sec.focus, guidance: sec.guidance, prompts: sec.prompts,
    wordTarget: FOCUS_WORDS[sec.focus],
    contentMd: SECTION_TEXT[sec.key] ?? "",
    status: SECTION_TEXT[sec.key] ? "drafting" : "not_started",
    updatedBy: user.id,
  })));

  await db.insert(s.criteriaScope).values(criteriaFor(categories).map((c) => ({
    id: newId("cs"), orgId, projectId, criterionId: c.id, applicable: true,
  })));

  const importId = newId("imp");
  await db.insert(s.controlImports).values({
    id: importId, orgId, projectId, filename: "northwind-rcm-2025.xlsx", sheet: "Controls",
    mapping: { ref: 0, description: 1, owner: 2, frequency: 3, criteria: 4 },
    rowCount: CONTROLS.length, createdBy: user.id,
  });
  await db.insert(s.controls).values(CONTROLS.map(([ref, description, owner, frequency, criteria]) => ({
    id: newId("ctl"), orgId, projectId, importId, ref, description, owner, frequency,
    isAutomated: null,
    criteria: criteria.split(",").map((c) => c.trim()),
  })));

  await db.insert(s.vendors).values([
    {
      id: newId("ven"), orgId, projectId, name: "Amazon Web Services",
      servicesProvided: "Cloud infrastructure, managed databases and object storage",
      method: "carve_out", criteriaRelied: ["CC6.4", "A1.2"],
      csocs: [
        { text: "Physical access to data centres is restricted to authorised personnel.", criteria: ["CC6.4"] },
        { text: "Environmental protections and redundant power are maintained at each facility.", criteria: ["A1.2"] },
      ],
      dataShared: "All customer data at rest", location: "us-east-1, eu-west-1",
      reportObtained: "SOC 2 Type 2, reviewed annually",
    },
    {
      id: newId("ven"), orgId, projectId, name: "Cloudflare",
      servicesProvided: "Edge network and denial-of-service protection",
      method: "carve_out", criteriaRelied: ["CC6.6"], csocs: [],
      reportObtained: "SOC 2 Type 2",
    },
    {
      id: newId("ven"), orgId, projectId, name: "Okta",
      servicesProvided: "Identity provider for employee authentication",
      method: "carve_out", criteriaRelied: ["CC6.1"], csocs: [],
    },
  ]);

  await db.insert(s.cuecs).values([
    ["CUEC-01", "User entities are responsible for provisioning and de-provisioning their own users within the application.", ["CC6.2"]],
    ["CUEC-02", "User entities are responsible for configuring single sign-on and enforcing multi-factor authentication for their users.", ["CC6.1"]],
    ["CUEC-03", "User entities are responsible for reviewing the access their administrators hold at least annually.", ["CC6.3"]],
    ["CUEC-04", "User entities are responsible for the accuracy of the documents they submit for processing.", []],
    ["CUEC-05", "The Company is not responsible for any loss arising from the user entity's own configuration.", []],
  ].map(([ref, text, criteria]) => ({
    id: newId("cue"), orgId, projectId, ref: ref as string, text: text as string,
    criteria: criteria as string[], relatedControlRefs: [], source: "manual",
  })));

  await db.insert(s.incidents).values({
    id: newId("inc"), orgId, projectId, occurredOn: "2025-06-14", detectedOn: "2025-06-14",
    resolvedOn: "2025-06-15", title: "Elevated API error rates for four hours",
    description: "A database failover caused elevated error rates on the extraction API between 09:10 and 13:20 UTC.",
    impact: "Monthly availability for June fell to 99.82%, below the 99.9% commitment.",
    severity: "medium", disclosedToUserEntities: true, discloseInDescription: true,
    correctiveActions: "Connection pool settings were changed and failover is now exercised quarterly.",
    criteria: ["A1.2"], recordedBy: user.id,
  });

  await db.insert(s.systemChanges).values([
    {
      id: newId("chg"), orgId, projectId, occurredOn: "2025-03-02",
      title: "Added the eu-west-1 region", significant: true,
      description: "A second production region was added to serve European customers.",
      impact: "The system boundary now includes eu-west-1. No control design changed.",
      criteria: ["CC8.1"], recordedBy: user.id,
    },
    {
      id: newId("chg"), orgId, projectId, occurredOn: "2025-09-20",
      title: "Moved logging from self-hosted Elasticsearch to Datadog", significant: true,
      description: "Log aggregation and alerting moved to Datadog.",
      impact: "Monitoring controls now depend on Datadog as a vendor.",
      criteria: ["CC7.2"], recordedBy: user.id,
    },
  ]);

  await db.insert(s.documents).values({
    id: newId("doc"), orgId, projectId, name: "Information Security Policy v6",
    docType: "policy", filename: "information-security-policy-v6.md",
    storageKey: "seed/information-security-policy-v6.md", mime: "text/markdown",
    bytes: POLICY_TEXT.length, text: POLICY_TEXT, effectiveDate: "2025-01-15",
    uploadedBy: user.id,
  });

  await client.end();
  console.log(`
Demo organisation created.

  Sign in as:  ${EMAIL}
  Then open:   /o/${slug}

It is wrong on purpose. Press "Run the checks" and you should see, among others:
  • the description says access is reviewed quarterly, the matrix says annually
  • the description says data is kept 30 days, the policy says 90
  • Cloudflare and Okta are carved out with no complementary controls recorded
  • criteria with no control mapped to them
  • "ensures", "100% secure", "at all times", "world-class", "will implement"
  • an internal IP address that should not leave the building
`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
