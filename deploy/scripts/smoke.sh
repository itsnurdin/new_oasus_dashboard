#!/usr/bin/env bash
# Smoke test of compose project oasus-v2. Read-only: HTTP GET and `docker compose ps/exec` probes only.
# Safe to run by the user on the VM after scripts/deploy.sh, or by Claude when it only GETs a URL.
#
# Usage: ./scripts/smoke.sh [base-url]     (default http://127.0.0.1:${OASUS_WEB_PORT:-3001})
set -euo pipefail

PROJECT="oasus-v2"
cd "$(dirname "$0")/.."
if [ -z "${OASUS_WEB_PORT:-}" ] && [ -f .env ]; then
	OASUS_WEB_PORT="$(grep -E '^OASUS_WEB_PORT=' .env | tail -n1 | cut -d= -f2- || true)"
fi
BASE="${1:-http://127.0.0.1:${OASUS_WEB_PORT:-3001}}"
fails=0

check() {
	local name="$1" path="$2" expect="$3"
	local body status
	body="$(curl -sS --max-time 60 -w '\n%{http_code}' "$BASE$path" || true)"
	status="$(printf '%s' "$body" | tail -n1)"
	body="$(printf '%s' "$body" | sed '$d')"
	if [ "$status" = "200" ] && printf '%s' "$body" | grep -q "$expect"; then
		echo "PASS  $name ($status)"
	else
		echo "FAIL  $name (HTTP $status, expected body to contain '$expect')"
		fails=$((fails + 1))
	fi
}

check "web health"              "/api/health"                                         '"status"'
check "sst zones via BFF"       "/api/sst/zones"                                      '"zones"'
check "sst grouped 7-8 Sep"     "/api/sst/grouped?date_filter=2026-09-08&zone=Zone%201" '"pairs_count"'
check "pipeline peth 1 row"     "/api/pipeline/peth?date_from=2026-09-01&date_to=2026-09-30&limit=1" '"columns"'

if docker compose -p "$PROJECT" ps --services 2>/dev/null | grep -qx api; then
	state="$(docker compose -p "$PROJECT" ps api --format '{{.Health}}')"
	if [ "$state" = "healthy" ]; then echo "PASS  api container healthy (/ready probe)"; else echo "FAIL  api container: $state"; fails=$((fails + 1)); fi
fi

if [ "$fails" -eq 0 ]; then echo "RESULT PASS"; else echo "RESULT FAIL ($fails)"; exit 1; fi
