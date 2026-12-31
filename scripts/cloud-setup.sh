#!/usr/bin/env bash
# One-time setup for running WeLoot without a PC (docs/CLOUD.md). Run it in Google Cloud Shell, signed in as the
# owner of the dev Firebase project:
#
#   git clone https://github.com/TamirIzhak/weloot && bash weloot/scripts/cloud-setup.sh
#
# It asks for the keys (typing is hidden), stores them in Google Secret Manager and GitHub, creates the deploy
# account, sets the automatic $5 shutoff, turns the automation on and starts the first deploy and app build. Safe to run again: existing items are
# kept, and an empty answer keeps the current value. It only touches the dev project.
set -euo pipefail

PROJECT=development-1c64a
REGION=me-west1
REPO=TamirIzhak/weloot
SA="github-deploy@$PROJECT.iam.gserviceaccount.com"
SITE="https://$PROJECT.web.app"

WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
ask() { # ask VAR "question": hidden input
  local answer
  read -r -s -p "$2: " answer </dev/tty
  echo
  printf -v "$1" '%s' "$answer"
}

has_secret() { # has_secret NAME: is it set on GitHub?
  local names
  names=$(gh secret list --repo "$REPO" --json name --jq '.[].name')
  grep -qx "$1" <<<"$names"
}

step "1/9 Checking the project and billing"
gcloud config set project "$PROJECT" --quiet
if [ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)')" != "True" ]; then
  echo "Billing is off. Turn on the Blaze plan, then run this script again:"
  echo "  https://console.firebase.google.com/project/$PROJECT/usage/details"
  exit 1
fi

step "2/9 Signing in to GitHub"
command -v gh >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq gh; } || true
if ! command -v gh >/dev/null; then
  echo "Couldn't install the GitHub CLI (gh). See https://github.com/cli/cli#installation, then run this again."
  exit 1
fi
gh auth status >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web --scopes repo,workflow
if [ "$(gh api "repos/$REPO" --jq .permissions.admin)" != "true" ]; then
  echo "This GitHub account can't change $REPO. Run 'gh auth logout', then this script again as the repo's owner."
  exit 1
fi

step "3/9 Turning on the Google services WeLoot uses"
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com cloudscheduler.googleapis.com \
  secretmanager.googleapis.com cloudbilling.googleapis.com firebasestorage.googleapis.com \
  firebaserules.googleapis.com firestore.googleapis.com iamcredentials.googleapis.com

step "4/9 Automatic shutoff at about \$5 a month"
if ! bash "$(dirname "${BASH_SOURCE[0]}")/billing-shutoff/setup.sh"; then
  echo "The automatic shutoff is NOT working, so nothing would stop charges by itself."
  read -r -p "Type yes to carry on without it, or press Enter to stop here: " answer </dev/tty
  [ "$answer" = yes ] || exit 1
fi

step "5/9 Photo storage ($REGION)"
api="https://firebasestorage.googleapis.com/v1alpha/projects/$PROJECT/defaultBucket"
auth=(-H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: $PROJECT")
if curl -fsS "${auth[@]}" "$api" >/dev/null 2>&1; then
  echo "Already there."
elif curl -fsS -X POST "${auth[@]}" -H 'Content-Type: application/json' -d "{\"location\":\"$REGION\"}" "$api" >/dev/null; then
  echo "Created."
else
  echo "Couldn't create it. Click 'Get started' here, choose $REGION, then run this script again:"
  echo "  https://console.firebase.google.com/project/$PROJECT/storage"
  exit 1
fi

step "6/9 Service keys"
echo "Paste each key and press Enter. Leave it empty to keep the current one, or to skip the service for now."
secret() { # secret NAME "question"
  local value
  ask value "$2"
  gcloud secrets describe "$1" >/dev/null 2>&1 || gcloud secrets create "$1" --replication-policy=automatic --quiet
  if [ -z "$value" ]; then
    gcloud secrets versions describe latest --secret="$1" >/dev/null 2>&1 && return
    value=not-set
  fi
  printf '%s' "$value" | gcloud secrets versions add "$1" --data-file=- --quiet >/dev/null
}
secret TWITCH_CLIENT_ID "Twitch Client ID (game catalog)"
secret TWITCH_CLIENT_SECRET "Twitch Client Secret"
secret ALGOLIA_ADMIN_KEY "Algolia ADMIN API key (search)"
secret DISCORD_CLIENT_SECRET "Discord Client Secret (optional)"

variable() { # variable NAME "question": public values, kept as GitHub variables
  local value
  read -r -p "$2: " value </dev/tty
  if [ -n "$value" ]; then gh variable set "$1" --repo "$REPO" --body "$value"; fi
}
echo "These are public values, so you'll see what you type:"
variable ALGOLIA_APP_ID "Algolia Application ID"
variable ALGOLIA_SEARCH_KEY "Algolia SEARCH-ONLY API key"
variable DISCORD_CLIENT_ID "Discord Client ID (optional)"
variable GOOGLE_WEB_CLIENT_ID "Google web client ID (optional)"
gh variable set TERMS_URL --repo "$REPO" --body "$SITE/legal/terms-{lang}.html"
gh variable set PRIVACY_URL --repo "$REPO" --body "$SITE/legal/privacy-{lang}.html"

step "7/9 Deploy account for GitHub"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create github-deploy --display-name "GitHub deploys (dev)"
grant() { # grant MEMBER ROLE; retried because a new account takes a moment to exist everywhere
  for _ in 1 2 3 4 5 6; do
    gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$1" --role "roles/$2" \
      --condition=None --quiet >/dev/null 2>&1 && return
    sleep 10
  done
  echo "Couldn't grant roles/$2 to $1"
  exit 1
}
for role in firebase.admin cloudfunctions.admin run.admin cloudscheduler.admin secretmanager.admin \
  iam.serviceAccountUser artifactregistry.reader resourcemanager.projectIamAdmin serviceusage.serviceUsageAdmin \
  logging.viewer; do
  grant "$SA" "$role"
done
number=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
grant "$number-compute@developer.gserviceaccount.com" cloudbuild.builds.builder
# Discord sign-in signs its own tokens. Only for this account on itself, not for the whole project.
gcloud iam service-accounts add-iam-policy-binding "$number-compute@developer.gserviceaccount.com" \
  --member "serviceAccount:$number-compute@developer.gserviceaccount.com" \
  --role roles/iam.serviceAccountTokenCreator --condition=None --quiet >/dev/null
# Photo rules read the listing (its owner, whether it's open) from Firestore. Without this every photo is refused, and
# a deploy from GitHub skips it without a word.
grant "service-$number@gcp-sa-firebasestorage.iam.gserviceaccount.com" firebaserules.firestoreServiceAgent
if has_secret FIREBASE_DEV_SERVICE_ACCOUNT; then
  echo "GitHub already has the deploy key."
else
  gcloud iam service-accounts keys create "$WORK/key.json" --iam-account "$SA"
  gh secret set FIREBASE_DEV_SERVICE_ACCOUNT --repo "$REPO" <"$WORK/key.json"
fi

step "8/9 Old build images are deleted after a day"
gcloud artifacts repositories describe gcf-artifacts --location "$REGION" >/dev/null 2>&1 ||
  gcloud artifacts repositories create gcf-artifacts --location "$REGION" --repository-format docker --quiet
echo '[{"name":"firebase-functions-cleanup","action":{"type":"Delete"},"condition":{"tagState":"any","olderThan":"1d"}}]' \
  >"$WORK/policy.json"
gcloud artifacts repositories set-cleanup-policies gcf-artifacts --location "$REGION" --policy "$WORK/policy.json" \
  --no-dry-run >/dev/null

step "9/9 Expo, then start"
echo "Create an access token at https://expo.dev/settings/access-tokens"
ask token "Expo access token (empty keeps the current one)"
if [ -n "$token" ]; then printf '%s' "$token" | gh secret set EXPO_TOKEN --repo "$REPO"; fi
gh variable set DEPLOY_BACKEND --repo "$REPO" --body true
if has_secret EXPO_TOKEN; then
  gh variable set PUBLISH_APP --repo "$REPO" --body true
  gh workflow run build-android.yml --repo "$REPO" --ref main
else
  echo "No Expo token yet, so the app isn't built. Run this script again when you have one."
fi
gh workflow run deliver.yml --repo "$REPO" --ref main

cat <<DONE

Done. Follow progress here:
  Backend and updates: https://github.com/$REPO/actions
  Installable app:     https://expo.dev/accounts/tamiri/projects/weloot/builds
DONE
