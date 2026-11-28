#!/usr/bin/env bash
# shellcheck disable=SC2034  # variables are consumed by the scripts that source this file
# Shared validators for the public HTTPS edge (compose.edge.yaml). Sourced by deploy.sh, make-env-local.sh and smoke.sh;
# not run on its own. These values end up inside the Caddyfile, so only a strict character set is accepted.

EDGE_HOST_RE='^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
EDGE_CA_RE='^https://[A-Za-z0-9._:/-]+$'
EDGE_EMAIL_RE='^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
EDGE_CIDR_RE='^[0-9a-fA-F:./ ]+$'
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
