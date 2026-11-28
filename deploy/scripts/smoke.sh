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
# Exit: 0 RESULT PASS (nothing failed, nothing skipped), 1 RESULT FAIL, 2 RESULT PARTIAL.
# SMOKE_UPSTREAM_BASE: where the data upstream answers (default http://127.0.0.1:8000, the dashboard2 backend on the
# VM); set it empty to skip that check. SMOKE_TTY_DEVICE: the terminal to read the password from (default /dev/tty).
set -euo pipefail

PROJECT="oasus-v2"
cd "$(dirname "$0")/.."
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
