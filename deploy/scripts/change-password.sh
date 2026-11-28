#!/usr/bin/env bash
# Change the dashboard gate password on the VM. Run it on YOUR Mac (not on the VM), in a terminal:
#   deploy/scripts/change-password.sh [<ssh-host>]        (default host: oasusserver)
# - Asks for the new password twice (read -rs from /dev/tty), minimum 20 characters. It never travels as plain text:
#   the scrypt hash is made here (web/scripts/hash-password.mjs) and only the hash goes over ssh.
# - Also rotates FRONTEND_SESSION_SECRET, so every existing login is signed out.
# - On the VM: backs up deploy/.env (mode 600), swaps the two lines, recreates ONLY the web container, waits for healthy.
#   If it does not become healthy, the backup is restored and web is recreated again.
# Test-only hook: OASUS_CHANGE_PW_TEST=1 OASUS_CHANGE_PW_TEST_FD=3 reads the password from fd 3.
set -euo pipefail
MIN_LENGTH=20
die() { echo "change-password: $*" >&2; exit 1; }

[ "$#" -le 1 ] || die "usage: $0 [<ssh-host>]"
host="${1:-oasusserver}"
[[ "$host" =~ ^[A-Za-z0-9._-]+$ ]] || die "ssh host must be a plain name"
REMOTE_DIR="${OASUS_REMOTE_DIR:-/home/admin/oasus-v2/deploy}"

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HASH_SCRIPT="$ROOT/web/scripts/hash-password.mjs"
[ -f "$HASH_SCRIPT" ] || die "web/scripts/hash-password.mjs not found; run from a complete checkout"
command -v node >/dev/null || die "node not found"
command -v openssl >/dev/null || die "openssl not found"

if [ -n "${OASUS_CHANGE_PW_TEST_FD:-}" ]; then
	[ "${OASUS_CHANGE_PW_TEST:-}" = "1" ] || die "the fd hook is test-only; it needs OASUS_CHANGE_PW_TEST=1"
	[ "$OASUS_CHANGE_PW_TEST_FD" = "3" ] || die "the test hook accepts only fd 3"
	read -r password <&3 || true
	confirm="$password"
else
	exec 4</dev/tty || die "no terminal for the password prompt"
	printf 'New gate password (min %s characters, hidden): ' "$MIN_LENGTH" >&2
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
[ "${#secret}" -ge 32 ] || die "session secret too short"

# shellcheck disable=SC2016  # the $ are for the REMOTE shell
remote='set -eu
cd "'"$REMOTE_DIR"'"
umask 077
new="$(cat)"
[ -f .env ] || { echo "no .env in $PWD" >&2; exit 1; }
bak=".env.bak-$(date +%Y%m%d%H%M%S)"
cp -p .env "$bak"
{ grep -vE "^(FRONTEND_OASUS_ACCESS_HASH|FRONTEND_SESSION_SECRET)=" .env; printf "%s\n" "$new"; } > .env.new
chmod 600 .env.new
mv .env.new .env
export OASUS_RELEASE_TAG="$(cat .release-current)"
recreate() { docker compose up -d --no-build --no-deps --force-recreate web >/dev/null 2>&1; }
healthy() { for _ in $(seq 1 30); do [ "$(docker inspect -f "{{.State.Health.Status}}" oasus-v2-web-1 2>/dev/null)" = healthy ] && return 0; sleep 2; done; return 1; }
if recreate && healthy; then echo "remote: web recreated and healthy (backup $bak)"; else
  echo "remote: web NOT healthy, restoring $bak" >&2; cp -p "$bak" .env; recreate || true; healthy || true; exit 1; fi'

printf '%s\n' "FRONTEND_OASUS_ACCESS_HASH='$hash'" "FRONTEND_SESSION_SECRET=$secret" | ssh "$host" "$remote"
echo "change-password: done. Log in with the new password; old sessions are signed out." >&2
