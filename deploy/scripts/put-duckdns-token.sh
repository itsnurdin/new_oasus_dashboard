#!/usr/bin/env bash
# =====================================================================================================================
# Run by the USER on the Mac, in their own terminal. Claude never runs it with a real token (R4, R16).
# =====================================================================================================================
# Reads the DuckDNS token (a UUID) with `read -rs` from /dev/tty and prints it to STDOUT only. Nothing is written to disk.
# Prompts and messages go to stderr. Pipe it to the VM so the token travels only over ssh and ends in one file, mode 600:
#   deploy/scripts/put-duckdns-token.sh | ssh oasusserver "umask 077; mkdir -p /home/admin/oasus-v2/deploy/secrets && \
#     cat > /home/admin/oasus-v2/deploy/secrets/duckdns_token.new && chmod 600 /home/admin/oasus-v2/deploy/secrets/duckdns_token.new && \
#     mv -f /home/admin/oasus-v2/deploy/secrets/duckdns_token.new /home/admin/oasus-v2/deploy/secrets/duckdns_token"
# (docs/deployment/deploy-vm.md). The file must belong to the uid the edge container runs as (OASUS_EDGE_UID, default
# 10001; deploy.sh checks it). The same command rotates the token; then `docker compose restart edge`.
#
# - The token is not an argument (argv reaches ps and the shell history), not exported, not in a child's environment.
# - Anything that is not exactly one UUID (8-4-4-4-12 hex) is refused and never echoed.
# - Refuses to print to a terminal.
#
# Test-only hook (used by scripts/put-duckdns-token.test.mjs):
#   OASUS_PUT_TOKEN_TEST=1 OASUS_PUT_TOKEN_TEST_FD=3 ./put-duckdns-token.sh 3<<<"<fake token>"
# reads the first line from fd 3 instead of /dev/tty. The hook is refused unless OASUS_PUT_TOKEN_TEST=1 is set as well,
# and only fd 3 is accepted.
set -euo pipefail

UUID_RE='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'

die() { echo "put-duckdns-token: $*" >&2; exit 1; }

[ "$#" -eq 0 ] || die "usage: $0 (no arguments; the token is typed at the prompt and printed to stdout)"

if [ -n "${OASUS_PUT_TOKEN_TEST_FD:-}" ]; then
	[ "${OASUS_PUT_TOKEN_TEST:-}" = "1" ] || die "OASUS_PUT_TOKEN_TEST_FD is a test-only hook; it needs OASUS_PUT_TOKEN_TEST=1"
	[ "$OASUS_PUT_TOKEN_TEST_FD" = "3" ] || die "the test hook accepts only fd 3"
	{ true <&3; } 2>/dev/null || die "fd 3 is not open"
	IFS= read -r token <&3 || true
else
	[ ! -t 1 ] || die "stdout is a terminal; pipe the output to ssh (it holds the token)"
	exec 4</dev/tty || die "no terminal for the token prompt"
	printf 'DuckDNS token (a UUID, hidden): ' >&2
	IFS= read -rs token <&4 || true
	printf '\n' >&2
	exec 4<&-
fi

[[ "$token" =~ $UUID_RE ]] || die "the input is not exactly one UUID (8-4-4-4-12 hex characters, no spaces, no quotes); nothing printed"

printf '%s\n' "$token"
unset token
echo "put-duckdns-token: token written to stdout (not shown here)" >&2
