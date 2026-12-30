#!/usr/bin/env bash
# Turns billing off for the dev project when it has cost about $5 in a month. cloud-setup.sh runs this before the
# first deploy; it can also be run alone, again and again. Dev only: the live app must not go offline on a busy day.
# Ends with a test that checks the whole chain without turning anything off.
set -euo pipefail

PROJECT=development-1c64a
REGION=me-west1
NAME=billing-shutoff
BUDGET="WeLoot dev shutoff"
SA="$NAME@$PROJECT.iam.gserviceaccount.com"
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
export CLOUDSDK_CORE_PROJECT=$PROJECT

retry() { # retry TIMES SECONDS COMMAND...: new accounts and services take a while to exist everywhere
  local times=$1 pause=$2 try
  shift 2
  for ((try = 1; try <= times; try++)); do
    "$@" && return
    if ((try < times)); then
      echo "Not ready yet, trying again in $pause seconds."
      sleep "$pause"
    fi
  done
  return 1
}
grant() { # grant ACCOUNT ROLE
  retry 6 10 gcloud projects add-iam-policy-binding "$PROJECT" --member "serviceAccount:$1" --role "roles/$2" \
    --condition=None --quiet --format=none
}

account=$(gcloud billing projects describe "$PROJECT" --format='value(billingAccountName)')
account=${account#billingAccounts/}
if [ -z "$account" ]; then
  echo "Billing is off, so there is nothing to protect yet."
  exit 1
fi

gcloud services enable billingbudgets.googleapis.com cloudbilling.googleapis.com cloudresourcemanager.googleapis.com \
  cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com \
  eventarc.googleapis.com pubsub.googleapis.com logging.googleapis.com

echo "Creating the shutoff..."
gcloud pubsub topics describe "$NAME" >/dev/null 2>&1 || gcloud pubsub topics create "$NAME" --quiet
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 ||
  gcloud iam service-accounts create "$NAME" --display-name "Turns dev billing off at the budget"
grant "$SA" billing.projectManager
number=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
grant "$number-compute@developer.gserviceaccount.com" cloudbuild.builds.builder
retry 4 60 gcloud functions deploy "$NAME" --gen2 --region "$REGION" --runtime nodejs22 --source "$HERE" \
  --entry-point billingShutoff --trigger-topic "$NAME" --service-account "$SA" --trigger-service-account "$SA" \
  --set-env-vars "SHUTOFF_PROJECT=$PROJECT" --no-allow-unauthenticated --memory 256Mi --max-instances 1 --quiet \
  --format=none
gcloud run services add-iam-policy-binding "$NAME" --region "$REGION" --member "serviceAccount:$SA" \
  --role roles/run.invoker --quiet --format=none

echo "Creating the budget..."
existing=$(gcloud billing budgets list --billing-account "$account" --format='value(displayName)')
if grep -qxF "$BUDGET" <<<"$existing"; then
  echo "Already there; its amount stays as it is."
else
  # A budget must use the billing account's own currency.
  currency=$(gcloud billing accounts describe "$account" --format='value(currencyCode)')
  case $currency in
    ILS) amount=15 ;;
    USD | EUR | GBP) amount=5 ;;
    *) read -r -p "Monthly limit in your billing currency (${currency:-unknown}), about \$5: " amount </dev/tty ;;
  esac
  gcloud billing budgets create --billing-account "$account" --display-name "$BUDGET" --budget-amount "$amount" \
    --filter-projects "projects/$PROJECT" --threshold-rule percent=0.5 --threshold-rule percent=1.0 \
    --notifications-rule-pubsub-topic "projects/$PROJECT/topics/$NAME" --quiet --format=none
  echo "Monthly limit: $amount $currency."
fi
# Google adds its own sender to the topic when the budget is connected to it.
senders=$(gcloud pubsub topics get-iam-policy "$NAME" --format=json)
if ! grep -q 'roles/pubsub.publisher' <<<"$senders"; then
  echo "The budget isn't connected to the shutoff. Delete the budget \"$BUDGET\", then run this again:"
  echo "  https://console.cloud.google.com/billing/$account/budgets"
  exit 1
fi

echo "Testing it with a message that says nothing was spent (up to 4 minutes)..."
id="setup-test-$RANDOM$RANDOM"
for _ in $(seq 1 12); do
  gcloud pubsub topics publish "$NAME" --quiet --format=none \
    --message "{\"budgetDisplayName\":\"$id\",\"costAmount\":0,\"budgetAmount\":5}"
  sleep 20
  result=$(gcloud logging read "resource.labels.service_name=\"$NAME\" AND \"$id\"" --freshness 10m --limit 1 \
    --format='value(textPayload,jsonPayload.message)')
  case $result in
    *"Shutoff armed"*)
      echo "The automatic shutoff works."
      exit 0
      ;;
    *"NOT ALLOWED"*) echo "It isn't allowed to turn billing off yet, checking again." ;;
  esac
done
echo "The test got no good answer. Look at the logs, then run this again:"
echo "  https://console.cloud.google.com/run/detail/$REGION/$NAME/logs?project=$PROJECT"
exit 1
