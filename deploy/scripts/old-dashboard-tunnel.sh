#!/usr/bin/env bash
# Open, check or close the SSH tunnel to the OLD dashboard (bound to 127.0.0.1:3000 on the VM). Run it on your Mac.
#   deploy/scripts/old-dashboard-tunnel.sh install|uninstall|start|stop|status [<ssh-host>]     (default host: oasusserver)
# install   = RECOMMENDED. Registers a macOS LaunchAgent that keeps the tunnel up: starts at login, restarts after a network
#             drop or sleep, survives closing the terminal. Run it once; nothing else to keep open.
# start/stop = manual tunnel for the current login session only (no restart after a drop).
# Then open http://127.0.0.1:3000 . The local port MUST be 3000: the old backend allows CORS only for
# http://127.0.0.1:3000 and http://localhost:3000 (backend/app/core/config.py), and the old page calls the API at
# http://<vm-ip>:8000. Another local port gives "Failed to fetch data".
# The manual tunnel runs in the background (ssh ControlMaster socket), so the terminal can be closed. `stop` closes it.
# The LaunchAgent needs ssh to log in without a prompt (key in ssh-agent or macOS keychain: ssh-add --apple-use-keychain <key>).
set -euo pipefail
die() { echo "old-dashboard-tunnel: $*" >&2; exit 1; }
cmd="${1:-}"; host="${2:-oasusserver}"
[[ "$host" =~ ^[A-Za-z0-9._-]+$ ]] || die "ssh host must be a plain name"
LOCAL_PORT="${OLD_DASHBOARD_LOCAL_PORT:-3000}"
[[ "$LOCAL_PORT" =~ ^[0-9]+$ ]] || die "OLD_DASHBOARD_LOCAL_PORT must be a number"
SOCK="${TMPDIR:-/tmp}/oasus-old-dashboard-tunnel.sock"
LABEL="id.oasus.old-dashboard-tunnel"
PLIST_DIR="${OLD_DASHBOARD_PLIST_DIR:-$HOME/Library/LaunchAgents}"
PLIST="$PLIST_DIR/$LABEL.plist"
DOMAIN="gui/$(id -u)"
launchctl_run() { [ "${OLD_DASHBOARD_NO_LAUNCHCTL:-}" = "1" ] || launchctl "$@"; }
listening() { lsof -iTCP:"$LOCAL_PORT" -sTCP:LISTEN >/dev/null 2>&1; }
alive() { ssh -S "$SOCK" -O check "$host" >/dev/null 2>&1; }
case "$cmd" in
	install)
		mkdir -p "$PLIST_DIR"
		ssh_bin="$(command -v ssh)"
		cat >"$PLIST" <<PLIST_EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
	<key>Label</key><string>$LABEL</string>
	<key>ProgramArguments</key><array>
		<string>$ssh_bin</string><string>-N</string>
		<string>-o</string><string>BatchMode=yes</string>
		<string>-o</string><string>ExitOnForwardFailure=yes</string>
		<string>-o</string><string>ServerAliveInterval=30</string>
		<string>-o</string><string>ServerAliveCountMax=3</string>
		<string>-L</string><string>127.0.0.1:$LOCAL_PORT:127.0.0.1:3000</string>
		<string>$host</string>
	</array>
	<key>RunAtLoad</key><true/>
	<key>KeepAlive</key><true/>
	<key>ThrottleInterval</key><integer>15</integer>
	<key>StandardErrorPath</key><string>${TMPDIR:-/tmp}/oasus-old-dashboard-tunnel.log</string>
</dict></plist>
PLIST_EOF
		[ "${OLD_DASHBOARD_NO_LAUNCHCTL:-}" = "1" ] || plutil -lint "$PLIST" >/dev/null || die "generated plist is invalid"
		if alive; then ssh -S "$SOCK" -O exit "$host" >/dev/null 2>&1 || true; fi
		if listening && ! launchctl_run print "$DOMAIN/$LABEL" >/dev/null 2>&1; then die "local port $LOCAL_PORT is in use (see: lsof -iTCP:$LOCAL_PORT -sTCP:LISTEN)"; fi
		launchctl_run bootout "$DOMAIN/$LABEL" >/dev/null 2>&1 || true
		launchctl_run bootstrap "$DOMAIN" "$PLIST" || die "launchctl bootstrap failed"
		echo "installed: the tunnel starts at login and restarts by itself. Open http://127.0.0.1:$LOCAL_PORT (check: $0 status, remove: $0 uninstall)" ;;
	uninstall)
		launchctl_run bootout "$DOMAIN/$LABEL" >/dev/null 2>&1 || true
		rm -f "$PLIST"; echo "uninstalled" ;;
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
		if alive; then echo "open (manual tunnel): http://127.0.0.1:$LOCAL_PORT"
		elif [ -f "$PLIST" ] && listening; then echo "open (LaunchAgent): http://127.0.0.1:$LOCAL_PORT"
		elif [ -f "$PLIST" ]; then echo "installed but not listening yet (see ${TMPDIR:-/tmp}/oasus-old-dashboard-tunnel.log)"; exit 1
		else echo "closed"; exit 1; fi ;;
	*) die "usage: $0 install|uninstall|start|stop|status [<ssh-host>]" ;;
esac
