#!/usr/bin/env bash
# =====================================================================================================================
# Run by the USER on the Mac, in their own terminal. Claude never runs it with a real password (R4, R16).
# =====================================================================================================================
# Builds the body of deploy/.env and prints it to STDOUT only. Nothing is written to disk. Prompts and messages go to
# stderr. Pipe it to the VM (docs/deployment/deploy-vm.md, Group 3):
#   deploy/scripts/make-env-local.sh [<edge-host>] | ssh oasusserver "umask 077; cat > <checkout>/deploy/.env.new && ..."
#
# - Optional argument <edge-host> (or OASUS_EDGE_HOST in the environment; on a terminal it is asked after the tty check,
#   empty answer = no edge): a DuckDNS hostname such as name.duckdns.org. With it the body enables compose.edge.yaml, sets
#   FRONTEND_ENVIRONMENT=production and adds OASUS_EDGE_HOST / OASUS_EDGE_ACME_CA (Let's Encrypt STAGING) / OASUS_EDGE_ACME_EMAIL.
#   Without it the body is the loopback tunnel run, unchanged. The hostname is not a secret. The DuckDNS token (DNS-01, the
#   edge listens on 3000 only) is NEVER part of this body: it goes to deploy/secrets/duckdns_token with put-duckdns-token.sh.
#   OASUS_EDGE_UID (owner of that file, default 10001) and OASUS_EDGE_BIND are left out; the operator sets them if needed.
# - Asks for the gate password twice (read -rs from /dev/tty), minimum 20 characters.
# - Hashes it with web/scripts/hash-password.mjs, which reads the password from stdin (never argv).
# - Draws FRONTEND_SESSION_SECRET with `openssl rand -base64 48` (url-safe, 64 characters).
# - The password lives in one shell variable. It is never exported, never in argv, never in a child's environment.
# - Refuses to print to a terminal: the body holds the hash and the session secret.
#
# Test-only hook (used by scripts/make-env-local.test.mjs and web/tests/unit/lib/auth/make-env-local.test.ts):
#   OASUS_MAKE_ENV_TEST=1 OASUS_MAKE_ENV_TEST_PASSWORD_FD=3 ./make-env-local.sh 3<<<"<password>"
# reads the password (one line, used for both entries) from fd 3 instead of /dev/tty. The hook is refused unless
# OASUS_MAKE_ENV_TEST=1 is set as well, and only fd 3 is accepted.
set -euo pipefail

MIN_LENGTH=20
SECRET_MIN_LENGTH=32

die() { echo "make-env-local: $*" >&2; exit 1; }

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=edge-lib.sh
. "$SCRIPT_DIR/edge-lib.sh"

[ "$#" -le 1 ] || die "usage: $0 [<edge-host>]"
edge_host="${1-${OASUS_EDGE_HOST:-}}"
[ -z "$edge_host" ] || edge_host_valid "$edge_host" \
	|| die "OASUS_EDGE_HOST must be a lowercase hostname such as name.duckdns.org (no scheme, no port, not an IP)"

ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
HASH_SCRIPT="$ROOT/web/scripts/hash-password.mjs"
[ -f "$HASH_SCRIPT" ] || die "web/scripts/hash-password.mjs not found; run from a complete checkout"
command -v node >/dev/null || die "node not found"
command -v openssl >/dev/null || die "openssl not found"

if [ -n "${OASUS_MAKE_ENV_TEST_PASSWORD_FD:-}" ]; then
	[ "${OASUS_MAKE_ENV_TEST:-}" = "1" ] || die "OASUS_MAKE_ENV_TEST_PASSWORD_FD is a test-only hook; it needs OASUS_MAKE_ENV_TEST=1"
	[ "$OASUS_MAKE_ENV_TEST_PASSWORD_FD" = "3" ] || die "the test hook accepts only fd 3"
	{ true <&3; } 2>/dev/null || die "fd 3 is not open"
	read -r password <&3 || true
	confirm="$password"
else
	[ ! -t 1 ] || die "stdout is a terminal; pipe the output (it holds the hash and the session secret)"
	exec 4</dev/tty || die "no terminal for the password prompt"
	if [ -z "$edge_host" ]; then
		printf 'Public DuckDNS hostname for the HTTPS edge (empty = no edge, tunnel run only): ' >&2
		read -r edge_host <&4 || true
	fi
	[ -z "$edge_host" ] || edge_host_valid "$edge_host" || die "OASUS_EDGE_HOST must be a lowercase hostname such as name.duckdns.org (no scheme, no port, not an IP)"
	printf 'Gate password (min %s characters, hidden): ' "$MIN_LENGTH" >&2
	read -rs password <&4 || true
	printf '\nRepeat the password: ' >&2
	read -rs confirm <&4 || true
	printf '\n' >&2
	exec 4<&-
fi

[ "$password" = "$confirm" ] || die "the two entries differ"
[ "${#password}" -ge "$MIN_LENGTH" ] || die "the password must have at least $MIN_LENGTH characters"

hash="$(printf '%s\n' "$password" | node "$HASH_SCRIPT")" || die "hashing failed"
unset password confirm
[[ "$hash" == scrypt\$*\$* ]] || die "unexpected hash format"
[[ "$hash" != *"'"* ]] || die "hash holds a single quote"

secret="$(openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n')" || die "openssl failed"
[ "${#secret}" -ge "$SECRET_MIN_LENGTH" ] || die "session secret shorter than $SECRET_MIN_LENGTH characters"

if [ -n "$edge_host" ]; then
	compose_file='compose.yaml:compose.edge.yaml'
	environment='production'
else
	compose_file='compose.yaml'
	environment='loopback'
fi
printf '%s\n' \
	"COMPOSE_FILE=$compose_file" \
	'OASUS_WEB_PORT=3001' \
	'OASUS_WEB_BIND=127.0.0.1' \
	"FRONTEND_ENVIRONMENT=$environment" \
	'FRONTEND_OASUS_API_URL=http://dashboard2-backend:8000/api/v1' \
	'OASUS_OLD_STACK_NETWORK=dashboard2-network' \
	"FRONTEND_OASUS_ACCESS_HASH='$hash'" \
	"FRONTEND_SESSION_SECRET=$secret" \
	'FRONTEND_UPSTREAM_TIMEOUT_MS=30000'
if [ -n "$edge_host" ]; then
	printf '%s\n' \
		"OASUS_EDGE_HOST=$edge_host" \
		"OASUS_EDGE_ACME_CA=$EDGE_STAGING_CA" \
		'OASUS_EDGE_ACME_EMAIL='
fi
echo "make-env-local: env body written to stdout (hash and session secret not shown here)" >&2
if [ -n "$edge_host" ]; then
	echo "make-env-local: the edge (https://$edge_host:3000) also needs the DuckDNS token in deploy/secrets/duckdns_token on the VM: run deploy/scripts/put-duckdns-token.sh | ssh ... (docs/deployment/deploy-vm.md)" >&2
fi
