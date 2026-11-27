#!/usr/bin/env bash
# =====================================================================================================================
# USER-RUN ONLY. Run by the user on the VM, from <checkout>/deploy. Claude never runs this script (R16).
# =====================================================================================================================
# Rolls compose project oasus-v2 back to a previous git tag (default: the tag in .release-previous) by re-running
# scripts/deploy.sh. With --stop it stops oasus-v2 instead (parallel run: the old stack keeps serving :3000).
# Never removes volumes or images and never touches the old project dashboard2.
#
# Usage: ./scripts/rollback.sh [<tag>]      ./scripts/rollback.sh --stop
set -euo pipefail

PROJECT="oasus-v2"
cd "$(dirname "$0")/.."

if [ "${1:-}" = "--stop" ]; then
	docker compose -p "$PROJECT" stop
	docker compose -p "$PROJECT" ps
	echo "rollback: oasus-v2 stopped (containers and images kept). Restart: docker compose -p $PROJECT start"
	exit 0
fi

TARGET="${1:-}"
if [ -z "$TARGET" ]; then
	[ -f .release-previous ] || { echo "rollback: no .release-previous; pass a tag" >&2; exit 1; }
	TARGET="$(cat .release-previous)"
fi
echo "rollback: redeploying $TARGET"
exec ./scripts/deploy.sh "$TARGET"
