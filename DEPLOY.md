# Deploying on AWS Lightsail

One container, one managed database, one bucket. About **$25 a month**, and the whole
thing is four commands once the accounts exist.

| | Monthly |
|---|---|
| Lightsail container service, `micro`, 1 node | ~$10 |
| Lightsail managed PostgreSQL, `micro` | ~$15 |
| S3 for uploads + SES for email | under $1 at this size |

Lightsail was chosen for cost and simplicity. Two things it does not do, which shape the
steps below: **a container has no persistent disk**, so uploads must go to S3 or they
disappear on the next deployment; and **a container cannot assume an IAM role**, so S3 and
SES need the access keys of a narrowly-scoped user.

---

## 1. The database

```bash
aws lightsail get-relational-database-blueprints --query 'blueprints[?engine==`postgres`].[blueprintId,engineVersionDescription]' --output table
```

Pick the newest PostgreSQL blueprint from that list, then:

```bash
aws lightsail create-relational-database \
  --relational-database-name sdd-db \
  --availability-zone us-east-1a \
  --relational-database-blueprint-id <blueprint-id-from-above> \
  --relational-database-bundle-id micro_2_0 \
  --master-database-name sdd \
  --master-username sdd \
  --master-user-password '<a long random password>'
```

It takes a few minutes. When it is ready, get the endpoint:

```bash
aws lightsail get-relational-database --relational-database-name sdd-db \
  --query 'relationalDatabase.masterEndpoint'
```

Turn on automatic backups in the Lightsail console and pick a retention window. A system
description is a year of several people's work.

## 2. The bucket and the user

```bash
aws s3 mb s3://your-sdd-uploads
aws s3api put-public-access-block --bucket your-sdd-uploads \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

Then create an IAM user with `deploy/lightsail/iam-policy.json` and nothing else — edit the
bucket name in it first — and keep its access key for the environment file. These are the
only long-lived credentials in the system; rotate them on a schedule.

## 3. Email

Verify your sending domain in SES, add the DKIM records it gives you, and **request
production access** — a sandboxed account can only send to addresses you have verified,
which means invitations silently fail for everyone else. Create SMTP credentials, not API
keys; the application speaks SMTP.

## 4. The container service

```bash
aws lightsail create-container-service --service-name sdd-forge --power micro --scale 1
```

Copy the environment file and fill it in:

```bash
cp deploy/lightsail/env.production.example deploy/lightsail/.env.production
```

Two values people get wrong. `APP_URL` must be the address people actually use — sign-in
and invitation links are built from it, and a wrong value produces links that go nowhere.
Leave `ANTHROPIC_API_KEY` blank: each organisation adds its own key in Settings, so nobody
else's AI usage lands on your bill.

## 5. Migrate, then deploy

Make the database publicly reachable for a moment, run the migrations from your own
machine, and close it again:

```bash
aws lightsail update-relational-database --relational-database-name sdd-db --publicly-accessible
DATABASE_URL='postgres://sdd:PASSWORD@<endpoint>:5432/sdd' npm run db:migrate
aws lightsail update-relational-database --relational-database-name sdd-db --no-publicly-accessible
```

Then:

```bash
./deploy/lightsail/deploy.sh
```

It builds for `linux/amd64` — without that flag an image built on an Apple Silicon Mac
deploys cleanly and then fails to start with no useful message — pushes it, renders the
container definition from your environment file, and starts the deployment. Five minutes.

```bash
aws lightsail get-container-services --service-name sdd-forge \
  --query 'containerServices[0].{state:state,url:url}'
```

## 6. First sign-in

Open the URL it prints and sign in with an address at a domain in
`ALLOWED_SIGNUP_DOMAINS`.

`SIGNUP_MODE` decides who else can follow you in:

| Mode | Who gets in |
|---|---|
| `invite_only` | Existing users, anyone holding an unexpired invitation, and `ALLOWED_SIGNUP_DOMAINS`. Nobody else. |
| `business_email` | The above, plus anyone at a company domain. Consumer mailboxes — Gmail, consumer Outlook and Hotmail, iCloud, Proton, ISP addresses — and throwaway services are turned away. |
| `open` | Anyone with an email address. Right for a laptop, wrong for a public address. |

`business_email` is **not** invite-only: any company in the world can sign up and create
an organisation. That is usually what you want once there is demand, but it means
strangers' system descriptions live on your server, so read the processor note below
before you choose it. Starting at `invite_only` and changing one variable later costs
nothing.

Two things it does not do. It does not stop somebody registering a domain for a few
pounds and signing up with that — it raises the bar, it does not close the door. And it
blocks only consumer-branded domains: the very many companies running Microsoft 365 or
Google Workspace on their own domain are indistinguishable from any other company and get
in, which is correct. `npm run check:signup-rules` asserts both directions.

## 7. Inviting the first organisation

Put your own address in `OPERATOR_EMAILS` and an **Operator** link appears in the header.
That screen does two things nothing else can:

- **Invite an organisation.** The other invitations in this tool add a colleague to a
  description that already exists. This one brings a company that has nothing yet: they
  get a link, they create their own organisation, and they never see yours.
- **Decide how many descriptions they get.** A description is one report period, so one
  or two is usually right. When somebody rolls into a new year and needs another, raise
  it on the same screen — the limit is on the organisation, not frozen at invite time.

Leaving the number blank means no limit.

Operators are read from the environment and nowhere else. There is no code that writes
`OPERATOR_EMAILS`, so nobody can grant it to themselves through the interface — which is
the property you want from the account that can see every organisation on the box.

## 8. A custom domain

Set `APP_DOMAIN` in `.env.production`, then:

```bash
./deploy/lightsail/domain.sh
```

It requests the certificate and prints the DNS record that validates it. Add that record,
run the script again, and it attaches the certificate and prints the CNAME to point at the
service. Run it as many times as you like — it picks up where it left off.

Then set `APP_URL=https://<your domain>` and deploy again. Sign-in and invitation links
are built from `APP_URL`, so until you change it they keep pointing at the Lightsail
address.

A note on the two domains, because they are easy to conflate:

| | What it is |
|---|---|
| `APP_DOMAIN` / `APP_URL` | Where the application lives |
| `ALLOWED_SIGNUP_DOMAINS` | Where your people's **email** lives |
| SES verified domain | Where invitation email is **sent from** |

They do not have to match, and often do not. What matters is that each one is right.

---

## Updating

```bash
git pull
npm run db:migrate     # only when drizzle/ has something new
./deploy/lightsail/deploy.sh
```

Lightsail keeps the previous deployment running until the new one passes its health check,
and rolls back if it does not. Read `aws lightsail get-container-log --service-name
sdd-forge --container-name app` when it does.

## What to watch

- **Secrets are visible in the Lightsail console.** A container deployment carries its
  environment in plain text; anyone with account access can read `DATABASE_URL` and
  `SESSION_SECRET`. Keep the account's own access tight, and treat `.env.production` as a
  secret file — it is gitignored for that reason. If this becomes unacceptable, ECS with
  Secrets Manager is the upgrade path, at roughly twice the cost.
- **One node means one point of failure.** `--scale 2` doubles the container cost and
  removes it. Nothing in the application holds state in memory, so it scales sideways
  without changes.
- **Changing `SESSION_SECRET` signs everybody out.** That is how you end every session in
  a hurry if a laptop goes missing.
- **Reading public pages is off.** `FEATURE_PUBLIC_FOOTPRINT` is unset, so the Public
  footprint tab does not appear and its actions refuse. Leave it that way until domains
  are verified — otherwise one tenant can point the scanner at a site they do not own, and
  the requests carry your address.
- **On `business_email`, you become a data processor.** Strangers' security policies and
  unpublished system descriptions on your infrastructure means a privacy policy, terms,
  a route to deletion, and somebody who notices when a customer asks for their data back.
  `invite_only` keeps the list of whose data you hold to people you chose, which is a much
  smaller promise to keep. You can start there and change one variable later.
- **Set a billing alarm.** AWS Budgets, a threshold you would notice. It costs nothing and
  it is the difference between a surprise and a disaster.
