#!/usr/bin/env bash
# Download the Foundry release zip for one build into $FOUNDRY_DATA_DIR/container_cache, then stop.
#
# CI runs this once per workflow run, in the `foundry` job of .github/workflows/main.yml, when the Actions cache
# has no zip for the build the run tests against. The e2e shards then restore the zip from the cache instead of
# each fetching it from foundryvtt.com at the same moment, which tripped its rate limit (HTTP 429, PR #540).
#
# Usage: scripts/prime-foundry-cache.sh <image> <build>   e.g. ghcr.io/felddy/foundryvtt:14.371 14.371
# Needs FOUNDRY_USERNAME + FOUNDRY_ACCOUNT_PASSWORD (or a FOUNDRY_RELEASE_URL that has not expired yet).
set -euo pipefail

IMAGE="${1:?usage: prime-foundry-cache.sh <image> <build>}"
BUILD="${2:?usage: prime-foundry-cache.sh <image> <build>}"
DATA_DIR="${FOUNDRY_DATA_DIR:?FOUNDRY_DATA_DIR must be set}"
CACHE_DIR="$DATA_DIR/container_cache"
ZIP="$CACHE_DIR/foundryvtt-${BUILD}.zip"
NAME=foundry-prime

if [[ -z "${FOUNDRY_USERNAME:-}" && -z "${FOUNDRY_RELEASE_URL:-}" ]]; then
  echo "No Foundry download credentials (FOUNDRY_USERNAME / FOUNDRY_RELEASE_URL)." >&2
  exit 1
fi

mkdir -p "$CACHE_DIR"
# felddy/foundryvtt runs as uid:gid 1000:1000 and needs to write /data (see scripts/start-foundry.sh).
sudo chown -R 1000:1000 "$DATA_DIR"

ENV_ARGS=(-e "FOUNDRY_TELEMETRY=false" -e "CONTAINER_CACHE=/data/container_cache")
[[ -n "${FOUNDRY_USERNAME:-}" ]] && ENV_ARGS+=(-e "FOUNDRY_USERNAME=${FOUNDRY_USERNAME}")
[[ -n "${FOUNDRY_ACCOUNT_PASSWORD:-}" ]] && ENV_ARGS+=(-e "FOUNDRY_PASSWORD=${FOUNDRY_ACCOUNT_PASSWORD}")
[[ -n "${FOUNDRY_RELEASE_URL:-}" ]] && ENV_ARGS+=(-e "FOUNDRY_RELEASE_URL=${FOUNDRY_RELEASE_URL}")

cleanup() { sudo docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "Downloading Foundry ${BUILD} into ${CACHE_DIR} with ${IMAGE}..."
sudo docker rm -f "$NAME" >/dev/null 2>&1 || true
sudo docker run -d --name "$NAME" -v "${DATA_DIR}:/data" "${ENV_ARGS[@]}" "$IMAGE" >/dev/null

# The image downloads the zip into the cache before it installs and starts Foundry. A zip that passes
# `unzip -t` is complete; the server it goes on to start is not needed here.
for _ in $(seq 1 150); do
  if [[ -f "$ZIP" ]] && unzip -tq "$ZIP" >/dev/null 2>&1; then
    echo "Cached $(du -h "$ZIP" | cut -f1) Foundry ${BUILD} release."
    exit 0
  fi
  if [[ "$(sudo docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null)" != "true" ]]; then
    echo "The download container stopped before the zip was complete:" >&2
    sudo docker logs --tail 50 "$NAME" >&2 || true
    exit 1
  fi
  sleep 2
done

echo "Timed out waiting for ${ZIP}:" >&2
sudo docker logs --tail 50 "$NAME" >&2 || true
exit 1
