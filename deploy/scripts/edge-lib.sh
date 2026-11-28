#!/usr/bin/env bash
# shellcheck disable=SC2034  # variables are consumed by the scripts that source this file
# Shared validators for the public HTTPS edge (compose.edge.yaml). Sourced by deploy.sh, make-env-local.sh and smoke.sh;
# not run on its own. These values end up inside the Caddyfile, so only a strict character set is accepted.

EDGE_HOST_RE='^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
EDGE_CA_RE='^https://[A-Za-z0-9._:/-]+$'
EDGE_EMAIL_RE='^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
EDGE_CIDR_RE='^[0-9a-fA-F:./ ]+$'
EDGE_UUID_RE='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
EDGE_UID_RE='^[1-9][0-9]{0,8}$'
EDGE_BIND_RE='^([0-9]{1,3}\.){3}[0-9]{1,3}$'
EDGE_PORT=3000
EDGE_SECRET_FILE='secrets/duckdns_token'
EDGE_STAGING_CA='https://acme-staging-v02.api.letsencrypt.org/directory'

# A lowercase DNS name with at least one dot. No scheme, no port, no path. An IPv4 address is refused through its
# numeric last label (a real top-level domain is never all digits).
edge_host_valid() {
	local host="$1"
	[ "${#host}" -le 253 ] || return 1
	[[ "$host" =~ $EDGE_HOST_RE ]] || return 1
	[[ "${host##*.}" =~ ^[0-9]+$ ]] && return 1
	return 0
}

# An IPv4 address with every octet 0-255 (OASUS_EDGE_BIND).
edge_bind_valid() {
	local ip="$1" octet
	[[ "$ip" =~ $EDGE_BIND_RE ]] || return 1
	local IFS=.
	for octet in $ip; do [ "$((10#$octet))" -le 255 ] || return 1; done
	return 0
}

# Permission bits (octal) and owner uid of a file; GNU stat first, BSD stat second.
file_mode() { stat -c %a "$1" 2>/dev/null || stat -f %Lp "$1"; }
file_uid() { stat -c %u "$1" 2>/dev/null || stat -f %u "$1"; }

# Checks deploy/secrets/duckdns_token without ever printing its content: a regular file (no symlink), mode 600, owned by
# the uid the edge container runs as, not empty, exactly one line, that line a UUID. Prints a reason on stderr, returns 1.
# Arguments: <path> <edge uid>.
edge_secret_check() {
	local file="$1" uid="$2" mode owner
	if [ ! -e "$file" ] && [ ! -L "$file" ]; then
		echo "deploy/$EDGE_SECRET_FILE is missing; write it from the Mac with deploy/scripts/put-duckdns-token.sh (docs/deployment/deploy-vm.md)" >&2
		return 1
	fi
	if [ -L "$file" ] || [ ! -f "$file" ]; then
		echo "deploy/$EDGE_SECRET_FILE must be a regular file (no directory, no symlink)" >&2
		return 1
	fi
	if [ ! -s "$file" ]; then
		echo "deploy/$EDGE_SECRET_FILE is empty" >&2
		return 1
	fi
	mode="$(file_mode "$file")"
	if [ "$mode" != "600" ]; then
		echo "deploy/$EDGE_SECRET_FILE must have mode 600 (chmod 600), got $mode" >&2
		return 1
	fi
	owner="$(file_uid "$file")"
	if [ "$owner" != "$uid" ]; then
		echo "deploy/$EDGE_SECRET_FILE has owner uid $owner but the edge container runs as uid $uid (OASUS_EDGE_UID, default 10001). Set OASUS_EDGE_UID=$owner in deploy/.env, or chown the file to $uid" >&2
		return 1
	fi
	if [ "$(grep -c '' "$file")" != "1" ] || ! grep -qE "$EDGE_UUID_RE" "$file"; then
		echo "deploy/$EDGE_SECRET_FILE must hold exactly one line with the DuckDNS token (a UUID, no spaces, no quotes, no CRLF); content not shown" >&2
		return 1
	fi
	return 0
}
