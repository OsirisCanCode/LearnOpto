#!/usr/bin/env bash
# Builds the frontend and deploys the LearnOpto Worker to Cloudflare, uploading secrets with it.
# Secrets are typed at hidden prompts, written to a private temp file only for the upload,
# and deleted afterwards. Leave a prompt empty to keep the value already stored in Cloudflare.
set -euo pipefail
cd "$(dirname "$0")/.."

secrets_file="$(mktemp -t learnopto-secrets)"
chmod 600 "$secrets_file"
trap 'rm -f "$secrets_file"' EXIT

ask() {
  local name="$1" hint="$2" value
  printf '%s (%s): ' "$name" "$hint" >&2
  IFS= read -rs value
  printf '\n' >&2
  if [ -n "$value" ]; then
    node -e 'const [f,k,v]=process.argv.slice(1);const fs=require("fs");const o=JSON.parse(fs.readFileSync(f,"utf8")||"{}");o[k]=v;fs.writeFileSync(f,JSON.stringify(o));' \
      "$secrets_file" "$name" "$value"
  fi
}

echo '{}' > "$secrets_file"

if [ "${KEEP_JWT_SECRET:-}" != "1" ]; then
  # Fresh 64-byte secret. Existing sessions are signed out once, which is expected on a new host.
  node -e 'const [f]=process.argv.slice(1);const fs=require("fs");const o=JSON.parse(fs.readFileSync(f,"utf8"));o.JWT_SECRET=require("crypto").randomBytes(64).toString("hex");fs.writeFileSync(f,JSON.stringify(o));' "$secrets_file"
  echo "JWT_SECRET: generated a new random value." >&2
fi

echo "Paste each value and press Enter (input is hidden). Empty = keep the existing value." >&2
ask DATABASE_URL         "Neon > learn-opto-db > Connect > pooled connection string"
ask GEMINI_API_KEYS      "comma-separated Gemini keys, same as on Render"
ask GOOGLE_CLIENT_ID     "Google Cloud OAuth client ID"
ask GOOGLE_CLIENT_SECRET "Google Cloud OAuth client secret"
ask GITHUB_CLIENT_ID     "GitHub OAuth app client ID"
ask GITHUB_CLIENT_SECRET "GitHub OAuth app client secret"
ask RESEND_API_KEY       "optional: Resend key for login-alert emails"
ask ADMIN_EMAILS         "comma-separated emails allowed into /admin (empty = keep current)"

echo "Building frontend..." >&2
npm --prefix ../frontend run build >/dev/null
npx prisma generate >/dev/null

echo "Deploying to Cloudflare..." >&2
npx wrangler deploy --secrets-file "$secrets_file"
echo "Done. Secrets file removed." >&2
