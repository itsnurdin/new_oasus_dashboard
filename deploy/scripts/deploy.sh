#!/usr/bin/env bash
# =====================================================================================================================
# Run only after the exact command was approved (R16). Run on the VM, from <checkout>/deploy.
# =====================================================================================================================
# Deploys git tag <tag> of new_oasus_dashboard as compose project oasus-v2:
#   checks -> git fetch --tags -> git checkout --detach <tag> -> compose config -> build -> up -d -> wait healthy.
# Run it in a quiet window (outside trading and rebalance) and watch load, memory and crypto_live read-only; abort at load
# above 3.5, available memory under 4 GB or crypto_live not healthy (docs/deployment/deploy-vm.md, Group 4).
# With compose.edge.yaml in COMPOSE_FILE it also checks the public edge: valid OASUS_EDGE_HOST, FRONTEND_ENVIRONMENT=production,
# OASUS_WEB_BIND=127.0.0.1 and free host ports 80/443 (unless the edge already runs). Helpers: scripts/edge-lib.sh.
# It never removes volumes, never prunes, never touches the old project dashboard2, never touches any database.
# .release-current / .release-previous change only after the new tag is healthy (first deploy: no .release-previous).
#
# Usage: ./scripts/deploy.sh v0.1.0
set -euo pipefail

PROJECT="oasus-v2"
WAIT_SECONDS="${WAIT_SECONDS:-180}"

die() { echo "deploy: $*" >&2; exit 1; }

[ "$#" -eq 1 ] || die "usage: $0 <git-tag>"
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
		|| die "with the edge overlay OASUS_WEB_BIND must stay 127.0.0.1 (got '$bind_value'); only the edge publishes ports 80 and 443"
	edge_ca="$(env_value OASUS_EDGE_ACME_CA)"
	[ -z "$edge_ca" ] || [[ "$edge_ca" =~ $EDGE_CA_RE ]] || die "OASUS_EDGE_ACME_CA in deploy/.env must be an https URL"
	edge_email="$(env_value OASUS_EDGE_ACME_EMAIL)"
	[ -z "$edge_email" ] || [[ "$edge_email" =~ $EDGE_EMAIL_RE ]] || die "OASUS_EDGE_ACME_EMAIL in deploy/.env is not a valid e-mail address"
	edge_cidr="$(env_value OASUS_EDGE_ALLOW_CIDR)"
	[ -z "$edge_cidr" ] || [[ "$edge_cidr" =~ $EDGE_CIDR_RE ]] || die "OASUS_EDGE_ALLOW_CIDR in deploy/.env must hold only space-separated CIDRs"
	if [ -z "$edge_ca" ] || [ "$edge_ca" = "$EDGE_STAGING_CA" ]; then
		echo "deploy: NOTE the ACME CA is the Let's Encrypt STAGING directory: browsers will not trust the certificate. After it worked set OASUS_EDGE_ACME_CA=https://acme-v02.api.letsencrypt.org/directory" >&2
	fi
	# Ports 80/443 must be free unless the edge container already holds them (redeploy).
	edge_running="$(docker ps --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=edge" --filter status=running --format '{{.Names}}' || true)"
	if [ -z "$edge_running" ]; then
		command -v ss >/dev/null || die "ss not found; cannot check that ports 80 and 443 are free"
		busy="$(ss -ltn | awk 'NR > 1 && $4 ~ /:(80|443)$/ {print $4}')"
		[ -z "$busy" ] || die "ports 80/443 are already bound on the host ($(printf '%s' "$busy" | tr '\n' ' ')); stop what holds them or pick another host"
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
docker compose -p "$PROJECT" build --pull || die "build failed; nothing was started and the release files are unchanged ($HINT)"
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
