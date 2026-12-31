#!/usr/bin/env bash
# Copies the app's public settings from GitHub repository variables to the EAS "development" environment, so builds
# and updates use the same values. Run by the workflows from app/; empty values are left as they are on EAS.
set -euo pipefail
for name in ALGOLIA_APP_ID ALGOLIA_SEARCH_KEY DISCORD_CLIENT_ID FACEBOOK_APP_ID GOOGLE_WEB_CLIENT_ID GOOGLE_MAPS_ANDROID_KEY TERMS_URL PRIVACY_URL; do
  value="${!name:-}"
  [ -n "$value" ] || continue
  npx --yes eas-cli@latest env:set --name "EXPO_PUBLIC_$name" --value "$value" --environment development \
    --visibility plaintext --type string --non-interactive
done
# In the installed app too, but kept out of these public logs.
if [ -n "${FACEBOOK_CLIENT_TOKEN:-}" ]; then
  npx --yes eas-cli@latest env:set --name EXPO_PUBLIC_FACEBOOK_CLIENT_TOKEN --value "$FACEBOOK_CLIENT_TOKEN" \
    --environment development --visibility sensitive --type string --non-interactive
fi
