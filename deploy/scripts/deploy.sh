#!/usr/bin/env bash
# =====================================================================================================================
# Run only after the exact command was approved (R16). Run on the VM, from <checkout>/deploy.
# =====================================================================================================================
# Deploys git tag <tag> of new_oasus_dashboard as compose project oasus-v2:
#   checks -> git fetch --tags -> git checkout --detach <tag> -> compose config -> build -> up -d -> wait healthy.
# Run it in a quiet window (outside trading and rebalance) and watch load, memory and crypto_live read-only; abort at load
# above 3.5, available memory under 4 GB or crypto_live not healthy (docs/deployment/deploy-vm.md, Group 4).
# With compose.edge.yaml in COMPOSE_FILE it also checks the public edge: valid OASUS_EDGE_HOST, FRONTEND_ENVIRONMENT=production,
# OASUS_WEB_BIND=127.0.0.1, the DuckDNS token file deploy/secrets/duckdns_token (regular file, mode 600, owned by
# OASUS_EDGE_UID, one UUID line; never printed) and host port 3000 free (unless the edge already runs). The old dashboard must
# have been moved to 127.0.0.1:3000 first. The edge image is built by `compose build`. Helpers: scripts/edge-lib.sh.
# It never removes volumes, never prunes, never touches the old project dashboard2, never touches any database.
# .release-current / .release-previous change only after the new tag is healthy (first deploy: no .release-previous).
#
# --build-only: checks, checkout and build only (no port-3000 check, no up, no release files). Run it BEFORE the old dashboard
# is moved, so the long first build (xcaddy Go compile + next build) does not sit inside the port-3000 outage. The build
# runs one service at a time (web, then the others), never in parallel, because the host has no swap and runs crypto_live.
#
# Usage: ./scripts/deploy.sh [--build-only] v0.1.0
set -euo pipefail

PROJECT="oasus-v2"
WAIT_SECONDS="${WAIT_SECONDS:-180}"

die() { echo "deploy: $*" >&2; exit 1; }

BUILD_ONLY=""
if [ "${1:-}" = "--build-only" ]; then BUILD_ONLY=1; shift; fi
[ "$#" -eq 1 ] || die "usage: $0 [--build-only] <git-tag>"
TAG="$1"
TAG_RE='^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$'
[[ "$TAG" =~ $TAG_RE ]] || die "tag must look like v1.2.3 (got '$TAG')"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."
[ -f compose.yaml ] || die "run from the repo's deploy/ folder"
[ -f .env ] || die "deploy/.env is missing (copy env.example and fill it on the VM)"
command -v docker >/dev/null || die "docker not found"
# shellcheck source=edge-lib.sh
. "$SCRIPT_DIR/edge-lib.sh"

# Fail-closed gate pre-check (decision D6). Reads only whether the values exist, their shape and the secret length; it
# never prints a value. The web app repeats these rules at start and refuses to run without them.
CR="$(printf '\r')"
grep -q "$CR" .env && die "deploy/.env has CRLF line endings; save it with LF"
env_mode="$(stat -c %a .env 2>/dev/null || stat -f %Lp .env)"
[ "$env_mode" = "600" ] || die "deploy/.env must have mode 600 (chmod 600 deploy/.env)"
env_value() { grep -E "^$1=" .env | tail -n1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]\$//" || true; }
hash_value="$(env_value FRONTEND_OASUS_ACCESS_HASH)"
[ -n "$hash_value" ] || die "FRONTEND_OASUS_ACCESS_HASH is empty in deploy/.env (bun run hash:password)"
[[ "$hash_value" == scrypt\$*\$* ]] || die "FRONTEND_OASUS_ACCESS_HASH in deploy/.env must look like scrypt\$<salt>\$<hash>"
unset hash_value
secret_value="$(env_value FRONTEND_SESSION_SECRET)"
[ "${#secret_value}" -ge 32 ] || die "FRONTEND_SESSION_SECRET in deploy/.env must have at least 32 characters"
unset secret_value
[ "$(env_value FRONTEND_AUTH_DISABLED)" != "true" ] || die "FRONTEND_AUTH_DISABLED=true is for local development only; remove it from deploy/.env"
bind_value="$(env_value OASUS_WEB_BIND)"
environment_value="$(env_value FRONTEND_ENVIRONMENT)"
# The edge overlay (compose.edge.yaml) makes the dashboard public over HTTPS. COMPOSE_FILE from the caller wins over
# deploy/.env, as it does for compose itself.
compose_files="${COMPOSE_FILE:-$(env_value COMPOSE_FILE)}"
if [[ "$compose_files" == *compose.edge.yaml* ]]; then
	edge_host="$(env_value OASUS_EDGE_HOST)"
	edge_host_valid "$edge_host" \
		|| die "OASUS_EDGE_HOST in deploy/.env must be a lowercase hostname such as name.duckdns.org (no scheme, no port, not an IP), got '${edge_host:-empty}'"
	[ "$environment_value" = "production" ] \
		|| die "the edge overlay is public: FRONTEND_ENVIRONMENT must be production (loopback has no Secure cookie and no HSTS and must never face the internet), got '${environment_value:-empty}'"
	[ -z "$bind_value" ] || [ "$bind_value" = "127.0.0.1" ] \
		|| die "with the edge overlay OASUS_WEB_BIND must stay 127.0.0.1 (got '$bind_value'); only the edge publishes a public port (3000)"
	edge_ca="$(env_value OASUS_EDGE_ACME_CA)"
	[ -z "$edge_ca" ] || [[ "$edge_ca" =~ $EDGE_CA_RE ]] || die "OASUS_EDGE_ACME_CA in deploy/.env must be an https URL"
	edge_email="$(env_value OASUS_EDGE_ACME_EMAIL)"
	[ -z "$edge_email" ] || [[ "$edge_email" =~ $EDGE_EMAIL_RE ]] || die "OASUS_EDGE_ACME_EMAIL in deploy/.env is not a valid e-mail address"
	edge_cidr="$(env_value OASUS_EDGE_ALLOW_CIDR)"
	[ -z "$edge_cidr" ] || [[ "$edge_cidr" =~ $EDGE_CIDR_RE ]] || die "OASUS_EDGE_ALLOW_CIDR in deploy/.env must hold only space-separated CIDRs"
	if [ -z "$edge_ca" ] || [ "$edge_ca" = "$EDGE_STAGING_CA" ]; then
		echo "deploy: NOTE the ACME CA is the Let's Encrypt STAGING directory: browsers will not trust the certificate. After it worked set OASUS_EDGE_ACME_CA=https://acme-v02.api.letsencrypt.org/directory" >&2
	fi
	# The DuckDNS token (DNS-01) and the uid the edge runs as. The token content is never printed.
	edge_uid="${OASUS_EDGE_UID:-$(env_value OASUS_EDGE_UID)}"
	edge_uid="${edge_uid:-10001}"
	[[ "$edge_uid" =~ $EDGE_UID_RE ]] || die "OASUS_EDGE_UID must be a positive number, never 0/root (got '$edge_uid')"
	secret_problem="$(edge_secret_check "$EDGE_SECRET_FILE" "$edge_uid" 2>&1)" || die "$secret_problem; nothing was built"
	export OASUS_EDGE_UID="$edge_uid"
	edge_bind="$(env_value OASUS_EDGE_BIND)"
	[ -z "$edge_bind" ] || edge_bind_valid "$edge_bind" || die "OASUS_EDGE_BIND in deploy/.env must be one IPv4 address (the VM private address), got '$edge_bind'"
	# Host port 3000 must be free unless the edge container already holds it (redeploy). The old dashboard (nginx container
	# dashboard2-frontend) publishes 0.0.0.0:3000 today and has to be moved to 127.0.0.1:3000 first (approved step).
	edge_running="$(docker ps --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=edge" --filter status=running --format '{{.Names}}' || true)"
	if [ -z "$edge_running" ] && [ -z "$BUILD_ONLY" ]; then
		command -v ss >/dev/null || die "ss not found; cannot check that port $EDGE_PORT is free"
		listeners="$(ss -ltn | awk -v p=":$EDGE_PORT" 'NR > 1 && substr($4, length($4) - length(p) + 1) == p {print $4}')"
		busy=""
		if [ -z "$edge_bind" ]; then
			busy="$listeners"
		else
			busy="$(printf '%s\n' "$listeners" | grep -E "^(0\.0\.0\.0|\*|\[::\]|$(printf '%s' "$edge_bind" | sed 's/\./\\./g')):$EDGE_PORT$" || true)"
		fi
		if [ -n "$busy" ]; then
			wildcard="$(printf '%s\n' "$busy" | grep -E '^(0\.0\.0\.0|\*|\[::\]):' || true)"
			if [ -n "$wildcard" ] || [ -n "$edge_bind" ]; then
				die "port $EDGE_PORT is already bound on the host ($(printf '%s' "$busy" | tr '\n' ' ')). If this is the old dashboard (dashboard2-frontend on 0.0.0.0:3000), run the approved step first: move the old dashboard to 127.0.0.1:3000 (docs/deployment/deploy-vm.md). Nothing was built"
			fi
			die "port $EDGE_PORT is held on $(printf '%s' "$busy" | tr '\n' ' '): on Linux a wildcard bind (0.0.0.0:$EDGE_PORT) fails next to a bind on 127.0.0.1:$EDGE_PORT. Set OASUS_EDGE_BIND=<VM private address> in deploy/.env so the edge binds only that address (docs/deployment/deploy-vm.md). Nothing was built"
		fi
	fi
else
	case "$environment_value" in
		loopback)
			# loopback turns off Secure cookies and HSTS (plain-http tunnel). It is safe only on 127.0.0.1.
			[ -z "$bind_value" ] || [ "$bind_value" = "127.0.0.1" ] \
				|| die "FRONTEND_ENVIRONMENT=loopback needs OASUS_WEB_BIND=127.0.0.1 (got '$bind_value'); it has no Secure cookie and no HSTS"
			;;
		production)
			echo "deploy: WARNING FRONTEND_ENVIRONMENT=production sets Secure cookies and HSTS; over a plain-http SSH tunnel login fails. Use it only behind TLS (cutover); the P4 tunnel run uses loopback" >&2
			;;
		*) die "FRONTEND_ENVIRONMENT in deploy/.env must be loopback (P4 tunnel run) or production (behind TLS), got '${environment_value:-empty}'" ;;
	esac
	if [ -n "$bind_value" ] && [ "$bind_value" != "127.0.0.1" ]; then
		echo "deploy: WARNING OASUS_WEB_BIND is '$bind_value', not 127.0.0.1; the login limiter trusts X-Forwarded-For" >&2
	fi
fi

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
	die "the checkout has local changes; the VM build must come from a clean tag (see docs/deployment/deploy-vm.md)"
fi

git fetch --tags --quiet origin
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null || die "tag $TAG does not exist on origin"

PREV="$(cat .release-current 2>/dev/null || true)"
echo "deploy: last good release '${PREV:-none}' -> target $TAG"
if [[ "$PREV" =~ $TAG_RE ]]; then
	HINT="rollback: ./scripts/rollback.sh $PREV"
else
	HINT="first deploy: ./scripts/rollback.sh --stop"
fi

git checkout --quiet --detach "$TAG"
export OASUS_RELEASE_TAG="$TAG"

docker compose -p "$PROJECT" config --quiet || die "compose config failed (missing value in deploy/.env?)"
# One service at a time (web first): next build and the xcaddy Go compile must not run together on this host.
services="$(docker compose -p "$PROJECT" config --services)" || die "compose config --services failed"
ordered="$(printf '%s\n' "$services" | grep -x web || true)
$(printf '%s\n' "$services" | grep -vx web || true)"
for svc in $ordered; do
	docker compose -p "$PROJECT" build --pull "$svc" || die "build of $svc failed; nothing was started and the release files are unchanged ($HINT)"
done
if [ -n "$BUILD_ONLY" ]; then
	echo "deploy: build-only done for $TAG. Next (after the old dashboard moved): ./scripts/deploy.sh $TAG"
	exit 0
fi
docker compose -p "$PROJECT" up -d --remove-orphans || die "up -d failed; the release files are unchanged ($HINT)"

echo "deploy: waiting up to ${WAIT_SECONDS}s for healthy containers"
deadline=$(( $(date +%s) + WAIT_SECONDS ))
while :; do
	out="$(docker compose -p "$PROJECT" ps -a --format '{{.Name}} {{.Health}}' || true)"
	if [ -n "$out" ]; then
		unhealthy="$(printf '%s\n' "$out" | awk '$2 != "healthy" {print $1}')"
		[ -z "$unhealthy" ] && break
	else
		unhealthy="no containers listed"
	fi
	if [ "$(date +%s)" -ge "$deadline" ]; then
		docker compose -p "$PROJECT" ps -a || true
		die "not healthy after ${WAIT_SECONDS}s: $unhealthy ($HINT)"
	fi
	sleep 5
done

if [ -n "$PREV" ] && [ "$PREV" != "$TAG" ]; then printf '%s\n' "$PREV" > .release-previous; fi
printf '%s\n' "$TAG" > .release-current
docker compose -p "$PROJECT" ps
echo "deploy: $TAG is up. Next: ./scripts/smoke.sh"
