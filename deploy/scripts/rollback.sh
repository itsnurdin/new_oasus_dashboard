#!/usr/bin/env bash
# =====================================================================================================================
# Run only after the exact command was approved (R16). Run on the VM, from <checkout>/deploy.
# =====================================================================================================================
# Rolls compose project oasus-v2 back to a previous git tag (default: the tag in .release-previous) by re-running
# scripts/deploy.sh. With --stop it stops oasus-v2 instead (parallel run: the old stack keeps serving :3000);
# --start starts the stopped containers again.
# Never removes volumes or images and never touches the old project dashboard2.
#
# Usage: ./scripts/rollback.sh [<tag>]      ./scripts/rollback.sh --stop      ./scripts/rollback.sh --start
set -euo pipefail

PROJECT="oasus-v2"
cd "$(dirname "$0")/.."

# compose.yaml requires OASUS_RELEASE_TAG, so stop/start need it too (deploy/.env does not hold it).
export OASUS_RELEASE_TAG="${OASUS_RELEASE_TAG:-$(cat .release-current 2>/dev/null || echo unset)}"

if [ "${1:-}" = "--stop" ]; then
	docker compose -p "$PROJECT" stop
	docker compose -p "$PROJECT" ps -a
	echo "rollback: oasus-v2 stopped (containers and images kept). Restart: ./scripts/rollback.sh --start"
	exit 0
fi

if [ "${1:-}" = "--start" ]; then
	docker compose -p "$PROJECT" start
	docker compose -p "$PROJECT" ps -a
	exit 0
fi

TARGET="${1:-}"
if [ -z "$TARGET" ]; then
	[ -f .release-previous ] || { echo "rollback: first deploy, nothing to roll back to; use --stop (or pass a tag)" >&2; exit 1; }
	TARGET="$(cat .release-previous)"
fi
echo "rollback: redeploying $TARGET"
exec ./scripts/deploy.sh "$TARGET"
