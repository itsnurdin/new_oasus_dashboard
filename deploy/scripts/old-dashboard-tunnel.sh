#!/usr/bin/env bash
# Open, check or close the SSH tunnel to the OLD dashboard (bound to 127.0.0.1:3000 on the VM). Run it on your Mac.
#   deploy/scripts/old-dashboard-tunnel.sh start|stop|status [<ssh-host>]     (default host: oasusserver)
# Then open http://127.0.0.1:3000 . The local port MUST be 3000: the old backend allows CORS only for
# http://127.0.0.1:3000 and http://localhost:3000 (backend/app/core/config.py), and the old page calls the API at
# http://<vm-ip>:8000. Another local port gives "Failed to fetch data".
# The tunnel runs in the background (ssh ControlMaster socket), so the terminal can be closed. `stop` closes it.
set -euo pipefail
die() { echo "old-dashboard-tunnel: $*" >&2; exit 1; }
cmd="${1:-}"; host="${2:-oasusserver}"
[[ "$host" =~ ^[A-Za-z0-9._-]+$ ]] || die "ssh host must be a plain name"
LOCAL_PORT="${OLD_DASHBOARD_LOCAL_PORT:-3000}"
[[ "$LOCAL_PORT" =~ ^[0-9]+$ ]] || die "OLD_DASHBOARD_LOCAL_PORT must be a number"
SOCK="${TMPDIR:-/tmp}/oasus-old-dashboard-tunnel.sock"
alive() { ssh -S "$SOCK" -O check "$host" >/dev/null 2>&1; }
case "$cmd" in
	start)
		if alive; then echo "tunnel already open: http://127.0.0.1:$LOCAL_PORT"; exit 0; fi
		if lsof -iTCP:"$LOCAL_PORT" -sTCP:LISTEN >/dev/null 2>&1; then die "local port $LOCAL_PORT is in use (see: lsof -iTCP:$LOCAL_PORT -sTCP:LISTEN)"; fi
		ssh -M -S "$SOCK" -f -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
			-L "127.0.0.1:$LOCAL_PORT:127.0.0.1:3000" "$host" || die "ssh failed"
		alive || die "tunnel did not come up"
		echo "tunnel open in the background: http://127.0.0.1:$LOCAL_PORT  (stop: $0 stop)" ;;
	stop)
		if alive; then ssh -S "$SOCK" -O exit "$host" >/dev/null 2>&1 || true; echo "tunnel closed"; else echo "tunnel was not open"; fi ;;
	status)
		if alive; then echo "open: http://127.0.0.1:$LOCAL_PORT"; else echo "closed"; exit 1; fi ;;
	*) die "usage: $0 start|stop|status [<ssh-host>]" ;;
esac
