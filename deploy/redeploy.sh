#!/bin/sh
# Pulls the latest committed code and rebuilds/restarts only the services
# whose image changed. Run from the repo root on the VPS:
#   ./deploy/redeploy.sh
#
# Safe to run repeatedly — `up -d` only touches containers whose config or
# image actually changed; mysql's data volume is untouched either way.

set -eu

cd "$(dirname "$0")/.."

git pull --ff-only
docker compose build
docker compose up -d
docker image prune -f

echo "Deployed $(git rev-parse --short HEAD)."
