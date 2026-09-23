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

set -a; . "$ENV_FILE"; set +a
: "${SERVICE_NAME:?SERVICE_NAME is not set in .env.production}"
: "${AWS_REGION:?AWS_REGION is not set in .env.production}"
: "${DATABASE_URL:?DATABASE_URL is not set in .env.production}"
: "${SESSION_SECRET:?SESSION_SECRET is not set in .env.production}"
: "${APP_URL:?APP_URL is not set in .env.production}"

if [ -z "${S3_BUCKET:-}" ]; then
  echo "warning: S3_BUCKET is empty. A Lightsail container has no persistent disk,"
  echo "         so every uploaded file will vanish on the next deployment."
  read -r -p "         Deploy anyway? [y/N] " reply
  [ "$reply" = "y" ] || exit 1
fi

echo "==> Building for linux/amd64"
# Lightsail runs x86. An image built on an Apple Silicon Mac without this flag
# deploys cleanly and then fails to start, with no useful message.
docker build --platform linux/amd64 -t "$SERVICE_NAME:latest" .

echo "==> Pushing to Lightsail"
PUSH_OUTPUT=$(aws lightsail push-container-image \
  --region "$AWS_REGION" \
  --service-name "$SERVICE_NAME" \
  --label app \
  --image "$SERVICE_NAME:latest" 2>&1)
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
    "SIGNUP_MODE", "ALLOWED_SIGNUP_DOMAINS",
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
