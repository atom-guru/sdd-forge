/** Narrative sections for the example description. Driven by scripts/example/index.ts. */

export const CONTENT: Record<string, string> = {

overview: `
Kettleford Systems, Inc. is a Delaware corporation with its registered office in Austin, Texas. It
was founded in 2019 and provides warranty and service-contract management software to manufacturers
of commercial equipment. The company operates through two legal entities. Kettleford Systems, Inc.
holds the customer contracts and employs the commercial teams in the United States. Kettleford
Software India Private Limited, a wholly owned subsidiary registered in Pune, employs the engineering,
quality assurance and support teams. Both entities are within the scope of this description, and
staff of both entities have access to the system described here.

At the end of the period the group employed fifty-five people. Eighteen were employed by the United
States entity in sales, customer success, finance and the executive team. Thirty-seven were employed
by the India entity in engineering, quality assurance, infrastructure and customer support. The
executive team consists of the Chief Executive, the Head of Engineering, the Head of Security, the
Head of People and the General Counsel. The Head of Security reports to the Chief Executive and holds
no engineering delivery responsibility, which keeps the assessment of a control separate from the
building of it.

The platform is offered as a multi-tenant service. Manufacturers and their service networks use it to
register equipment, administer warranty terms, adjudicate claims and reconcile settlement with their
service partners. Customers are typically mid-sized manufacturers in North America and Europe, and at
the end of the period the platform served one hundred and forty of them.

Management has chosen the carve-out method for the subservice organisations identified in this
description. The controls of those organisations are not included in the description, and the
complementary controls that management assumes they operate are stated so that readers can judge the
effect of leaving them out.
`,

services: `
The service is a single multi-tenant web application with a supporting application programming
interface. Each customer is a tenant, and tenant identity is carried on every record and enforced in
the data access layer rather than left to the author of an individual query.

Four capabilities make up the service.

Equipment registration records units of equipment by serial number, together with model data, the date
of sale, the selling dealer and the entitlement attached to the unit. Registrations arrive from the
customer as a bulk file, from the programming interface, or from a dealer using the web interface. The
platform validates serial number format against the pattern the customer configures and rejects a
duplicate registration for the same unit.

Contract administration holds the terms of warranty and extended service agreements. A contract record
carries its start and end dates, the components it covers, the labour rates it allows, the deductible
that applies and any mileage or hours limit. Customers configure these terms themselves. A change to
a contract term applies to claims submitted after the change; it does not alter claims already
adjudicated, and the history of each term is retained so that an adjudication can be explained later.

Claim adjudication accepts claims from the customer's service partners. A claim identifies the unit,
the fault, the work performed, the parts consumed and the amount sought. The platform checks the unit
is in contract on the date of failure, that the components claimed are covered, and that labour and
parts fall within the configured allowances. Claims that satisfy the terms are approved automatically.
Claims that fail a check, or that exceed a threshold the customer sets, are routed to a reviewer
employed by the customer. The platform applies the terms the customer has configured; it does not
exercise judgement about entitlement, and a claim the terms do not resolve always reaches a human.

Settlement reconciliation runs overnight. It compares adjudicated claims against the manufacturer's
own warranty records, groups approved amounts by service partner, and produces a settlement file.
The file is made available to the customer, which pays its service network through its own banking
arrangements. No money moves through the platform.

Supporting these capabilities are reporting, audit history and notification. Reporting draws on the
analytics environment and presents claim volumes, cost per unit and failure patterns by component.
Audit history records every change to a claim or a contract term with the identity of the user who
made it. Notifications tell a service partner that a claim has been approved or needs attention.

The service does not include the manufacture, distribution, sale or physical repair of equipment. It
does not hold funds and does not execute payment. It is not a system of record for the customer's
general ledger, and the settlement file is an input to the customer's own payment process rather than
an instruction to pay.

Support is provided from Pune during Indian business hours and from Austin during United States
business hours, which together cover the working day of most customers. Support staff reach customer
data through the same application the customer uses, under named accounts, and no shared support login
exists. A support engineer who needs to reproduce a problem does so in a test tenant holding
manufactured data, not in the customer's own tenant.
`,

commitments: `
The principal service commitments made to user entities are set out in the master subscription
agreement, the data processing addendum and the service level schedule attached to each contract.
They are summarised here; the contracts govern.

Availability. The platform is committed to monthly availability of 99.9 per cent, measured against the
claims and registration interfaces. Scheduled maintenance announced at least five business days in
advance is excluded from the measurement, as is unavailability caused by a user entity's own network
or by a failure of a service the user entity operates. Availability is measured from the load
balancer's health checks and from an external probe, and the lower figure is reported. Service credits
are the contractual remedy when the commitment is not met, and the customer claims them within thirty
days of the month in question.

Confidentiality. Customer data is treated as confidential. It is encrypted in transit and at rest. It
is not used to train models, it is not sold, and it is not disclosed to a third party except the
subservice organisations named in this description and where disclosure is required by law. Where a
legal demand is received, the customer is notified unless notification is itself prohibited. Customer
data is deleted within thirty days of contract termination and the deletion is confirmed in writing.

Security. Access to customer data is restricted to staff whose role requires it and is granted through
a single identity provider with multi-factor authentication. The platform is subject to an independent
penetration test once a year, and a summary is made available to customers under the confidentiality
terms of their agreement. Customers are notified of a confirmed breach of their data without undue
delay and in any event within seventy-two hours of confirmation.

Processing. Claims are adjudicated according to the contract terms the customer configures. The
platform applies those terms as configured. It does not determine entitlement independently, and a
claim the terms do not resolve is routed to the customer for a decision. Adjudication logic is applied
consistently across tenants; a change to that logic is released through the same change process as any
other change and is announced to customers when it alters an outcome.

Support. Support requests are acknowledged within one business day. A request that reports the
platform as unavailable is treated as an incident and follows the incident response plan rather than
the support queue.

Data residency. Production data is held in the United States. The customer is told this before
contracting, and the contract records it. The Pune facility holds no persistent customer data; the
working files produced during a batch run are purged when the run completes.

The system requirements that follow from these commitments are documented in the information security
policy set, the data handling standard and the operational runbooks. Together they set out the access
model, the encryption standards, the retention periods, the recovery objectives and the change process
by which the commitments are met. The controls listed in this description are the means by which
management meets them, and each commitment above is supported by at least one of those controls.
`,

boundaries: `
The system consists of the infrastructure, software, people, procedures and data used to deliver the
warranty and service-contract management service to user entities. It spans three environments and the
corporate services through which those environments are reached.

The production environment runs in the Amazon Web Services us-east-1 region and carries all customer
transactions. It holds the primary database, the application servers that serve the web interface and
the programming interface, the queue and its workers, the object storage used for claim attachments,
and the supporting network components. Every record a customer can see is held here.

The analytics environment runs in Google Cloud and holds a managed data warehouse. It receives usage
and claim metrics from which direct identifiers have been removed before transfer, and it serves the
reporting features of the platform. It holds no field by which an individual claimant or technician
could be identified.

The Pune environment occupies a cage in a colocation facility operated by a third party. It runs the
overnight settlement reconciliation batch and the build farm used by engineering. The servers are
owned, configured and administered by Kettleford; the facility, its power, its cooling and its
physical entry controls belong to the operator. The batch reads from the production database, writes
working files to local disk, produces the settlement file, and purges the working files when the run
completes. The facility therefore holds customer data only for the duration of a run, and holds none
between runs.

The boundary includes the corporate identity provider, because access to every production system is
granted through it and removed through it. It includes the source code repositories and the deployment
pipeline, because a change reaches production only through them and the approval recorded there is the
evidence that the change was reviewed. It includes the company laptops from which staff reach
production systems, because the controls on those laptops are part of what protects that access. It
includes the monitoring service to the extent of the telemetry it receives, which is redacted of
customer identifiers before it leaves production.

The boundary excludes the customers' own systems and the networks from which their users connect. It
excludes the equipment the customers manufacture and any telemetry those units produce, none of which
reaches this platform. It excludes the service partners who submit claims, who are the customers'
contractual counterparties and not users of Kettleford. It excludes the banking arrangements through
which settlement is paid. It excludes the corporate functions of the two entities that do not touch
the service, including payroll, financial accounting and the company's own sales systems, except where
a control over those functions is relied upon in this description, such as the joining and leaving
procedure operated by the people team.

Two boundary judgements are worth stating plainly. First, the colocation operator is treated as a
subservice organisation because physical security and environmental protection of the Pune facility
are relied upon and are performed by that operator rather than by Kettleford. Second, the source code
host and the monitoring service are treated as vendors rather than subservice organisations, because
neither holds customer data nor performs any part of the service the user entities receive; the
reasons are recorded in the subservice section of this description.
`,

infrastructure: `
Production runs on Amazon Web Services in the us-east-1 region, distributed across three availability
zones. The application runs as containers on a managed orchestration service behind an application
load balancer, which terminates TLS and distributes requests across the zones. Container instances are
replaced rather than patched in place; a new image is built, tested and rolled out, and the previous
instances are drained and destroyed.

Data is held in a managed relational database service running PostgreSQL, with a synchronous standby
in a second availability zone and automatic failover. Read traffic for the application is served by
the primary; reporting no longer runs against a replica, having moved to the analytics environment
during the period. Object storage holds claim attachments, is versioned, and is configured to block
public access. All storage is encrypted with AES-256 using keys held in the provider's key management
service, and key rotation is left to the provider's managed schedule.

The network is divided into public and private subnets across the three zones. Only the load balancer
and a bastion host are reachable from the internet. Application servers, workers and databases sit in
private subnets with no route from outside and reach the internet, where they must, through a network
address translation gateway. Security groups permit only the ports each tier requires. A web
application firewall sits in front of the public endpoint and blocks requests matching its managed
rule sets. Administrative access to servers is made through the bastion host, authenticated through
the identity provider, and the session is logged.

The analytics environment is a managed data warehouse in Google Cloud. It is reached by a service
account whose permission is limited to the datasets it serves. Data arrives through a scheduled export
from production that removes direct identifiers before transfer. No interactive user account has
standing access to the warehouse; analysts query it through the reporting feature of the platform.

The Pune environment is a cage within a colocation facility. It contains twelve rack-mounted servers
running the settlement reconciliation batch and the continuous integration build agents, together with
redundant top-of-rack switches, a firewall and an uninterruptible power supply. The cage is connected
to production over an encrypted site-to-site tunnel, and the batch authenticates to the production
database with a credential held in the secrets manager and rotated every quarter. Power, cooling, fire
suppression and physical entry control are provided by the colocation operator under contract. Entry
to the cage requires a named badge issued by the operator, and the list of badge holders is reconciled
with the operator every quarter.

Secrets are held in the cloud provider's secrets manager. No credential is held in source code or in
an environment file committed to a repository, and the pipeline injects secrets at deployment time.

Corporate endpoints are laptops running macOS for the commercial teams and a mixture of macOS and
Linux for engineering. All are enrolled in a mobile device management service that enforces full-disk
encryption, screen lock, an endpoint protection agent and an approved software catalogue. A laptop
that falls out of compliance loses access to the identity provider until it is remediated, which in
turn withdraws its access to production systems.
`,

software: `
The application is written in TypeScript and runs on Node.js. The web interface is a server-rendered
application; the programming interface is a separate service sharing the same data access layer and
authorisation model. Both are packaged as container images.

Data is held in PostgreSQL. Tenant separation is enforced in the data access layer: every query
carries the tenant identifier taken from the authenticated session, and the layer refuses a query that
does not. Background work, including claim adjudication and notification delivery, runs on a queue
with its own workers.

Infrastructure is described in Terraform held in the same repository as the application. Changes to
infrastructure reach production through the pipeline that applies that description, and manual
alteration of production infrastructure is not permitted.

Source code is held in GitHub. Every change is raised as a pull request and requires the approval of
an engineer other than its author. The continuous integration pipeline runs unit tests, integration
tests, dependency scanning and static analysis, and a deployment cannot proceed unless they pass.
Container images are scanned for known vulnerabilities weekly, and findings are tracked against the
remediation standard.

Operational visibility is provided by a monitoring service that collects infrastructure metrics,
application traces and log data. Customer identifiers and claim contents are redacted before telemetry
leaves the production environment. Audit logs are written to a separate store that engineers cannot
alter, and the store is checked for gaps every month.
`,

people: `
Fifty-five people were employed across the two entities at the end of the period. Responsibilities
relevant to the system are divided as follows.

The Chief Executive owns the security and availability objectives and approves the business continuity
plan. The Head of Security owns the policy set, the risk register and the incident response plan, and
reports to the board each quarter. The Head of Engineering owns the platform, the deployment pipeline
and the production environment. The Head of IT owns corporate endpoints and the Pune facility. The
Head of People owns joining and leaving procedures and the training programme. The General Counsel
owns the customer agreements and the data processing addendum.

Engineering consists of twenty-two engineers in Pune organised into four teams, each with a lead.
Quality assurance has six staff. Infrastructure and support have nine between them. In the United
States, sales and customer success account for fourteen people, with the remainder in finance and the
executive team.

Access to the production environment is limited to the infrastructure team and the engineering team
leads, which was eleven people at the end of the period. Support staff reach customer data only
through the application, under their own named accounts.

Every joiner completes background screening appropriate to the role and the country before any system
access is granted, accepts the code of conduct in writing, and completes security awareness training.
Training is repeated every year and completion is tracked to the individual. Leavers have their
identity provider account disabled on their last working day, which withdraws access to every
downstream system at once.
`,

procedures: `
The procedures that govern the system are documented in the policy set and in operational runbooks
held on the internal wiki. The policy set is reviewed and approved by management every year, and any
change to it is announced to all staff through the company channel.

Access management. Access is requested in the ticket system and granted only after the system owner
has approved it. All access is granted through membership of a group in the identity provider; local
accounts on production systems are not permitted. The system owner reviews the access held in
production systems and repositories every quarter, and removals are evidenced in the ticket.

Change management. Application changes are raised as pull requests, reviewed by someone other than
the author, and merged only when the pipeline has passed. Infrastructure changes follow the same path
through the Terraform description. Database schema changes are applied by versioned migrations run by
the pipeline. Emergency changes follow the same review path but may be approved after the fact, with
the reason recorded on the ticket within one business day.

Incident management. Alerts are triaged against documented severity definitions. An incident is
assigned an owner, a communication duty and an escalation path by the incident response plan. An
incident is closed only after a written review identifying cause and corrective actions has been
accepted by the Head of Security. The plan is exercised with a tabletop scenario every year.

Risk management. A documented risk assessment covering the platform and its supporting services is
completed every year. Each risk carries an owner, a rating, a treatment decision and a review date,
and the register is reviewed every quarter.

Vendor management. Suppliers that handle customer data are assessed for security before contracting.
Assurance reports for the subservice organisations are obtained and reviewed every year, and
exceptions found in them are recorded in the risk register.
`,

data: `
The data the system processes falls into five groups, each with a stated owner and handling rule in
the data handling standard.

Equipment and entitlement data identifies units of equipment by serial number and records the warranty
or service contract attached to each. It carries model data, the date of sale and the selling dealer.
It is supplied by the customer as a bulk file or created through the programming interface. It is
retained for the life of the contract and for the period the customer configures thereafter.

Contract data records the terms of each warranty or service agreement: what is covered, for how long,
with what limits and what deductible. It is configured by the customer. Previous versions of each term
are retained so that an adjudication made under an earlier version can be explained later.

Claim data records a fault, the diagnosis, the work performed, the parts consumed and the amount
sought. It is submitted by the customer's service partners. A claim may carry free-text notes written
by a technician and photographs taken at the point of repair. Because a technician may write anything
in a free-text field, claim data is treated as confidential in full rather than field by field, and
the data handling standard instructs customers not to place special category data in those fields.

Settlement data records the outcome of adjudication and the amounts due to each service partner. It is
produced by the overnight batch and returned to the customer as a file. It is retained for seven years
by default because customers use it to support their own warranty accruals, and the period is
configurable.

Account data identifies the individual users of each customer: name, business email address, the
permissions they hold and the record of their sign-ins. It is held for authentication, authorisation
and audit history.

What the platform does not hold is as important as what it does. It holds no payment card data, no
bank account numbers and no government identifiers. It is not intended to hold personal data beyond
the business contact details of users and whatever a technician records in a free-text note. It does
not receive telemetry from the equipment itself.

Classification and handling. Customer data is classified as confidential in the data handling
standard, which states the environments in which each group may be stored and the roles that may reach
it. Equipment, contract, claim and settlement data are held in production. Metrics derived from claim
and equipment data are held in the analytics environment with direct identifiers removed. Working
copies of claim and settlement data exist in the Pune environment for the duration of a batch run.
No customer data is held on a laptop, and the standard prohibits extracting it to one.

Protection. Customer data is encrypted in transit with TLS 1.2 or above and at rest with AES-256 in
every environment. Production backups are taken daily, encrypted, and replicated to a second region.
Telemetry sent to the monitoring service is redacted of customer identifiers and claim contents before
it leaves the production environment.

Retention and disposal. Data is retained for the term of the contract and for the configured period
thereafter. On termination, customer data is deleted within thirty days and the deletion is confirmed
to the customer in writing. Backups age out on their own schedule, which is stated in the data
handling standard so that a customer can judge when the last copy disappears. Decommissioned disks
from the Pune environment are destroyed by a certified disposal contractor and certificates of
destruction are retained. Media in the cloud environments is decommissioned by the subservice
organisations, which is stated as a complementary control in this description.
`,

control_environment: `
Management has established a control environment intended to support the commitments described above.

Tone and conduct. The code of conduct is accepted in writing by every employee and contractor on
joining and again each year. It covers acceptable use, confidentiality, conflicts of interest and the
duty to report a suspected security incident.

Governance. The board meets quarterly and receives a written security and availability report from the
Head of Security at each meeting. The report covers open high-rated risks, incidents, the status of
corrective actions and the results of any testing performed since the last meeting. Deficiencies rated
high are reported to the Chief Executive when they are identified, rather than held for the meeting.

Structure and responsibility. An organisation chart naming the owner of each security responsibility
is reviewed and republished every year. Job descriptions for engineering and support roles state the
security responsibilities belonging to the role. The separation of the Head of Security from
engineering delivery is deliberate and is recorded in that chart.

Competence. Background screening appropriate to the role and country is completed before system
access is granted. Security awareness training is assigned on joining and repeated every year.
Engineers additionally complete secure development training covering the vulnerability classes most
relevant to the platform.

Accountability. Performance reviews include adherence to security responsibilities. Failures are
handled under the disciplinary procedure, which is documented and applies to both entities.
`,

risk_assessment: `
Management performs a documented risk assessment covering the platform and its supporting services
every year, led by the Head of Security and approved by the Chief Executive.

The assessment begins from the security, availability and confidentiality objectives set for the year.
It identifies threats to those objectives across the three environments, the staff who operate them,
the suppliers relied upon and the obligations the contracts create. Each risk is rated for likelihood
and impact on a documented scale, assigned an owner, and given a treatment decision of accept, reduce,
transfer or avoid. Risks that are reduced carry a named control or a remediation item with a due date.

The register is reviewed every quarter. That review considers whether changes to infrastructure, to
third parties or to the regulatory position have altered the ratings, and whether treatments have been
completed. Three changes during the period were assessed in this way and are described in the section
on significant changes.

Fraud risk is considered explicitly within the annual assessment. The scenarios examined include
misuse of privileged access by an administrator, manipulation of claim data to generate settlement to
a service partner, and the diversion of settlement files. The controls relied on against these
scenarios are the separation of duties in the deployment pipeline, the immutability of the audit log
store and the quarterly access review.

Risks arising from the use of subservice organisations are assessed as part of the same exercise,
informed by the assurance reports obtained for each of them. Where a report contains an exception
relevant to the platform, the exception is recorded in the register with a treatment decision.
`,

info_comm: `
Internal communication. Security policies are published on the internal wiki and every change is
announced to all staff through the company channel. Security awareness training is assigned on joining
and repeated every year. The on-call rota, the escalation path and the incident response plan are held
in the same place and are reachable by every engineer. The board receives its written security and
availability report each quarter.

Quality of information. Production systems write audit logs to a central store that engineers cannot
alter, and the store is checked for gaps every month. Monitoring agents collect infrastructure metrics
and application traces, and alerts are raised to an on-call engineer at any hour. The information
management relies on to judge whether controls are operating comes from these sources rather than from
assertions made by their owners.

External communication. The master subscription agreement and the data processing addendum set out the
security commitments made to user entities, and both are available to customers on request. A public
status page reports availability incidents affecting the platform and customers may subscribe to its
notifications. A published security contact address routes reports from customers and security
researchers to the security team within one business day.

Incident communication. When an incident affects a customer's data or its use of the platform, the
customer is notified in accordance with the contract. A confirmed breach of customer data is notified
within seventy-two hours of confirmation. The incident response plan assigns the duty to communicate
to a named role so that it does not depend on who is available.
`,

monitoring: `
Management monitors the system through continuous automated monitoring and through periodic evaluation.

Continuous monitoring. Monitoring agents raise alerts for availability, error rate and security events
to an on-call engineer at any hour. Alerts are triaged against documented severity definitions and the
decision is recorded on the ticket. Container images and operating systems are scanned for known
vulnerabilities every week, and findings are tracked to closure against the remediation standard.
Configuration drift from the hardened baseline is reported by the configuration management tool.

Periodic evaluation. An independent penetration test of the platform is carried out by an external
firm once a year. Internal control self-assessments covering access, change and backup controls are
performed every six months. A restore from backup into an isolated environment is tested every six
months and the result is documented. The incident response plan is exercised with a tabletop scenario
every year.

Deficiencies. Findings from tests and self-assessments are logged with an owner and a due date, and
open items are reviewed every month by the Head of Security. Deficiencies rated high are reported to
the Chief Executive and recorded in the next board security report. Control owners confirm each year
that the controls they own remain appropriate for the risks they address.

Subservice organisations. Assurance reports for the subservice organisations are obtained and reviewed
every year. The review considers the scope of the report, the period it covers, the opinion given, any
exceptions noted and whether the complementary controls stated in this description are supported by it.
`,

availability_detail: `
Capacity. Capacity and saturation metrics for compute, database connections, queue depth and storage
are reviewed against growth forecasts every month, and scaling decisions are recorded. Application
containers scale horizontally against request volume. The database is scaled by planned change rather
than automatically, which is why the monthly review exists.

Redundancy. The production environment runs across three availability zones. Application containers
are distributed across them and the load balancer removes an unhealthy target from service. The
primary database has a synchronous standby in a second availability zone with automatic failover.
Object storage is replicated by the provider across zones within the region.

Backup. Production databases are backed up daily, and backups are replicated to a second Amazon Web
Services region. Backups are encrypted with AES-256. Object storage holding claim attachments is
versioned, and deletion of a version requires an administrative action that is logged.

Recovery objectives. The recovery time objective for the production platform is four hours and the
recovery point objective is one hour. These objectives are stated in the business continuity plan and
are the basis on which the backup and replication arrangements were designed.

Testing. A restore from backup into an isolated environment is tested every six months and the result
is documented, including the time taken and any difficulty encountered. The business continuity plan,
which covers loss of the Amazon Web Services region and loss of the Pune facility, is reviewed every
year.

The Pune environment. The settlement reconciliation batch runs in the Pune facility. The batch is
restartable and its working files are reproducible from the production database, so loss of the
facility delays settlement files rather than losing data. Power, cooling and fire suppression are
provided under the colocation agreement and tested by the operator.
`,

confidentiality_detail: `
Identification. Customer data is classified as confidential in the data handling standard. The standard
names the categories of data the platform holds, states the environments in which each may be stored,
and identifies the roles that may reach it. Claim data, which may carry free-text notes written by a
technician, is treated as confidential in full rather than field by field.

Protection in use. Access to customer data is restricted to staff whose role requires it, granted
through groups in the identity provider, and reviewed by the system owner every quarter. Support staff
reach customer data only through the application under named accounts. Production database access is
limited to the infrastructure team and the engineering team leads, and is made through the bastion host
with the session logged.

Protection in transit and at rest. Customer data is encrypted in transit with TLS 1.2 or above and at
rest with AES-256 in every environment. Telemetry is redacted of customer identifiers and claim
contents before it leaves the production environment. Metrics sent to the analytics environment have
direct identifiers removed before transfer, so the warehouse holds no data that identifies an
individual or a claimant.

Retention. Customer data is retained for the term of the contract. The retention period available to
customers is described in the data handling standard, and user entities are responsible for deciding
whether it meets their own legal obligations.

Disposal. Customer data is deleted within thirty days of contract termination and the deletion is
confirmed to the customer in writing. Decommissioned disks from the Pune environment are destroyed by
a certified disposal contractor and certificates of destruction are retained. Media in the cloud
environments is decommissioned by the subservice organisations, which is a complementary control
stated in this description.
`,

assertion: `
We have prepared the accompanying description of the warranty and service-contract management system
of Kettleford Systems, Inc. throughout the period 1 January 2026 to 31 December 2026, based on the
criteria for a description of a service organisation's system set out in DC section 200.

The description is intended to provide report users with information about the system that may be
useful when assessing the risks arising from interactions with our system, particularly information
about system controls that we have designed, implemented and operated to provide reasonable assurance
that our service commitments and system requirements were achieved based on the trust services
criteria relevant to security, availability and confidentiality.

We confirm, to the best of our knowledge and belief, that:

The description presents the system that was designed and implemented throughout the period in
accordance with the description criteria.

The controls stated in the description were suitably designed throughout the period to provide
reasonable assurance that our service commitments and system requirements would be achieved based on
the applicable trust services criteria, if the controls operated as described, and if the subservice
organisations and user entities applied the complementary controls assumed in the design of our
controls.

The controls stated in the description operated effectively throughout the period to provide reasonable
assurance that our service commitments and system requirements were achieved based on the applicable
trust services criteria.

We have used the carve-out method for the subservice organisations identified in the description. The
description presents the types of complementary subservice organisation controls assumed in the design
of our controls, and it does not include the controls of those organisations themselves.

The description also presents the complementary user entity controls assumed in the design of our
controls.

Signed on behalf of the management of Kettleford Systems, Inc.
`,
};
