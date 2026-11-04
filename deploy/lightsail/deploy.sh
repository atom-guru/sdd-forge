#!/usr/bin/env bash
#
# Build, push and deploy to a Lightsail container service.
#
#   ./deploy/lightsail/deploy.sh
#
# Reads deploy/lightsail/.env.production. Run it from the repository root.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$HERE/.env.production"

[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE — copy env.production.example to it first."; exit 1; }
command -v aws >/dev/null || { echo "The AWS CLI is not installed."; exit 1; }
command -v docker >/dev/null || { echo "Docker is not installed or not running."; exit 1; }
# The AWS CLI cannot push an image on its own. Without this plugin it fails with
# one line about a missing plugin, which is easy to lose in build output.
command -v lightsailctl >/dev/null || {
  echo "The Lightsail Control plugin is missing — the AWS CLI needs it to push images."
  echo "  macOS:  brew install aws/tap/lightsailctl"
  echo "  Linux:  https://lightsail.aws.amazon.com/ls/docs/en_us/articles/amazon-lightsail-install-software"
  exit 1
}

# Read the file into shell variables WITHOUT exporting them. `set -a` here would
# export AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY — the application's own
# narrowly-scoped user — into the environment, and every aws command below would
# silently run as that user instead of you. It fails with a bare AccessDenied on
# a Lightsail call, which is a long way from the cause.
. "$ENV_FILE"
: "${SERVICE_NAME:?SERVICE_NAME is not set in .env.production}"
: "${AWS_REGION:?AWS_REGION is not set in .env.production}"
: "${DATABASE_URL:?DATABASE_URL is not set in .env.production}"
: "${SESSION_SECRET:?SESSION_SECRET is not set in .env.production}"
: "${APP_URL:?APP_URL is not set in .env.production}"

# A placeholder that reaches production fails at the worst moment — in our case
# a sender address of no-reply@yourdomain.com, which SES rejected only once
# somebody tried to sign in.
PLACEHOLDERS=""
for var in APP_URL MAIL_FROM ALLOWED_SIGNUP_DOMAINS OPERATOR_EMAILS APP_DOMAIN S3_BUCKET; do
  value="${!var:-}"
  case "$value" in
    *yourdomain.com*|*example.com*|*sdd.example.com*|*REPLACE*)
      PLACEHOLDERS="$PLACEHOLDERS  $var=$value\n" ;;
  esac
done
if [ -n "$PLACEHOLDERS" ]; then
  echo "These still hold the values from the example file:"
  printf "$PLACEHOLDERS"
  echo "Fix them in $ENV_FILE before deploying."
  exit 1
fi

if [ -z "${S3_BUCKET:-}" ]; then
  echo "warning: S3_BUCKET is empty. A Lightsail container has no persistent disk,"
  echo "         so every uploaded file will vanish on the next deployment."
  read -r -p "         Deploy anyway? [y/N] " reply
  [ "$reply" = "y" ] || exit 1
fi

# lightsailctl looks for the Docker daemon at the default socket path, which
# Docker Desktop on macOS does not use. Without this it fails with "Cannot
# connect to the Docker daemon" even though every docker command works.
if [ -z "${DOCKER_HOST:-}" ]; then
  DOCKER_HOST=$(docker context inspect --format '{{.Endpoints.docker.Host}}' 2>/dev/null || true)
  [ -n "$DOCKER_HOST" ] && export DOCKER_HOST && echo "==> Docker at $DOCKER_HOST"
fi

echo "==> Building for linux/amd64"
# Lightsail runs x86. An image built on an Apple Silicon Mac without this flag
# deploys cleanly and then fails to start, with no useful message.
docker build --platform linux/amd64 -t "$SERVICE_NAME:latest" .

echo "==> Pushing to Lightsail"
# Captured so the image reference can be read out of it — but printed first and
# on failure too, because a push error swallowed by a variable is a deploy that
# stops with no explanation.
PUSH_LOG=$(mktemp)
if ! aws lightsail push-container-image \
  --region "$AWS_REGION" \
  --service-name "$SERVICE_NAME" \
  --label app \
  --image "$SERVICE_NAME:latest" >"$PUSH_LOG" 2>&1; then
  echo "The push failed:"
  cat "$PUSH_LOG"
  rm -f "$PUSH_LOG"
  exit 1
fi
PUSH_OUTPUT=$(cat "$PUSH_LOG")
rm -f "$PUSH_LOG"
echo "$PUSH_OUTPUT"

IMAGE_REF=$(echo "$PUSH_OUTPUT" | sed -n 's/.*Refer to this image as "\([^"]*\)".*/\1/p')
[ -n "$IMAGE_REF" ] || { echo "Could not read the image reference from the push output."; exit 1; }
echo "==> Image is $IMAGE_REF"

echo "==> Rendering the container definition"
CONTAINERS_JSON="$HERE/containers.json"
IMAGE_REF="$IMAGE_REF" python3 - "$ENV_FILE" "$CONTAINERS_JSON" <<'PY'
import json, os, sys

env_file, out_file = sys.argv[1], sys.argv[2]

# Only the variables the application reads are passed through; SERVICE_NAME and
# AWS_REGION steer this script and have no business inside the container.
APP_VARS = [
    "DATABASE_URL", "SESSION_SECRET", "APP_URL",
    "S3_BUCKET", "AWS_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY",
    "SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "MAIL_FROM",
    "SES_CONFIGURATION_SET",
    "SIGNUP_MODE", "ALLOWED_SIGNUP_DOMAINS", "EXTRA_BLOCKED_EMAIL_DOMAINS",
    # Without OPERATOR_EMAILS nobody is an operator, /admin answers 404 to its own
    # owner, and an invite-only installation has no way left to issue an invitation.
    "OPERATOR_EMAILS", "DEFAULT_PROJECT_QUOTA",
    "FEATURE_PUBLIC_FOOTPRINT", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL",
]

values = {}
for line in open(env_file):
    line = line.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    key, value = line.split("=", 1)
    values[key.strip()] = value.strip().strip('"').strip("'")

environment = {k: values[k] for k in APP_VARS if values.get(k)}
environment["NODE_ENV"] = "production"

# invite_only means the only way in is an invitation, and only an operator can
# issue one. Shipping the first without the second is a locked door with the key
# left at home: /admin answers 404 to everybody and no invitation can be created.
if environment.get("SIGNUP_MODE") == "invite_only" and not environment.get("OPERATOR_EMAILS"):
    sys.exit(
        "SIGNUP_MODE=invite_only but OPERATOR_EMAILS is empty.\n"
        "Nobody could issue an invitation, so nobody new could sign in.\n"
        "Set OPERATOR_EMAILS in the environment file and deploy again."
    )

json.dump({
    "app": {
        "image": os.environ["IMAGE_REF"],
        "environment": environment,
        "ports": {"3100": "HTTP"},
    }
}, open(out_file, "w"), indent=2)
print(f"    {len(environment)} variables written to {out_file}")
PY

echo "==> Deploying"
aws lightsail create-container-service-deployment \
  --region "$AWS_REGION" \
  --service-name "$SERVICE_NAME" \
  --containers "file://$CONTAINERS_JSON" \
  --public-endpoint "file://$HERE/public-endpoint.json" >/dev/null

echo "==> Deployment started. Watch it with:"
echo "    aws lightsail get-container-services --region $AWS_REGION --service-name $SERVICE_NAME \\"
echo "      --query 'containerServices[0].{state:state,url:url,version:currentDeployment.version}'"
echo
echo "    A deployment takes about five minutes. If it rolls back, read the logs:"
echo "    aws lightsail get-container-log --region $AWS_REGION --service-name $SERVICE_NAME --container-name app"
