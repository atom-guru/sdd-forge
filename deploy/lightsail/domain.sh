#!/usr/bin/env bash
#
# Put a custom domain in front of the container service.
#
#   ./deploy/lightsail/domain.sh
#
# Reads APP_DOMAIN, SERVICE_NAME and AWS_REGION from .env.production. Safe to run
# again: it picks up wherever it left off, which matters because the middle of it
# waits on a DNS record only you can add.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$HERE/.env.production"

[ -f "$ENV_FILE" ] || { echo "Missing $ENV_FILE — copy env.production.example to it first."; exit 1; }
command -v aws >/dev/null || { echo "The AWS CLI is not installed."; exit 1; }

set -a; . "$ENV_FILE"; set +a
: "${SERVICE_NAME:?SERVICE_NAME is not set in .env.production}"
: "${AWS_REGION:?AWS_REGION is not set in .env.production}"
: "${APP_DOMAIN:?APP_DOMAIN is not set in .env.production, e.g. sdd.example.com}"

CERT_NAME="${SERVICE_NAME}-cert"
aws() { command aws --region "$AWS_REGION" "$@"; }

status_of() {
  aws lightsail get-certificates --certificate-name "$CERT_NAME" \
    --query 'certificates[0].certificateDetail.status' --output text 2>/dev/null || echo "NONE"
}

STATUS=$(status_of)

if [ "$STATUS" = "NONE" ]; then
  echo "==> Requesting a certificate for $APP_DOMAIN"
  aws lightsail create-certificate --certificate-name "$CERT_NAME" --domain-name "$APP_DOMAIN" >/dev/null
  STATUS=$(status_of)
fi

if [ "$STATUS" != "ISSUED" ]; then
  echo "==> Certificate status: $STATUS"
  echo
  echo "    Add this record to the DNS for $APP_DOMAIN, then run this script again:"
  echo
  aws lightsail get-certificates --certificate-name "$CERT_NAME" \
    --query 'certificates[0].certificateDetail.domainValidationRecords[].[dnsRecordCreationState.code,name,type,value]' \
    --output text | while read -r state name type value; do
      printf '      %-6s %s\n' "type:" "$type"
      printf '      %-6s %s\n' "name:" "$name"
      printf '      %-6s %s\n' "value:" "$value"
      [ "$state" = "SUCCEEDED" ] && echo "      (AWS reports this one already in place)"
      echo
    done
  echo "    Validation usually completes within about half an hour of the record appearing."
  exit 0
fi

echo "==> Certificate is issued"

ATTACHED=$(aws lightsail get-container-services --service-name "$SERVICE_NAME" \
  --query "containerServices[0].publicDomainNames.\"$CERT_NAME\"" --output text 2>/dev/null || echo "None")

if [ "$ATTACHED" = "None" ] || [ -z "$ATTACHED" ]; then
  echo "==> Attaching it to $SERVICE_NAME"
  aws lightsail update-container-service --service-name "$SERVICE_NAME" \
    --public-domain-names "{\"$CERT_NAME\":[\"$APP_DOMAIN\"]}" >/dev/null
else
  echo "==> Already attached to $SERVICE_NAME"
fi

DEFAULT_URL=$(aws lightsail get-container-services --service-name "$SERVICE_NAME" \
  --query 'containerServices[0].url' --output text)
CNAME_TARGET=${DEFAULT_URL#https://}
CNAME_TARGET=${CNAME_TARGET%/}

echo
echo "    Last two steps, both yours:"
echo
echo "    1. Point $APP_DOMAIN at the service:"
echo "         type:  CNAME"
echo "         name:  $APP_DOMAIN"
echo "         value: $CNAME_TARGET"
echo
echo "    2. Set APP_URL=https://$APP_DOMAIN in .env.production and deploy again."
echo "       Sign-in and invitation links are built from APP_URL, so until it changes"
echo "       they will keep pointing at the Lightsail address."
