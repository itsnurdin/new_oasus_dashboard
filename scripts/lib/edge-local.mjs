// Pure helpers for scripts/verify-edge-local.mjs: derive the TEST Caddyfile from the real one and prove nothing else moved.

const SITE_ADDRESS = '{$OASUS_EDGE_HOST}:3000 {';
// The DNS-01 settings (DuckDNS plugin, token file) cannot run locally; the stock Caddy image has no plugin.
const ACME_GLOBALS = '\tacme_ca {$OASUS_EDGE_ACME_CA}\n\tacme_dns duckdns {file./run/secrets/duckdns_token}\n';
const TLS_BLOCK = /^\ttls \{\$OASUS_EDGE_ACME_EMAIL\} \{\n(?:\t\t.*\n)+?\t\}$/m;
const UPSTREAM = /^\treverse_proxy web:3000 \{$/m;

/** The digest-pinned runtime Caddy image (last FROM) of Dockerfile.edge. A tag without digest is refused. */
export function pinnedCaddyImage(dockerfileText) {
	const froms = [...dockerfileText.matchAll(/^FROM (caddy:[\w.-]+@sha256:[0-9a-f]{64})(?: AS \w+)?\s*$/gm)];
	if (froms.length === 0 || /^FROM (?!caddy:[\w.-]+@sha256:)\S+/m.test(dockerfileText)) {
		throw new Error('Dockerfile.edge has no digest-pinned caddy image');
	}
	return froms[froms.length - 1][1];
}

function replaceOnce(text, pattern, replacement, what) {
	const flags = pattern instanceof RegExp ? pattern.flags.replace('g', '') : '';
	const regex = new RegExp(pattern instanceof RegExp ? pattern.source : pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), `${flags}g`);
	const hits = [...text.matchAll(regex)].length;
	if (hits !== 1) throw new Error(`Caddyfile anchor not found exactly once (${what}): ${hits}`);
	return text.replace(regex, () => replacement);
}

/** Real Caddyfile with only four swaps: the two ACME globals out, site address -> localhost:3000, ACME tls block -> `tls internal`, upstream. */
export function deriveTestCaddyfile(real, { upstream }) {
	if (!/^[A-Za-z0-9.-]+:\d{1,5}$/.test(upstream)) throw new Error(`upstream must be host:port, got ${upstream}`);
	let out = replaceOnce(real, ACME_GLOBALS, '', 'acme globals');
	out = replaceOnce(out, `\n${SITE_ADDRESS}\n`, '\nlocalhost:3000 {\n', 'site address');
	out = replaceOnce(out, TLS_BLOCK, '\ttls internal', 'tls block');
	out = replaceOnce(out, UPSTREAM, `\treverse_proxy ${upstream} {`, 'upstream');
	return out;
}

/** Line diff (LCS) between two texts: lines only in `a` (removed) and only in `b` (added), in order. */
export function changedLines(a, b) {
	const x = a.split('\n');
	const y = b.split('\n');
	const table = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
	for (let i = x.length - 1; i >= 0; i -= 1) {
		for (let j = y.length - 1; j >= 0; j -= 1) {
			table[i][j] = x[i] === y[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
		}
	}
	const removed = [];
	const added = [];
	let i = 0;
	let j = 0;
	while (i < x.length || j < y.length) {
		if (i < x.length && j < y.length && x[i] === y[j]) {
			i += 1;
			j += 1;
		} else if (j >= y.length || (i < x.length && table[i + 1][j] >= table[i][j + 1])) {
			removed.push(x[i]);
			i += 1;
		} else {
			added.push(y[j]);
			j += 1;
		}
	}
	return { removed, added };
}

const INVARIANTS = [
	[/header_up X-Forwarded-For \{remote_host\}/, 'X-Forwarded-For overwrite'],
	[/header_up X-Forwarded-Proto https/, 'X-Forwarded-Proto https'],
	[/header_up Host \{host\}/, 'Host passthrough'],
	[/^:3000 \{\n\theader -Server\n\trespond 421\n\}/m, '421 catch-all on :3000'],
	[/^\thttps_port 3000$/m, 'https_port 3000'],
	[/^\tauto_https disable_redirects$/m, 'no http redirect listener'],
	[/request>uri regexp \\\?\.\* ""/, 'query string redaction'],
	[/request>headers>Cookie delete/, 'Cookie redaction'],
	[/request>headers>Authorization delete/, 'Authorization redaction'],
	[/resp_headers>Set-Cookie delete/, 'Set-Cookie redaction'],
	[/max_size 1MB/, 'request body cap'],
	[/@denied not remote_ip \{\$OASUS_EDGE_ALLOW_CIDR\}/, 'allow-list matcher'],
];

/** Throws naming the first security directive that is missing from `text`. */
export function assertEdgeInvariants(text) {
	for (const [pattern, name] of INVARIANTS) {
		if (!pattern.test(text)) throw new Error(`Caddyfile lost an invariant: ${name}`);
	}
}
