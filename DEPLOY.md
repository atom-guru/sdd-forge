# Deploying on AWS

One container, one database, one bucket. Nothing here is unusual, and none of it needs
a platform team.

## What you need

| Thing | Why |
|---|---|
| RDS for PostgreSQL 15+ | Everything is stored here. `db.t4g.small` is ample to start. |
| ECS Fargate service or App Runner | Runs the container. 0.5 vCPU / 1 GB is enough for a few hundred users. |
| Application Load Balancer + ACM certificate | TLS, and the health check. |
| S3 bucket | Uploaded policies and matrices. Versioning on, public access blocked. |
| SES, verified domain | Sign-in and invitation emails. |
| Secrets Manager or SSM Parameter Store | `SESSION_SECRET`, database password, any API key. |

Keep all of it in one region, in a VPC with the database on private subnets.

## Environment

```
DATABASE_URL=postgres://user:pass@your-rds-endpoint:5432/sdd
SESSION_SECRET=<48 random bytes, base64url>
APP_URL=https://sdd.yourcompany.com

SMTP_HOST=email-smtp.us-east-1.amazonaws.com
SMTP_PORT=587
SMTP_USER=<SES SMTP username>
SMTP_PASS=<SES SMTP password>
MAIL_FROM="SDD Forge <no-reply@yourcompany.com>"

S3_BUCKET=your-sdd-uploads
AWS_REGION=us-east-1

# Optional. Without it everything works except the AI contradiction pass.
ANTHROPIC_API_KEY=

# Optional. Restricts who may create an organisation.
ALLOWED_SIGNUP_DOMAINS=yourcompany.com
```

Generate the secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Build and push

```bash
docker build -t sdd-forge .
aws ecr get-login-password | docker login --username AWS --password-stdin <account>.dkr.ecr.<region>.amazonaws.com
docker tag sdd-forge <account>.dkr.ecr.<region>.amazonaws.com/sdd-forge:latest
docker push <account>.dkr.ecr.<region>.amazonaws.com/sdd-forge:latest
```

## Migrate

Run once per deploy, before the new task set takes traffic. An ECS one-off task on the
same image and subnets is the simplest way:

```bash
npm run db:migrate
```

Migrations are additive. Nothing in `drizzle/` drops a column.

## Outbound access, and why it is worth thinking about

The public-footprint scan fetches pages from domains a tenant types in. That is the point of the feature, and
it is also the one place where a tenant can influence what your servers connect to.

The application already refuses the dangerous cases: it resolves every hostname before connecting, rejects
private, loopback, link-local and carrier-grade-NAT addresses — including `169.254.169.254` — and then
connects to the address it checked rather than re-resolving, so DNS cannot answer differently the second time.
Redirects are followed by hand, three deep, and each hop goes through the same check.

Two things are still worth doing at the infrastructure level:

- **Run the tasks in private subnets behind a NAT gateway.** Then even a bug in the checks above cannot reach
  anything in your VPC.
- **Do not attach a role with more permission than the task needs.** IMDSv2 is required on current ECS
  configurations and the scan cannot reach it, but least privilege costs nothing.

If your security posture does not allow arbitrary outbound HTTPS at all, the feature degrades cleanly: leave
the domain list empty and the scan never runs. Every other check works without it.

## The bits people get wrong

- **Give the task role S3 access rather than putting keys in the environment.** The
  app uses the default credential chain.
- **`APP_URL` has to be the address people actually use.** Sign-in and invitation
  links are built from it, and a wrong value produces links that go nowhere.
- **Health check `/login`.** It is the only page that touches neither the session nor
  the tenant.
- **Back up RDS and turn on bucket versioning.** A system description is a year of
  several people's work.
- **Uploaded documents are as sensitive as the description.** They are somebody's
  security policies. Keep the bucket private and encrypted, and keep retention short
  enough that an old draft is not a liability.
