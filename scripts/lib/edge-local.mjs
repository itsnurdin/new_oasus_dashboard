// Pure helpers for scripts/verify-edge-local.mjs: derive the TEST Caddyfile from the real one and prove nothing else moved.

const SITE_ADDRESS = '{$OASUS_EDGE_HOST} {';
const TLS_BLOCK = /^\ttls \{\$OASUS_EDGE_ACME_EMAIL\} \{\n\t\tca \{\$OASUS_EDGE_ACME_CA\}\n\t\}$/m;
const UPSTREAM = /^\treverse_proxy web:3000 \{$/m;

/** The digest-pinned Caddy image of compose.edge.yaml. A tag is refused. */
export function pinnedCaddyImage(composeText) {
	const match = composeText.match(/^\s+image: (caddy@sha256:[0-9a-f]{64})\s*$/m);
	if (!match) throw new Error('compose.edge.yaml has no digest-pinned caddy image');
	return match[1];
}

function replaceOnce(text, pattern, replacement, what) {
	const flags = pattern instanceof RegExp ? pattern.flags.replace('g', '') : '';
	const regex = new RegExp(pattern instanceof RegExp ? pattern.source : pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), `${flags}g`);
	const hits = [...text.matchAll(regex)].length;
	if (hits !== 1) throw new Error(`Caddyfile anchor not found exactly once (${what}): ${hits}`);
	return text.replace(regex, () => replacement);
}

/** Real Caddyfile with only three swaps: site address -> localhost, ACME tls block -> `tls internal`, upstream. */
export function deriveTestCaddyfile(real, { upstream }) {
	if (!/^[A-Za-z0-9.-]+:\d{1,5}$/.test(upstream)) throw new Error(`upstream must be host:port, got ${upstream}`);
	let out = replaceOnce(real, `\n${SITE_ADDRESS}\n`, '\nlocalhost {\n', 'site address');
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
	[/^:443 \{\n\theader -Server\n\trespond 421\n\}/m, '421 catch-all on :443'],
	[/^:80 \{\n\theader -Server\n\trespond 421\n\}/m, '421 catch-all on :80'],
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
