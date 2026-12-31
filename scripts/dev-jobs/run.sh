#!/usr/bin/env bash
# The jobs of the "Dev jobs" workflow: run.sh check | load-games | photo-access. "Deliver to dev" uses build-minutes. Output is public: counts and error types only.
set -euo pipefail

PROJECT=development-1c64a
REGION=me-west1
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
DOCS="https://firestore.googleapis.com/v1/projects/$PROJECT/databases/(default)/documents"
export CLOUDSDK_CORE_PROJECT=$PROJECT

firestore() { # firestore URL [CURL OPTIONS...]
  curl -sS --fail -H "Authorization: Bearer $(gcloud auth print-access-token)" -H 'Content-Type: application/json' "$@"
}
last_sync() { # when the game list was last loaded, or nothing
  firestore "$DOCS/system/catalogSync" 2>/dev/null | jq -r '.fields.lastRunAt.timestampValue // empty' || true
}
games() {
  local saved searchable
  saved=$(firestore "$DOCS:runAggregationQuery" -d '{"structuredAggregationQuery":{"structuredQuery":{"from":[{"collectionId":"games"}]},"aggregations":[{"alias":"n","count":{}}]}}' |
    jq -r '.[0].result.aggregateFields.n.integerValue')
  echo "Games saved: $saved"
  if [ -z "${ALGOLIA_APP_ID:-}" ] || [ -z "${ALGOLIA_SEARCH_KEY:-}" ]; then
    echo "Games searchable: Algolia isn't set up"
  elif searchable=$(curl -sS --fail "https://$ALGOLIA_APP_ID-dsn.algolia.net/1/indexes/games/query" \
    -H "X-Algolia-Application-Id: $ALGOLIA_APP_ID" -H "X-Algolia-API-Key: $ALGOLIA_SEARCH_KEY" \
    -d '{"query":"","hitsPerPage":0}' 2>/dev/null | jq -r .nbHits); then
    echo "Games searchable: $searchable (Algolia's free plan lists 50000 records, listings included)"
  else
    echo "Games searchable: Algolia refused the search (no index yet, or a wrong key)"
  fi
}

# Server build time used this month. Google gives 2,500 minutes a month free (docs/COSTS.md).
month() { date -u +%Y-%m-01T00:00:00Z; }
builds() { # this month's builds
  # Without a limit of its own, gcloud stops at 50 builds: about one deploy.
  gcloud builds list --region "$1" --limit 100000 --page-size 100 --filter "createTime>=$(month)" --format json
}
build_minutes() {
  builds "$REGION" | node "$HERE/build-minutes.js"
}
build_counts() { # do the two sources agree?
  local place
  for place in "$REGION" global; do
    echo "Listed in $place: $(builds "$place" | jq -r '"\(length) builds, the first at \(map(.createTime) | min)"')"
  done
  # Each build writes this line once, when it ends.
  echo "Finished, by the logs: $(gcloud logging read "resource.type=\"build\" AND textPayload=\"DONE\" AND timestamp>=\"$(month)\"" \
    --limit 20000 --format='value(resource.labels.build_id)' | sort -u | wc -l)"
}

unavailable() { # keeps the other checks going
  echo "Couldn't check this (see the error above)."
  failed=1
}
check() {
  local failed=0 billing minutes
  echo "== Billing"
  # Off means the automatic shutoff fired, or the owner went back to the free plan.
  if billing=$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)'); then
    echo "Billing on: $billing"
  else
    unavailable
  fi
  gcloud logging read 'resource.labels.service_name="billing-shutoff" AND "WeLoot dev shutoff"' --freshness 2d \
    --limit 1 --format='value(timestamp,textPayload,jsonPayload.message)' || unavailable
  echo "== Functions"
  gcloud functions list --regions "$REGION" --format='value(state)' | sort | uniq -c || unavailable
  echo "== Server builds"
  if minutes=$(build_minutes); then echo "Minutes this month: $minutes of 2500 free"; else unavailable; fi
  build_counts || unavailable
  echo "== Game list"
  echo "Last loaded: $(last_sync)"
  games || unavailable
  echo "== Problems in the last day"
  gcloud logging read 'resource.type="cloud_run_revision" AND severity>=WARNING' --freshness 1d --limit 500 \
    --format=json | node "$HERE/problems.js" || unavailable
  return "$failed"
}

# Photo rules check the listing (its owner, whether it's open) in Firestore, and are refused without this role.
photo_access() {
  local number
  number=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
  # The output would list everyone with access to the project, and these logs are public.
  if gcloud projects add-iam-policy-binding "$PROJECT" --condition None --quiet \
    --member "serviceAccount:service-$number@gcp-sa-firebasestorage.iam.gserviceaccount.com" \
    --role roles/firebaserules.firestoreServiceAgent >/dev/null 2>&1; then
    echo "Photo rules can read listings (it can take a few minutes to start)."
  else
    echo "::error::Google refused the permission. Run scripts/cloud-setup.sh in Cloud Shell instead."
    return 1
  fi
}

load_games() {
  local before job now
  before=$(last_sync)
  job=$(gcloud scheduler jobs list --location "$REGION" --format='value(name.basename())' | grep -i catalogSync)
  gcloud scheduler jobs run "$job" --location "$REGION" --quiet >/dev/null
  echo "Started. The first time takes a few minutes."
  for _ in $(seq 1 66); do
    sleep 10
    now=$(last_sync)
    if [ -n "$now" ] && [ "$now" != "$before" ]; then
      echo "Loaded at $now."
      sleep 60 # search catches up a little later
      games
      return
    fi
  done
  echo "::error::The game list didn't finish loading in 11 minutes"
  check || true
  return 1
}

case "${1:-}" in
  check) check ;;
  load-games) load_games ;;
  photo-access) photo_access ;;
  build-minutes) build_minutes ;;
  *)
    echo "Unknown job" >&2
    exit 2
    ;;
esac
