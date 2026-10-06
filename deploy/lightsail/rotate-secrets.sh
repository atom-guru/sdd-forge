#!/usr/bin/env bash
#
# Rotate the secrets that an attacker would have taken from the container
# environment, and write them back into .env.production.
#
# Nothing is echoed and nothing is passed on a command line, so no secret lands
# in your shell history or scrollback. What it prints is a short SHA-256 prefix
# per value — enough to confirm two things changed differently, useless to
# anybody reading over your shoulder.
#
# The environment file is SOURCED by deploy.sh, so every value written here is
# double-quoted. Generated values use alphabets that are safe inside a URL and
# inside double quotes.
#
#   ./deploy/lightsail/rotate-secrets.sh
#
# Rotate and deploy as one movement. Rotating into a container that is still
# exploitable just donates the new secrets by the same route as the old ones.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$HERE/.env.production"
REPO="$(cd "$HERE/../.." && pwd)"

[ -f "$ENV_FILE" ] || { echo "No $ENV_FILE — nothing to rotate."; exit 1; }

fp() { printf '%s' "$1" | shasum -a 256 | cut -c1-8; }

# A key created here holds its secret only in this process. If the run dies before
# the secret is written to the file, the key can never be used again — it just
# occupies one of the two quota slots. So clean it up on any unsuccessful exit.
CREATED_KEY_ID=""
FINISHED=no
cleanup() {
  if [ "$FINISHED" = no ] && [ -n "$CREATED_KEY_ID" ]; then
    echo
    echo "==> This run did not finish, so the key it created is unusable — its secret"
    echo "    was never written anywhere. Deleting $CREATED_KEY_ID to leave the quota"
    echo "    clear. Your environment file was not modified."
    aws iam delete-access-key --user-name "${IAM_USER:-sdd-forge-app}" \
      --access-key-id "$CREATED_KEY_ID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

BACKUP="$ENV_FILE.bak-$(date -u +%Y%m%dT%H%M%SZ)"
cp "$ENV_FILE" "$BACKUP"; chmod 600 "$BACKUP"
echo "==> Previous file kept at $(basename "$BACKUP") (chmod 600; delete it once the deploy is healthy)"

# ---- 1. IAM key, which is also the SMTP login -------------------------------
# AWS shows a secret access key exactly once. Letting this script create the key
# and read it straight out of the response removes the step where it has to
# survive a clipboard — which is the step that actually goes wrong.
IAM_USER="${IAM_USER:-sdd-forge-app}"

echo
echo "The new access key can be created here, or pasted if you already hold one."
echo "  1) create it now  (nothing to copy; the secret never reaches your screen)"
echo "  2) paste one I already have"
read -rp "  [1/2] " how
echo

if [ "${how:-1}" = "2" ]; then
  read -rsp "  New AccessKeyId:     " NEW_KEY_ID; echo
  read -rsp "  New SecretAccessKey: " NEW_SECRET; echo
  [ -n "$NEW_KEY_ID" ] && [ -n "$NEW_SECRET" ] || { echo "Both values are required."; exit 1; }
else
  # IAM allows two keys per user. If both slots are full, one has to go first, and
  # the safe one to drop is a key nothing is using — not whatever the running
  # container still authenticates with.
  EXISTING="$(aws iam list-access-keys --user-name "$IAM_USER" \
                --query 'AccessKeyMetadata[*].[AccessKeyId,Status,CreateDate]' --output text)"
  COUNT="$(printf '%s\n' "$EXISTING" | grep -c . || true)"
  if [ "$COUNT" -ge 2 ]; then
    echo "  $IAM_USER already has $COUNT keys, which is the quota:"
    printf '%s\n' "$EXISTING" | awk '{printf "    %s  %-8s created %s\n", $1, $2, $3}'
    echo
    echo "  Delete the one nothing uses — a key whose secret you no longer hold is"
    echo "  useless, and the key the live container still runs on must stay until the"
    echo "  patched image is deployed."
    read -rp "  AccessKeyId to delete (blank to abort): " DROP
    [ -n "$DROP" ] || { echo "Aborted; nothing changed."; exit 1; }
    printf '%s\n' "$EXISTING" | grep -q "^$DROP" || { echo "  $DROP is not a key on $IAM_USER."; exit 1; }
    aws iam delete-access-key --user-name "$IAM_USER" --access-key-id "$DROP"
    echo "  Deleted $DROP."
  fi

  echo "  Creating a new access key for $IAM_USER..."
  KEY_JSON="$(aws iam create-access-key --user-name "$IAM_USER" --output json)"
  NEW_KEY_ID="$(printf '%s' "$KEY_JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin)["AccessKey"]["AccessKeyId"])')"
  NEW_SECRET="$(printf '%s' "$KEY_JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin)["AccessKey"]["SecretAccessKey"])')"
  KEY_JSON=""
  [ -n "$NEW_KEY_ID" ] && [ -n "$NEW_SECRET" ] || { echo "  AWS did not return a usable key."; exit 1; }
  CREATED_KEY_ID="$NEW_KEY_ID"
  echo "  Created $NEW_KEY_ID  [secret captured, ${#NEW_SECRET} chars, fp $(fp "$NEW_SECRET")]"
fi

REGION="$(sed -n 's/^AWS_REGION=//p' "$ENV_FILE" | tr -d '"' | head -1)"
REGION="${REGION:-us-east-1}"
NEW_SMTP_PASS="$(node "$REPO/scripts/ses-smtp-password.mjs" "$NEW_SECRET" "$REGION")"
echo "==> SMTP password derived for $REGION  [${#NEW_SMTP_PASS} chars, fp $(fp "$NEW_SMTP_PASS")]"

# ---- 2. Session signing key -------------------------------------------------
# Every outstanding cookie fails jwtVerify against a new secret, so this ends
# all sessions on its own; token_version does not need bumping as well.
NEW_SESSION_SECRET="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"
echo "==> SESSION_SECRET regenerated [64 chars, fp $(fp "$NEW_SESSION_SECRET")] — signs everyone out, you included"

# ---- 3. Database password ---------------------------------------------------
# Alphanumeric on purpose: this value is embedded in a URL, where / @ : ? and #
# would either break parsing or need escaping.
DB_NAME="$(aws lightsail get-relational-databases --region "$REGION" \
            --query 'relationalDatabases[0].name' --output text 2>/dev/null || echo "")"
ROTATE_DB=no
if [ -n "$DB_NAME" ] && [ "$DB_NAME" != "None" ]; then
  echo
  echo "Database '$DB_NAME' can be rotated too. --apply-immediately briefly interrupts connections."
  read -rp "  Rotate the database password now? [y/N] " ans
  case "${ans:-N}" in [yY]*) ROTATE_DB=yes ;; esac
fi

NEW_DB_PASS=""
if [ "$ROTATE_DB" = yes ]; then
  NEW_DB_PASS="$(python3 -c 'import secrets, string
print("".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(40)))')"
  echo "==> Setting the master password on $DB_NAME [fp $(fp "$NEW_DB_PASS")]"
  aws lightsail update-relational-database --region "$REGION" \
    --relational-database-name "$DB_NAME" \
    --master-user-password "$NEW_DB_PASS" --apply-immediately >/dev/null
  echo "    AWS accepted it. It can take a minute to apply."
fi

# ---- Write the file ---------------------------------------------------------
NEW_KEY_ID="$NEW_KEY_ID" NEW_SECRET="$NEW_SECRET" NEW_SMTP_PASS="$NEW_SMTP_PASS" \
NEW_SESSION_SECRET="$NEW_SESSION_SECRET" NEW_DB_PASS="$NEW_DB_PASS" \
python3 - "$ENV_FILE" <<'PY'
import os, re, sys

path = sys.argv[1]
lines = open(path).read().splitlines()

updates = {
    "AWS_ACCESS_KEY_ID": os.environ["NEW_KEY_ID"],
    "SMTP_USER":         os.environ["NEW_KEY_ID"],   # the same credential, twice
    "AWS_SECRET_ACCESS_KEY": os.environ["NEW_SECRET"],
    "SMTP_PASS":         os.environ["NEW_SMTP_PASS"],
    "SESSION_SECRET":    os.environ["NEW_SESSION_SECRET"],
}

db_pass = os.environ.get("NEW_DB_PASS") or ""
changed, out = [], []
for line in lines:
    m = re.match(r"^(\w+)=(.*)$", line)
    if not m:
        out.append(line); continue
    key, old = m.group(1), m.group(2)
    if key in updates:
        out.append(f'{key}="{updates[key]}"'); changed.append(key)
    elif key == "DATABASE_URL" and db_pass:
        # Replace only the password between the first ':' after the user and '@'.
        url = old.strip().strip('"').strip("'")
        new = re.sub(r"^(postgres(?:ql)?://[^:/@]+):[^@]*@", rf"\1:{db_pass}@", url)
        if new == url:
            sys.exit("Could not find the password in DATABASE_URL; left the file alone.")
        out.append(f'{key}="{new}"'); changed.append(key)
    elif key == "DB_MASTER_PASSWORD" and db_pass:
        out.append(f'{key}="{db_pass}"'); changed.append(key)
    else:
        out.append(line)

missing = [k for k in updates if k not in changed]
if missing:
    sys.exit(f"These keys were not present in the file, so nothing was written: {missing}")

open(path, "w").write("\n".join(out) + "\n")
print("==> Rewrote " + ", ".join(changed))
PY

chmod 600 "$ENV_FILE"

# Prove the file still sources and the values are all non-empty, without printing any.
( set -euo pipefail; . "$ENV_FILE"
  for v in AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY SMTP_USER SMTP_PASS SESSION_SECRET DATABASE_URL; do
    [ -n "${!v:-}" ] || { echo "   $v is empty after rewrite"; exit 1; }
  done
  [ "${#SESSION_SECRET}" -ge 32 ] || { echo "   SESSION_SECRET too short for session.ts"; exit 1; }
  echo "==> File sources cleanly; all rotated values present and non-empty." )
FINISHED=yes

echo
echo "Next, in this order:"
echo "  1. ./deploy/lightsail/deploy.sh    build + push the PATCHED image with these secrets"
echo "  2. confirm sign-in works at ${APP_URL:-the app}"

# Print real key ids, never a <PLACEHOLDER>. A bracketed placeholder pasted into
# zsh is parsed as a redirection and fails in a way that looks nothing like the
# cause, so this prints either a runnable command or nothing to do.
OTHER="$(aws iam list-access-keys --user-name "$IAM_USER" \
           --query "AccessKeyMetadata[?AccessKeyId!='$NEW_KEY_ID'].AccessKeyId" \
           --output text 2>/dev/null || true)"
STEP=3
if [ -n "${OTHER// /}" ]; then
  echo "  $STEP. once that works, retire the superseded key(s):"
  for k in $OTHER; do
    echo "       aws iam delete-access-key --user-name $IAM_USER --access-key-id $k"
  done
  STEP=$((STEP + 1))
else
  echo "  --. no superseded access keys remain; $NEW_KEY_ID is the only one."
fi
echo "  $STEP. shred -u deploy/lightsail/.env.production.bak-*"
echo
echo "Until step 1 the running container still holds the old secrets and the"
echo "unpatched Next.js, so it is the step that actually closes the hole."
