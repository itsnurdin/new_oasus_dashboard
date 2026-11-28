#!/usr/bin/env bash
# Smoke test of compose project oasus-v2 with the password gate ON (D6). Run on the VM after scripts/deploy.sh, only
# after the exact command was approved (R16). Read-only: HTTP GET, one login POST, `docker compose ps` probes.
#
# Without a session: health must be 200, /api/sst/zones must be 401 and GET / must redirect to /login.
# With a tty: the password is read with `read -rs` from the tty, sent to curl on stdin, kept in a shell variable only
# (never argv, env, file or log). The session cookie sits in a mktemp jar (mode 600) that a trap removes. One login
# attempt, no retry (the limiter allows 10 per minute). Without a tty the authenticated checks are skipped.
#
# Usage: ./scripts/smoke.sh [base-url]     (default http://127.0.0.1:${OASUS_WEB_PORT:-3001})
#        ./scripts/smoke.sh --edge <host> [--port N] [--insecure]
#                                          (public HTTPS edge, compose.edge.yaml, https://<host>:3000; unauthenticated GETs only,
#                                           no password: https /api/health 200, https /api/sst/zones 401,
#                                           Strict-Transport-Security present on the page https://<host>:3000/login (the app sets
#                                           no HSTS on /api/*), edge container healthy when listed. There is no port 80 and
#                                           no http -> https redirect to check.)
#        --port N: the edge port, default 3000 (1-65535).
#        --insecure: staging phase only. The Let's Encrypt STAGING certificate is not trusted, so curl gets -k on the
#                    three https calls. The run cannot end in PASS then: it ends RESULT PARTIAL (staging certificate not
#                    verified), exit 2. Rerun without --insecure after the production certificate exists.
# Exit: 0 RESULT PASS (nothing failed, nothing skipped), 1 RESULT FAIL, 2 RESULT PARTIAL.
# SMOKE_UPSTREAM_BASE: where the data upstream answers (default http://127.0.0.1:8000, the dashboard2 backend on the
# VM); set it empty to skip that check. SMOKE_TTY_DEVICE: the terminal to read the password from (default /dev/tty).
set -euo pipefail

PROJECT="oasus-v2"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."
# shellcheck source=edge-lib.sh
. "$SCRIPT_DIR/edge-lib.sh"
EDGE_HOST=""
EDGE_INSECURE=0
EDGE_SMOKE_PORT="$EDGE_PORT"
if [ "${1:-}" = "--edge" ]; then
	smoke_usage() { echo "smoke: usage: $0 --edge <host> [--port N] [--insecure]" >&2; exit 1; }
	[ "$#" -ge 2 ] || smoke_usage
	edge_host_valid "$2" || { echo "smoke: --edge needs a lowercase hostname such as name.duckdns.org (no scheme, no port, not an IP)" >&2; exit 1; }
	EDGE_HOST="$2"
	shift 2
	port_seen=0
	while [ "$#" -gt 0 ]; do
		case "$1" in
			--insecure) EDGE_INSECURE=1; shift ;;
			--port)
				[ "$#" -ge 2 ] && [ "$port_seen" -eq 0 ] || smoke_usage
				[[ "$2" =~ ^[0-9]{1,5}$ ]] && [ "$((10#$2))" -ge 1 ] && [ "$((10#$2))" -le 65535 ] \
					|| { echo "smoke: --port needs a number from 1 to 65535 (got '$2')" >&2; exit 1; }
				EDGE_SMOKE_PORT="$((10#$2))"
				port_seen=1
				shift 2 ;;
			*) smoke_usage ;;
		esac
	done
	set --
fi
if [ -z "${OASUS_WEB_PORT:-}" ] && [ -f .env ]; then
	OASUS_WEB_PORT="$(grep -E '^OASUS_WEB_PORT=' .env | tail -n1 | cut -d= -f2- || true)"
fi
# compose.yaml requires OASUS_RELEASE_TAG; deploy/.env does not hold it.
export OASUS_RELEASE_TAG="${OASUS_RELEASE_TAG:-$(cat .release-current 2>/dev/null || echo unset)}"
BASE="${1:-http://127.0.0.1:${OASUS_WEB_PORT:-3001}}"
UPSTREAM_BASE="${SMOKE_UPSTREAM_BASE-http://127.0.0.1:8000}"
TTY_DEVICE="${SMOKE_TTY_DEVICE:-/dev/tty}"
fails=0
skipped=0
jar=""
trap '[ -z "$jar" ] || rm -f "$jar"' EXIT

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; fails=$((fails + 1)); }

# check <name> <url> <expected code> [body pattern] [curl args...]
check() {
	local name="$1" url="$2" expect="$3" pattern="${4:-}" out status body
	shift 4
	out="$(curl -sS --max-time 60 -w '\n%{http_code}' "$@" "$url" || true)"
	status="$(printf '%s' "$out" | tail -n1)"
	body="$(printf '%s' "$out" | sed '$d')"
	if [ "$status" = "$expect" ] && { [ -z "$pattern" ] || printf '%s' "$body" | grep -q "$pattern"; }; then
		pass "$name ($status)"
	else
		fail "$name (HTTP $status, expected $expect${pattern:+ with body \"$pattern\"})"
	fi
}

check_redirect_to_login() {
	local out code target
	out="$(curl -sS --max-time 60 -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/" || true)"
	code="${out%% *}"
	target="${out#* }"
	if [[ "$code" =~ ^30[1278]$ ]] && [[ "$target" =~ /login(\?.*)?$ ]]; then
		pass "GET / redirects to /login ($code)"
	else
		fail "GET / redirects to /login (got '$out')"
	fi
}

check_edge() {
	local host="$1" origin headers status
	local -a tls=()
	[ "$EDGE_INSECURE" -eq 0 ] || tls=(-k)
	origin="https://$host:$EDGE_SMOKE_PORT"
	check "edge health" "$origin/api/health" 200 '"status": *"ok"' ${tls[@]+"${tls[@]}"}
	headers="$(curl -sS --max-time 60 -D - -o /dev/null ${tls[@]+"${tls[@]}"} "$origin/api/sst/zones" || true)"
	status="$(printf '%s' "$headers" | head -n1 | awk '{print $2}' | tr -d '\r')"
	if [ "$status" = "401" ]; then
		pass "unauthenticated /api/sst/zones over https (401)"
	else
		fail "unauthenticated /api/sst/zones over https (HTTP ${status:-none}, expected 401)"
	fi
	# HSTS comes from web/src/proxy.ts, whose matcher excludes /api/*: read it from a page route.
	headers="$(curl -sS --max-time 60 -D - -o /dev/null ${tls[@]+"${tls[@]}"} "$origin/login" || true)"
	if printf '%s' "$headers" | grep -qi '^strict-transport-security:'; then
		pass "Strict-Transport-Security present"
	else
		fail "Strict-Transport-Security missing on /login (FRONTEND_ENVIRONMENT must be production behind the edge)"
	fi
	if docker compose -p "$PROJECT" ps --services 2>/dev/null | grep -qx edge; then
		state="$(docker compose -p "$PROJECT" ps edge --format '{{.Health}}')"
		if [ "$state" = "healthy" ]; then pass "edge container healthy"; else fail "edge container: $state"; fi
	fi
}

if [ -n "$EDGE_HOST" ]; then
	check_edge "$EDGE_HOST"
	if [ "$fails" -gt 0 ]; then echo "RESULT FAIL ($fails)"; exit 1; fi
	if [ "$EDGE_INSECURE" -eq 1 ]; then echo "RESULT PARTIAL (staging certificate not verified)"; exit 2; fi
	echo "RESULT PASS"
	exit 0
fi

check "web health"                     "$BASE/api/health"     200 '"status": *"ok"'
check "unauthenticated /api/sst/zones" "$BASE/api/sst/zones"  401 ''
check_redirect_to_login
if [ -n "$UPSTREAM_BASE" ]; then
	check "upstream crypto/newyork" "$UPSTREAM_BASE/api/v1/crypto/newyork" 200 ''
fi

if { : <"$TTY_DEVICE"; } 2>/dev/null; then
	jar="$(mktemp)"
	chmod 600 "$jar"
	printf 'Password for the dashboard gate (hidden, not stored): ' >&2
	IFS= read -rs pw <"$TTY_DEVICE" || true
	printf '\n' >&2
	pw="${pw//\\/\\\\}"
	pw="${pw//\"/\\\"}"
	status="$(printf '{"password":"%s"}' "$pw" | curl -sS --max-time 60 -o /dev/null -w '%{http_code}' -c "$jar" \
		-H 'Content-Type: application/json' --data-binary @- "$BASE/api/session" || true)"
	unset pw
	if [ "$status" = "204" ]; then
		pass "login (204)"
		check "sst zones via BFF"   "$BASE/api/sst/zones" 200 '"zones"' -b "$jar"
		check "sst grouped 7-8 Sep" "$BASE/api/sst/grouped?date_filter=2026-09-08&zone=Zone%201" 200 '"pairs_count"' -b "$jar"
		check "pipeline peth 1 row" "$BASE/api/pipeline/peth?date_from=2026-09-01&date_to=2026-09-30&limit=1" 200 '"columns"' -b "$jar"
	else
		fail "login (HTTP $status; not retried)"
	fi
else
	echo "SKIP  authenticated checks (no tty for the password)"
	skipped=$((skipped + 1))
fi

if docker compose -p "$PROJECT" ps --services | grep -qx api; then
	state="$(docker compose -p "$PROJECT" ps api --format '{{.Health}}')"
	if [ "$state" = "healthy" ]; then pass "api container healthy (/ready probe)"; else fail "api container: $state"; fi
fi

if [ "$fails" -gt 0 ]; then echo "RESULT FAIL ($fails)"; exit 1; fi
if [ "$skipped" -gt 0 ]; then echo "RESULT PARTIAL (authenticated checks skipped)"; exit 2; fi
echo "RESULT PASS"
