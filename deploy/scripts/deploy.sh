#!/usr/bin/env bash
# =====================================================================================================================
# USER-RUN ONLY. Run by the user on the VM, from <checkout>/deploy. Claude never runs this script (R16).
# =====================================================================================================================
# Deploys git tag <tag> of new_oasus_dashboard as compose project oasus-v2:
#   checks -> git fetch --tags -> git checkout --detach <tag> -> compose config -> build -> up -d -> wait healthy.
# It never removes volumes, never prunes, never touches the old project dashboard2, never touches any database.
# The previously deployed tag is kept in .release-previous for scripts/rollback.sh.
#
# Usage: ./scripts/deploy.sh v0.1.0
set -euo pipefail

PROJECT="oasus-v2"
WAIT_SECONDS="${WAIT_SECONDS:-180}"

die() { echo "deploy: $*" >&2; exit 1; }

[ "$#" -eq 1 ] || die "usage: $0 <git-tag>"
TAG="$1"
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$ ]] || die "tag must look like v1.2.3 (got '$TAG')"

cd "$(dirname "$0")/.."
[ -f compose.yaml ] || die "run from the repo's deploy/ folder"
[ -f .env ] || die "deploy/.env is missing (copy env.example and fill it on the VM)"
command -v docker >/dev/null || die "docker not found"

# Fail-closed gate pre-check (decision D6). Reads only whether the values exist and how long the secret is; it never
# prints a value. The web app repeats these rules at start and refuses to run without them.
env_value() { grep -E "^$1=" .env | tail -n1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]\$//" || true; }
[ -n "$(env_value FRONTEND_OASUS_ACCESS_HASH)" ] || die "FRONTEND_OASUS_ACCESS_HASH is empty in deploy/.env (bun run hash:password)"
secret_value="$(env_value FRONTEND_SESSION_SECRET)"
[ "${#secret_value}" -ge 32 ] || die "FRONTEND_SESSION_SECRET in deploy/.env must have at least 32 characters"
unset secret_value
[ "$(env_value FRONTEND_AUTH_DISABLED)" != "true" ] || die "FRONTEND_AUTH_DISABLED=true is for local development only; remove it from deploy/.env"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
	die "the checkout has local changes; the VM build must come from a clean tag (see docs/deployment/deploy-vm.md)"
fi

git fetch --tags --quiet origin
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null || die "tag $TAG does not exist on origin"

CURRENT="$(git describe --tags --exact-match 2>/dev/null || git rev-parse --short HEAD)"
echo "deploy: current $CURRENT -> target $TAG"
printf '%s\n' "$CURRENT" > .release-previous

git checkout --quiet --detach "$TAG"
export OASUS_RELEASE_TAG="$TAG"

docker compose -p "$PROJECT" config --quiet || die "compose config failed (missing value in deploy/.env?)"
docker compose -p "$PROJECT" build --pull
docker compose -p "$PROJECT" up -d --remove-orphans

echo "deploy: waiting up to ${WAIT_SECONDS}s for healthy containers"
deadline=$(( $(date +%s) + WAIT_SECONDS ))
while :; do
	unhealthy="$(docker compose -p "$PROJECT" ps --format '{{.Name}} {{.Health}}' | awk '$2 != "healthy" {print $1}')"
	[ -z "$unhealthy" ] && break
	if [ "$(date +%s)" -ge "$deadline" ]; then
		docker compose -p "$PROJECT" ps
		die "not healthy after ${WAIT_SECONDS}s: $unhealthy (rollback: ./scripts/rollback.sh $CURRENT)"
	fi
	sleep 5
done

printf '%s\n' "$TAG" > .release-current
docker compose -p "$PROJECT" ps
echo "deploy: $TAG is up. Next: ./scripts/smoke.sh"
