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

# Read the file into shell variables WITHOUT exporting them. `set -a` here would
# export AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY — the application's own
# narrowly-scoped user — into the environment, and every aws command below would
# silently run as that user instead of you. It fails with a bare AccessDenied on
# a Lightsail call, which is a long way from the cause.
. "$ENV_FILE"
: "${SERVICE_NAME:?SERVICE_NAME is not set in .env.production}"
: "${AWS_REGION:?AWS_REGION is not set in .env.production}"
: "${APP_DOMAIN:?APP_DOMAIN is not set in .env.production, e.g. sdd.example.com}"

CERT_NAME="${SERVICE_NAME}-cert"
aws() { command aws --region "$AWS_REGION" "$@"; }

# A certificate that does not exist comes back as an empty list, and the CLI
# prints that as the literal string "None" with a zero exit code — so checking
# only for a failed call silently decides the certificate already exists.
status_of() {
  local out
  out=$(aws lightsail get-certificates --certificate-name "$CERT_NAME" \
    --query 'certificates[0].certificateDetail.status' --output text 2>/dev/null) || out=""
  case "$out" in ""|"None"|"null") echo "NONE" ;; *) echo "$out" ;; esac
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
    --query 'certificates[0].certificateDetail.domainValidationRecords[].[resourceRecord.type,resourceRecord.name,resourceRecord.value,dnsRecordCreationState.code]' \
    --output text | while read -r type name value state; do
      printf '      %-7s %s\n' "type:" "$type"
      printf '      %-7s %s\n' "name:" "$name"
      printf '      %-7s %s\n' "value:" "$value"
      [ "$state" = "SUCCEEDED" ] && echo "      (Lightsail has already added this one for you)"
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
# Most registrars append the zone to whatever you type in the name field, so
# the full name is the wrong thing to paste. Print the host on its own as well.
HOST_ONLY=${APP_DOMAIN%%.*}
echo "    1. Point $APP_DOMAIN at the service:"
echo "         type:  CNAME"
echo "         name:  $HOST_ONLY          <- host only. Most registrars (GoDaddy,"
echo "                                       Namecheap, Cloudflare) add the rest."
echo "                                       The full name is $APP_DOMAIN"
echo "         value: $CNAME_TARGET"
echo
echo "    2. Set APP_URL=https://$APP_DOMAIN in .env.production and deploy again."
echo "       Sign-in and invitation links are built from APP_URL, so until it changes"
echo "       they will keep pointing at the Lightsail address."
