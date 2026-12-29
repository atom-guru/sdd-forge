# SDD Forge

Open-source tooling for writing the **system description** in a SOC 2 report — the
document that answers the AICPA's description criteria (DC section 200), signed by
management and read by every customer who asks for your report.

It is for the company being audited, not the audit firm.

Most companies write this document once a year, in Word, from last year's copy, with
three people guessing at each other's sections. Then the auditor sends back forty
comments, most of which are the same five problems: the description says quarterly
where the control matrix says annually, the policy says ninety days where the
description says thirty, a cloud provider is carved out with nothing said about what
it is assumed to be doing, and a criterion has no control against it at all.

Those are mechanical problems. This finds them.

```bash
git clone <your fork>
cd sdd-forge
cp .env.example .env          # fill in DATABASE_URL and SESSION_SECRET
npm install
npm run db:migrate
npm run seed                  # optional: a worked example, wrong on purpose
npm run dev                   # http://localhost:3100
```

Without a mail server configured, sign-in links are printed to the terminal, so you
can be inside the app in about a minute.

---

## What it does

### Scoping that fits the company

You pick what kind of business this is — multi-tenant SaaS, payments, healthcare,
infrastructure, marketplace, AI/ML, data processing, managed services, hardware, or
professional services — and the outline arrives already weighted. An infrastructure
platform gets depth on boundaries and user entity controls, because its customers
will lift those straight into their own reports. A staffing business gets depth on
people and procedures, because that is where its boundary actually runs.

Each profile also carries the vendors that kind of company usually depends on and the
user entity controls it usually relies on, offered as suggestions you confirm or
delete. Nothing suggested reaches the document on its own.

### Emphasis you control

Every section is set to **Deep**, **Standard**, **Light** or **Not included**. That
choice sets the target length, how hard the completeness checks push, and how much
the guidance asks of you. Somewhere in the document you are going to be thin — the
tool's position is that you should choose where, deliberately, rather than discover it
in a review comment.

### Contributors who see only their part

Invite the engineer who knows how backups actually work and scope the invitation to
three sections. They get a link, no password, and a page with the questions that
section has to answer. They never see the HR narrative. Roles run owner, admin,
editor, reviewer, contributor and auditor — and an auditor, given read access, can
comment on the draft without being able to change a word of it.

### Versions with a hash, and sign-offs against that hash

A version freezes the whole document and hashes it. A sign-off records the stage
(preparer, reviewer, approver, management), the exact statement the signer agreed to,
their name, title, time and address — and the hash as it was at that moment. If the
document later changes, the sign-off page says so, rather than quietly implying
somebody approved text they never saw.

Any two versions can be shown as a redline.

### Checks, and what they actually find

39 rules read the description against your control matrix, your registers, your
policies, the assertion, last year's description, and itself — plus your own website when
the public-footprint feature is switched on. Each finding quotes both
halves, so you can judge it in seconds and go straight to the place that needs
editing.

| What it looks at | Examples |
|---|---|
| **Coverage** | An applicable criterion with no control and no stated reason. A criterion excluded without a reason. A control mapped to a category outside this report. |
| **Contradictions** | Frequencies that disagree between the description and the matrix or a policy. Retention, password and recovery numbers that differ. Sentences about the same subject where one is a negative. |
| **Scope** | The legal entity name missing from the document. A Type 1 report using period language. Carve-out claimed in one place and inclusive in another. An assertion whose dates do not match the period. |
| **Registers** | A carved-out provider with no complementary controls. A provider named in the text but missing from the register. A user entity control written as a liability disclaimer. |
| **The period** | An empty incidents section. An incident or change dated outside the period. A change marked significant that never made it into the text. |
| **Language** | "Ensure", "guarantee", "100% secure", "at all times", "world-class", "will implement", "regularly", "as appropriate". |
| **Before it leaves the building** | Internal IP addresses, internal hostnames, things shaped like API keys, a password written out. |
| **Completeness** | Empty sections, sections far shorter than their emphasis, `TODO`, `TBD`, `[insert company name]`. |
| **Your public pages** | A published commitment the description contradicts or omits. A subprocessor you publish but never registered. A status-page incident missing from the log. Other frameworks you claim publicly. |

Triage sticks. Dismiss a finding with a reason and re-running will not resurrect it.
Anything a rule stops reporting is closed as fixed rather than deleted, so the record
of what was once wrong survives.

### What you have already published

> **Off by default.** This reads pages from domains a tenant types in, which needs
> domain-ownership verification before it is safe on a shared host — otherwise one
> tenant can point your servers at a site they do not own, and the requests carry your
> address. Set `FEATURE_PUBLIC_FOOTPRINT=true` to turn it on where the people using the
> installation are colleagues.

Your trust page, security page, privacy notice, subprocessor list, SLA and status page are promises you have
already made. Customers read them. So does your service auditor. Nothing checks them against the description,
and they drift apart within a year.

Give it your domain and it reads them — the well-known addresses first (`/security`, `/privacy`,
`/subprocessors`, `/sla` and about thirty others), then whatever your footer links to. Out of each page it
pulls the statements somebody could hold you to: availability figures, notification windows, retention
periods, encryption standards, certifications, named subprocessors, regions. Then the checks compare each one
against what you have written.

That produces findings nothing else will:

- your trust page promises 99.99% and the description says 99.9%
- your published subprocessor list names a vendor the register has never heard of — one click puts it there
- a carved-out provider your customers cannot see on the public list, which under most data processing
  agreements is a notifiable change
- your status page shows an outage inside the report period that the incident log does not have
- a commitment you publish that the description never mentions at all, which DC 200 asks for by name

It reads only the domains you list, one page at a time with a pause between them, and honours robots.txt. It
resolves every hostname first and refuses anything inside a private network, then connects to the address it
checked — so a page that redirects to a cloud metadata endpoint gets nowhere. It only reads: no form is
filled, nothing is submitted, no page is changed. `npm run check:fetch-guard` asserts all of that in a second,
without a database.

With an Anthropic key there is a second pass that searches the web the way a person would. It finds pages that
are not at the usual addresses, and it can read a site that renders in the browser — which the direct scan
cannot. By default it stays on your own domains; you can let it look wider for status pages and trust portals
published elsewhere.

### Sections built from data, not retyped

The subservice section, the complementary controls, the user entity controls, the
incidents, the changes and the criteria-not-addressed table are all generated from
their registers. The register and the prose cannot drift apart, because the prose is
the register.

### Word out, and everything else in

Export to Word with a title page, headings and real tables, or to Markdown. Import
your control matrix from .xlsx or .csv — the columns are guessed and shown to you
before a single row is written. Upload policies, last year's description and the
assertion as .docx, .pdf, .md or .txt.

---

## AI is optional, and it is the second pass

Everything above works with no API key and no network call. Rules are deterministic
and explainable, which matters because a finding nobody can check is a finding
everybody learns to ignore.

With an Anthropic key — set per server or per tenant — two more things become
available:

- **A contradiction pass** that notices two passages meaning opposite things without
  sharing vocabulary. Every finding it raises is labelled as AI-found and quotes both
  sides.
- **Drafting from notes.** A contributor writes bullet points; a section comes back in
  the house style, with anything missing listed as *still needed* rather than invented.

Uploaded text is fenced and identified to the model as data, not instruction.

---

## Running it on AWS

The app is one container. **[DEPLOY.md](DEPLOY.md)** is a Lightsail runbook that comes to
about $25 a month — a container service, a managed PostgreSQL instance, a bucket and SES —
with a script that builds, pushes and deploys in one command.

ECS Fargate or App Runner work identically from the application's side: build the
`Dockerfile`, point `DATABASE_URL` at RDS, run `npm run db:migrate`, set `S3_BUCKET`. They
cost more and give you IAM roles and a secret store in exchange.

`docker compose up` runs the whole thing locally, database included.

### Who can get in

`SIGNUP_MODE` is `open` by default, which is right when you are the only one who can reach
the server and wrong the moment it has a public address.

`invite_only` allows existing users, anyone holding an unexpired invitation, and the
domains in `ALLOWED_SIGNUP_DOMAINS`. `business_email` allows all of those plus anyone at a
company domain, turning away consumer mailboxes and throwaway services — while letting
through the many companies that run Microsoft 365 or Google Workspace on their own domain,
who look like any other company and should.

An invitation always outranks the rule: if you deliberately invite a consultant using a
personal address, they get in. `npm run check:signup-rules` asserts the whole table.

None of that matters if the sign-in link never reaches the person it names. Without
`SMTP_HOST` the link goes to the server log, and on a development build it is also printed
on the login page so you can get in before configuring mail. A production build refuses:
anyone can type anyone's address into that form, so a page that prints the link lets a
stranger sign in as any address, including one that already has an account.
`SDD_PRINT_LOGIN_LINKS=true` asks for the development behaviour in production, and is
worth setting only on a host nobody else can reach. `npm run check:login-link-exposure`
asserts the cases.

Mail that is configured correctly can still be refused, and the reason is usually the
greeting. An SMTP conversation opens with `EHLO <name>`, and in a container the only name
the machine has is its id — which nodemailer discards as not fully qualified, sending the
literal `[127.0.0.1]`. Google's relay turns that away about one time in five, before
reading anything else, so every setting you check afterwards is correct. This installation
chooses the name instead: your hostname when it is a real one, otherwise the domain of
`MAIL_FROM`, and `SMTP_EHLO_NAME` when your relay wants something specific.
`npm run check:ehlo-name` asserts the choices.

A relay can also refuse a message it would accept a moment later, and a sign-in link is a
bad thing to lose to a bad second. A `4xx` is tried again, twice, with a pause of under
two seconds in all, because somebody is watching the button while it happens; a `5xx` —
the recipient, the sender, the credentials, the content — is not tried again at all. When
every attempt fails the link still goes to the server log, which is where it always went.
`npm run check:mail-retry` asserts both halves against a mail server written to refuse.

On a shared installation, `OPERATOR_EMAILS` names whoever runs it. They get a screen that
invites a whole organisation — not a colleague onto an existing description, but a company
that has nothing yet — and sets how many system descriptions it may hold. One per report
period is the usual shape, and the limit is raised later on the same screen rather than
being frozen when the invitation was sent. Operators are read from the environment and
nowhere else, so the role cannot be granted from inside the application.

### Multi-tenancy

Every row that belongs to a customer carries `org_id`, it is not nullable, and
`src/lib/tenant.ts` is the only place that supplies it. Pages and actions start by
calling `requireOrg` or `requireProject`, which return the organisation and project
already checked against the caller's membership — so no route has to remember to add
a `where` clause. A non-member gets a 404, not a 403, because the difference tells
them something.

---

## A deliberate limitation

The AICPA's trust services criteria and the DC 200 description criteria are
copyrighted. This repository ships the **identifiers** — CC6.1, A1.2, DC7 — and short
labels written for this project. It does not reproduce the criteria text, and nothing
here is a substitute for the published standards or for your service auditor's
judgement. An organisation holding a licensed copy can paste the official wording into
its own tenant.

The tool says "this phrase appears in both places and they disagree". It never says
"this description is adequate". That judgement is not available to a piece of
software.

---

## Layout

```
src/db/schema.ts          every table, all tenant-scoped
src/lib/tenant.ts         the only door into tenant data
src/lib/criteria.ts       criterion identifiers and our own labels
src/lib/profiles.ts       company types, the outline, per-section guidance
src/lib/checks/           the rules, the runner, and the text work they lean on
src/lib/assemble.ts       registers to prose, snapshots, hashing
src/lib/parse/            spreadsheets and documents in
src/lib/public/           reading the company's own public pages, carefully
src/lib/export/docx.ts    Word out
src/app/                  the screens
scripts/seed.ts           a worked example that is wrong on purpose
scripts/check-fetch-guard.ts   asserts which addresses the fetcher refuses
scripts/check-signup-rules.ts  asserts who may ask for a sign-in link
```

## Licence

Apache-2.0.
