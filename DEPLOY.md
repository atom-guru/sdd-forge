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
