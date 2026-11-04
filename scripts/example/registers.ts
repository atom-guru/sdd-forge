/** Registers for the example description. Driven by scripts/example/index.ts. */

export type Ctl = { ref: string; description: string; owner: string; frequency: string; criteria: string[] };

export const CONTROLS: Ctl[] = [
  // CC1 — control environment
  { ref: "CTL-001", description: "Every employee and contractor accepts the code of conduct in writing when they join and again each year.", owner: "Head of People", frequency: "Annual", criteria: ["CC1.1"] },
  { ref: "CTL-002", description: "Background screening appropriate to the role and the country is completed before a new joiner is given any system access.", owner: "Head of People", frequency: "Per hire", criteria: ["CC1.1", "CC1.4"] },
  { ref: "CTL-003", description: "The board receives a written security and availability report from the Head of Security at each quarterly meeting.", owner: "Chief Executive", frequency: "Quarterly", criteria: ["CC1.2"] },
  { ref: "CTL-004", description: "An organisation chart naming the owner of each security responsibility is reviewed and republished every year.", owner: "Head of People", frequency: "Annual", criteria: ["CC1.3"] },
  { ref: "CTL-005", description: "Job descriptions for engineering and support roles state the security responsibilities that belong to the role.", owner: "Head of People", frequency: "Annual", criteria: ["CC1.3", "CC1.4"] },
  { ref: "CTL-006", description: "Security awareness training is assigned to all staff on joining and repeated every year, with completion tracked to the individual.", owner: "Head of Security", frequency: "Annual", criteria: ["CC1.4", "CC2.2"] },
  { ref: "CTL-007", description: "Performance reviews include adherence to security responsibilities, and failures are handled under the disciplinary procedure.", owner: "Head of People", frequency: "Annual", criteria: ["CC1.5"] },

  // CC2 — information and communication
  { ref: "CTL-008", description: "Production systems write audit logs to a central store that engineers cannot alter, and the store is checked for gaps each month.", owner: "Head of Engineering", frequency: "Monthly", criteria: ["CC2.1", "CC7.2"] },
  { ref: "CTL-009", description: "Security policies are published on the internal wiki, and every change is announced to all staff through the company channel.", owner: "Head of Security", frequency: "On change", criteria: ["CC2.2", "CC5.3"] },
  { ref: "CTL-010", description: "A public status page reports availability incidents affecting the platform, and customers may subscribe to its notifications.", owner: "Head of Engineering", frequency: "Per incident", criteria: ["CC2.3"] },
  { ref: "CTL-011", description: "The customer agreement and the data processing addendum set out the security commitments made to user entities.", owner: "General Counsel", frequency: "On change", criteria: ["CC2.3", "CC9.2"] },
  { ref: "CTL-012", description: "A published security contact address routes reports from customers and researchers to the security team within one business day.", owner: "Head of Security", frequency: "Per report", criteria: ["CC2.3", "CC7.3"] },

  // CC3 — risk assessment
  { ref: "CTL-013", description: "Management sets written security and availability objectives for the year and records them in the risk register.", owner: "Head of Security", frequency: "Annual", criteria: ["CC3.1"] },
  { ref: "CTL-014", description: "A documented risk assessment covering the platform and its supporting services is completed every year.", owner: "Head of Security", frequency: "Annual", criteria: ["CC3.2"] },
  { ref: "CTL-015", description: "Each risk in the register carries a named owner, a rating, a treatment decision and a review date.", owner: "Head of Security", frequency: "Quarterly", criteria: ["CC3.2", "CC5.1"] },
  { ref: "CTL-016", description: "The annual risk assessment includes fraud scenarios covering misuse of privileged access and manipulation of claim data.", owner: "Head of Security", frequency: "Annual", criteria: ["CC3.3"] },
  { ref: "CTL-017", description: "Changes to infrastructure, third parties or the regulatory position are assessed for their effect on the risk register each quarter.", owner: "Head of Security", frequency: "Quarterly", criteria: ["CC3.4"] },

  // CC4 — monitoring
  { ref: "CTL-018", description: "An independent penetration test of the platform is carried out by an external firm once a year.", owner: "Head of Security", frequency: "Annual", criteria: ["CC4.1", "CC7.1"] },
  { ref: "CTL-019", description: "Internal control self-assessments covering access, change and backup controls are performed every six months.", owner: "Head of Security", frequency: "Half-yearly", criteria: ["CC4.1"] },
  { ref: "CTL-020", description: "Findings from tests and self-assessments are logged with an owner and a due date, and open items are reviewed monthly.", owner: "Head of Security", frequency: "Monthly", criteria: ["CC4.2", "CC5.1"] },
  { ref: "CTL-021", description: "Deficiencies rated high are reported to the Chief Executive and recorded in the next board security report.", owner: "Head of Security", frequency: "Per finding", criteria: ["CC4.2", "CC1.2"] },

  // CC5 — control activities
  { ref: "CTL-022", description: "Control owners confirm each year that the controls they own remain appropriate for the risks they address.", owner: "Head of Security", frequency: "Annual", criteria: ["CC5.1"] },
  { ref: "CTL-023", description: "Infrastructure is defined in Terraform, and changes reach production only through the pipeline that applies it.", owner: "Head of Engineering", frequency: "Per change", criteria: ["CC5.2", "CC8.1"] },
  { ref: "CTL-024", description: "The information security policy set is reviewed and approved by management every year.", owner: "Head of Security", frequency: "Annual", criteria: ["CC5.3"] },

  // CC6 — logical and physical access
  { ref: "CTL-025", description: "All staff authenticate to Google Workspace, which is the single identity provider for the production platform, and hardware security keys are enforced for engineering.", owner: "Head of Security", frequency: "Continuous", criteria: ["CC6.1"] },
  { ref: "CTL-026", description: "Access to AWS, Google Cloud and GitHub is granted only through Google Workspace groups, and local accounts are not permitted.", owner: "Head of Engineering", frequency: "Continuous", criteria: ["CC6.1", "CC6.2"] },
  { ref: "CTL-027", description: "New access is requested in the ticket system and granted only after the system owner has approved it.", owner: "Head of Engineering", frequency: "Per request", criteria: ["CC6.2"] },
  { ref: "CTL-028", description: "Access for leavers is removed from Google Workspace on their last working day, which withdraws access to every downstream system.", owner: "Head of People", frequency: "Per leaver", criteria: ["CC6.3"] },
  { ref: "CTL-029", description: "User access to production systems and repositories is reviewed by the system owner every quarter, and removals are evidenced in the ticket.", owner: "Head of Security", frequency: "Quarterly", criteria: ["CC6.3"] },
  { ref: "CTL-030", description: "Entry to the Pune data hall requires a named badge issued by the colocation operator, and the badge list is reconciled every quarter.", owner: "Head of IT", frequency: "Quarterly", criteria: ["CC6.4"] },
  { ref: "CTL-031", description: "Visitors to the Pune data hall are escorted throughout and recorded in the operator's visitor log.", owner: "Head of IT", frequency: "Per visit", criteria: ["CC6.4"] },
  { ref: "CTL-032", description: "Decommissioned disks from the Pune environment are destroyed by a certified disposal contractor, and certificates are retained.", owner: "Head of IT", frequency: "Per disposal", criteria: ["CC6.5", "C1.2"] },
  { ref: "CTL-033", description: "Production networks are reachable only through a load balancer and a bastion host, and administrative ports are closed to the internet.", owner: "Head of Engineering", frequency: "Continuous", criteria: ["CC6.6"] },
  { ref: "CTL-034", description: "A web application firewall sits in front of the public application and blocks requests matching its managed rule sets.", owner: "Head of Engineering", frequency: "Continuous", criteria: ["CC6.6"] },
  { ref: "CTL-035", description: "Customer data is encrypted in transit with TLS 1.2 or above and at rest with AES-256 in every environment.", owner: "Head of Engineering", frequency: "Continuous", criteria: ["CC6.7", "C1.1"] },
  { ref: "CTL-036", description: "Company laptops enforce full-disk encryption, screen lock and remote wipe through the mobile device management agent.", owner: "Head of IT", frequency: "Continuous", criteria: ["CC6.7", "CC6.8"] },
  { ref: "CTL-037", description: "Endpoint protection runs on every company laptop and server, and alerts are triaged by the security team.", owner: "Head of Security", frequency: "Continuous", criteria: ["CC6.8"] },
  { ref: "CTL-038", description: "Installation of software on company laptops is restricted to an approved catalogue managed through the device management tool.", owner: "Head of IT", frequency: "Continuous", criteria: ["CC6.8"] },

  // CC7 — system operations
  { ref: "CTL-039", description: "Container images and operating systems are scanned for known vulnerabilities every week, and findings are tracked to closure against the remediation standard.", owner: "Head of Engineering", frequency: "Weekly", criteria: ["CC7.1"] },
  { ref: "CTL-040", description: "Hardened baseline images are used for all servers, and deviations are reported by the configuration management tool.", owner: "Head of Engineering", frequency: "Continuous", criteria: ["CC7.1", "CC5.2"] },
  { ref: "CTL-041", description: "Monitoring agents raise alerts for availability, error rate and security events to an on-call engineer at any hour.", owner: "Head of Engineering", frequency: "Continuous", criteria: ["CC7.2", "A1.1"] },
  { ref: "CTL-042", description: "Security alerts are triaged against documented severity definitions, and the decision is recorded on the ticket.", owner: "Head of Security", frequency: "Per alert", criteria: ["CC7.3"] },
  { ref: "CTL-043", description: "A documented incident response plan assigns roles, communication duties and escalation paths for security incidents.", owner: "Head of Security", frequency: "Annual", criteria: ["CC7.4"] },
  { ref: "CTL-044", description: "The incident response plan is exercised with a tabletop scenario every year, and the outcome is recorded.", owner: "Head of Security", frequency: "Annual", criteria: ["CC7.4", "CC7.5"] },
  { ref: "CTL-045", description: "Incidents are closed only after a written review identifying cause and corrective actions has been accepted by the Head of Security.", owner: "Head of Security", frequency: "Per incident", criteria: ["CC7.5"] },

  // CC8 — change management
  { ref: "CTL-046", description: "Every change to application code is raised as a pull request in GitHub and requires approval from an engineer who did not write it.", owner: "Head of Engineering", frequency: "Per change", criteria: ["CC8.1"] },
  { ref: "CTL-047", description: "Automated tests and a static analysis step must pass before the pipeline permits a deployment to production.", owner: "Head of Engineering", frequency: "Per change", criteria: ["CC8.1"] },
  { ref: "CTL-048", description: "Database schema changes are applied by versioned migrations held in the repository and run by the deployment pipeline.", owner: "Head of Engineering", frequency: "Per change", criteria: ["CC8.1"] },

  // CC9 — risk mitigation
  { ref: "CTL-049", description: "A business continuity plan covering loss of the AWS region and loss of the Pune facility is reviewed every year.", owner: "Chief Executive", frequency: "Annual", criteria: ["CC9.1"] },
  { ref: "CTL-050", description: "Cyber and professional indemnity insurance is held and renewed each year.", owner: "Chief Executive", frequency: "Annual", criteria: ["CC9.1"] },
  { ref: "CTL-051", description: "New suppliers that handle customer data are assessed for security before contracting, and the assessment is retained.", owner: "Head of Security", frequency: "Per supplier", criteria: ["CC9.2"] },
  { ref: "CTL-052", description: "Assurance reports for the subservice organisations are obtained and reviewed every year, and exceptions are recorded in the risk register.", owner: "Head of Security", frequency: "Annual", criteria: ["CC9.2"] },

  // A1 — availability
  { ref: "CTL-053", description: "Capacity and saturation metrics are reviewed against growth forecasts every month, and scaling decisions are recorded.", owner: "Head of Engineering", frequency: "Monthly", criteria: ["A1.1"] },
  { ref: "CTL-054", description: "Production databases are backed up daily, and backups are replicated to a second AWS region.", owner: "Head of Engineering", frequency: "Daily", criteria: ["A1.2"] },
  { ref: "CTL-055", description: "The Pune environment is protected by redundant power, cooling and fire suppression provided under the colocation agreement.", owner: "Head of IT", frequency: "Continuous", criteria: ["A1.2"] },
  { ref: "CTL-056", description: "A restore from backup into an isolated environment is tested every six months and the result is documented.", owner: "Head of Engineering", frequency: "Half-yearly", criteria: ["A1.3"] },

  // C1 — confidentiality
  { ref: "CTL-057", description: "Customer data is classified as confidential in the data handling standard, which states where it may be stored and who may reach it.", owner: "Head of Security", frequency: "Annual", criteria: ["C1.1"] },
  { ref: "CTL-058", description: "Customer data is deleted within thirty days of contract termination, and the deletion is confirmed to the customer in writing.", owner: "Head of Engineering", frequency: "Per termination", criteria: ["C1.2"] },
];

export type Vend = {
  name: string; servicesProvided: string; method: "carve_out" | "inclusive" | "vendor_only";
  criteriaRelied: string[]; csocs: { text: string; criteria: string[] }[];
  dataShared: string; location: string; reportObtained: string; notes: string;
};

export const VENDORS: Vend[] = [
  {
    name: "Amazon Web Services, Inc.",
    servicesProvided: "Compute, managed database, object storage and networking for the production platform in the us-east-1 region.",
    method: "carve_out",
    criteriaRelied: ["CC6.4", "CC6.5", "CC7.1", "A1.2"],
    csocs: [
      { text: "Restricting physical access to the data centres that host the production platform to authorised personnel.", criteria: ["CC6.4"] },
      { text: "Providing environmental protection, redundant power and cooling for the facilities that host the platform.", criteria: ["A1.2"] },
      { text: "Securely decommissioning storage media before it leaves the facility or is reissued.", criteria: ["CC6.5"] },
      { text: "Maintaining the separation between tenants of the shared virtualisation and managed database services.", criteria: ["CC7.1"] },
    ],
    dataShared: "All customer data held by the platform, encrypted at rest.",
    location: "United States",
    reportObtained: "SOC 2 Type 2, 2025-10-01 to 2026-09-30",
    notes: "",
  },
  {
    name: "Google Cloud Platform",
    servicesProvided: "Managed data warehouse holding de-identified usage and claim metrics used for the reporting features of the platform.",
    method: "carve_out",
    criteriaRelied: ["CC6.4", "CC6.5", "A1.2"],
    csocs: [
      { text: "Restricting physical access to the data centres that host the data warehouse to authorised personnel.", criteria: ["CC6.4"] },
      { text: "Providing environmental protection and redundant power for the facilities that host the data warehouse.", criteria: ["A1.2"] },
      { text: "Securely decommissioning storage media used by the data warehouse service.", criteria: ["CC6.5"] },
    ],
    dataShared: "Usage and claim metrics with direct identifiers removed before transfer.",
    location: "United States",
    reportObtained: "SOC 2 Type 2, 2025-07-01 to 2026-06-30",
    notes: "",
  },
  {
    name: "Google Workspace",
    servicesProvided: "Identity provider for all staff access, together with company email, documents and calendars.",
    method: "carve_out",
    criteriaRelied: ["CC6.1", "CC6.2", "CC6.3"],
    csocs: [
      { text: "Authenticating users and enforcing the multi-factor policy configured by Kettleford.", criteria: ["CC6.1"] },
      { text: "Applying group membership changes to downstream applications that rely on the single sign-on integration.", criteria: ["CC6.2", "CC6.3"] },
    ],
    dataShared: "Staff identity attributes, company mail and internal documents.",
    location: "United States",
    reportObtained: "SOC 2 Type 2, 2025-10-01 to 2026-09-30",
    notes: "",
  },
  {
    name: "Deccan Datacentres Private Limited",
    servicesProvided: "Colocation space, power, cooling and physical security for the Pune facility that runs batch reconciliation and the build farm.",
    method: "carve_out",
    criteriaRelied: ["CC6.4", "A1.2"],
    csocs: [
      { text: "Restricting physical entry to the data hall to personnel named on the access list Kettleford maintains.", criteria: ["CC6.4"] },
      { text: "Providing redundant power, cooling and fire suppression for the data hall, and testing them.", criteria: ["A1.2"] },
    ],
    dataShared: "No customer data is stored in the facility; the servers hold batch working files that are purged nightly.",
    location: "India",
    reportObtained: "ISO/IEC 27001 certificate, valid to 2027-03-31",
    notes: "",
  },
  {
    name: "GitHub, Inc.",
    servicesProvided: "Source code hosting, pull request review and the continuous integration pipeline.",
    method: "vendor_only",
    criteriaRelied: [],
    csocs: [],
    dataShared: "Application source code and deployment configuration. No customer data is stored in repositories.",
    location: "United States",
    reportObtained: "SOC 2 Type 2, 2025-07-01 to 2026-06-30",
    notes: "Not a subservice organisation. It holds no customer data and performs no part of the service the user entities receive; a failure of the service would delay engineering work without affecting the running platform.",
  },
  {
    name: "Datadog, Inc.",
    servicesProvided: "Collection of infrastructure metrics, application traces and alerting for the on-call rota.",
    method: "vendor_only",
    criteriaRelied: [],
    csocs: [],
    dataShared: "Operational telemetry only. Customer identifiers and claim contents are redacted before leaving the production environment.",
    location: "United States",
    reportObtained: "SOC 2 Type 2, 2025-07-01 to 2026-06-30",
    notes: "Not a subservice organisation. The redaction applied at source means no user entity data is handled, and the platform continues to serve requests when collection is unavailable.",
  },
];

export const CUECS = [
  { ref: "CUEC-01", text: "User entities are responsible for configuring their own single sign-on connection and for enforcing multi-factor authentication on the identity provider they use.", criteria: ["CC6.1"], relatedControlRefs: ["CTL-025"] },
  { ref: "CUEC-02", text: "User entities are responsible for granting their own personnel the least privilege appropriate to the role, using the permission sets the platform provides.", criteria: ["CC6.2"], relatedControlRefs: ["CTL-027"] },
  { ref: "CUEC-03", text: "User entities are responsible for removing access promptly when one of their users changes role or leaves their organisation.", criteria: ["CC6.3"], relatedControlRefs: ["CTL-028"] },
  { ref: "CUEC-04", text: "User entities are responsible for reviewing the access held by their own users at a frequency appropriate to their risk.", criteria: ["CC6.3"], relatedControlRefs: ["CTL-029"] },
  { ref: "CUEC-05", text: "User entities are responsible for protecting the API credentials issued to them and for rotating any credential they believe has been exposed.", criteria: ["CC6.1", "CC6.7"], relatedControlRefs: ["CTL-035"] },
  { ref: "CUEC-06", text: "User entities are responsible for the accuracy and completeness of the warranty and contract data they submit to the platform.", criteria: ["CC2.1"], relatedControlRefs: [] },
  { ref: "CUEC-07", text: "User entities are responsible for telling Kettleford without delay when they suspect a security incident affecting their use of the platform.", criteria: ["CC7.3"], relatedControlRefs: ["CTL-012"] },
  { ref: "CUEC-08", text: "User entities are responsible for determining whether the retention period offered by the platform meets their own legal obligations.", criteria: ["C1.1"], relatedControlRefs: ["CTL-057"] },
  { ref: "CUEC-09", text: "User entities are responsible for exporting any data they wish to keep before their contract ends.", criteria: ["C1.2"], relatedControlRefs: ["CTL-058"] },
];

export const INCIDENTS = [
  {
    occurredOn: "2026-05-18", detectedOn: "2026-05-18", resolvedOn: "2026-05-19",
    title: "Partial unavailability of the claims interface",
    description: "A change to the connection pool configuration exhausted available database connections during the morning peak, and the claims interface returned errors for part of the user base.",
    impact: "The claims interface was degraded for two hours and eleven minutes. No data was lost and no unauthorised access occurred.",
    severity: "medium", disclosedToUserEntities: true, discloseInDescription: true,
    correctiveActions: "The configuration was reverted within the hour. Connection pool limits were added to the load test suite, and a saturation alert was added to the on-call rota.",
    criteria: ["A1.1", "CC7.4"],
  },
];

export const CHANGES = [
  {
    occurredOn: "2026-03-02",
    title: "Reporting workloads moved to the managed data warehouse",
    description: "Reporting queries that had run against a replica of the production database were moved to the Google Cloud data warehouse, with direct identifiers removed before transfer.",
    impact: "Added a subservice organisation to the system boundary and removed reporting load from the production database.",
    significant: true, criteria: ["CC3.4", "CC9.2", "A1.1"],
  },
  {
    occurredOn: "2026-07-14",
    title: "Hardware security keys required for engineering access",
    description: "Multi-factor authentication for the engineering group was changed from one-time codes to hardware security keys enforced by the identity provider.",
    impact: "Strengthened authentication for the group holding production access.",
    significant: true, criteria: ["CC6.1"],
  },
  {
    occurredOn: "2026-09-30",
    title: "Batch reconciliation moved to the Pune facility",
    description: "Overnight reconciliation of warranty claims against manufacturer records was moved from cloud compute to the colocated servers in Pune to reduce cost.",
    impact: "Brought a company-operated facility into the system boundary, with the colocation provider relied on for physical security.",
    significant: true, criteria: ["CC3.4", "CC6.4"],
  },
];
