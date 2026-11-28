// Pure helpers for scripts/verify-edge-local.mjs: derive the TEST Caddyfile from the real one and prove nothing else moved.

const SITE_ADDRESS = '{$OASUS_EDGE_HOST}:3000 {';
// The DNS-01 settings (DuckDNS plugin, token file) cannot run locally; the stock Caddy image has no plugin.
const ACME_GLOBALS = '\tacme_ca {$OASUS_EDGE_ACME_CA}\n\tacme_dns duckdns {file./run/secrets/duckdns_token}\n';
const TLS_BLOCK = /^\ttls \{\$OASUS_EDGE_ACME_EMAIL\} \{\n(?:\t\t.*\n)+?\t\}$/m;
const UPSTREAM = /^\treverse_proxy web:3000 \{$/m;

/** What Dockerfile.edge pins: both base images by digest, the Caddy version and the DuckDNS plugin version. Throws on a floating pin. */
export function edgeBuildPins(dockerfileText) {
	const froms = [...dockerfileText.matchAll(/^FROM (\S+)(?: AS \w+)?\s*$/gm)].map((m) => m[1]);
	if (froms.length !== 2 || !froms.every((f) => /^caddy:[\w.-]+@sha256:[0-9a-f]{64}$/.test(f))) {
		throw new Error('Dockerfile.edge needs both FROM lines pinned by digest (caddy:<tag>@sha256:<64 hex>)');
	}
	const caddyVersion = dockerfileText.match(/xcaddy build (v\d+\.\d+\.\d+)\b/)?.[1];
	if (!caddyVersion) throw new Error('Dockerfile.edge has no exact caddy version (xcaddy build vX.Y.Z)');
	const plugin = dockerfileText.match(/--with (github\.com\/caddy-dns\/duckdns)@(v\d+\.\d+\.\d+)\b/);
	if (!plugin) throw new Error('Dockerfile.edge has no exact plugin pin (--with github.com/caddy-dns/duckdns@vX.Y.Z)');
	return { images: froms, caddyVersion, plugin: plugin[1], pluginVersion: plugin[2] };
}

/** Sorted TCP ports in LISTEN state from `netstat -tln` output (busybox or net-tools, v4 and v6). */
export function listeningPorts(netstatText) {
	const ports = new Set();
	for (const line of netstatText.split('\n')) {
		if (!/^tcp/.test(line) || !/LISTEN/.test(line)) continue;
		const local = line.trim().split(/\s+/)[3] ?? '';
		const port = Number(local.slice(local.lastIndexOf(':') + 1));
		if (Number.isInteger(port) && port > 0) ports.add(port);
	}
	return [...ports].sort((x, y) => x - y);
}

/** Compares `docker inspect` of the test container with the compose hardening of compose.edge.yaml. Empty list = same. */
export function hardeningProblems(inspect) {
	const host = inspect.HostConfig ?? {};
	const problems = [];
	const user = inspect.Config?.User ?? '';
	if (!/^[1-9]\d*(:[1-9]\d*)?$/.test(user)) problems.push(`not non-root (user=${user || 'unset'})`);
	if (host.ReadonlyRootfs !== true) problems.push('root filesystem is not read-only');
	if (!(host.CapDrop ?? []).includes('ALL')) problems.push('cap_drop ALL missing');
	if ((host.CapAdd ?? []).length > 0) problems.push(`cap_add present: ${host.CapAdd.join(',')}`);
	if (!(host.SecurityOpt ?? []).includes('no-new-privileges:true')) problems.push('no-new-privileges missing');
	if (host.Privileged) problems.push('privileged');
	return problems;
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
	[/^\tlog \{\n\t\tformat filter \{\n\t\t\twrap json\n\t\t\terror regexp token=\S+ token=REDACTED\n/m, 'DuckDNS token redaction in the default (error) log'],
	[/max_size 1MB/, 'request body cap'],
	[/@denied not remote_ip \{\$OASUS_EDGE_ALLOW_CIDR\}/, 'allow-list matcher'],
];

/** Throws naming the first security directive that is missing from `text`. */
export function assertEdgeInvariants(text) {
	for (const [pattern, name] of INVARIANTS) {
		if (!pattern.test(text)) throw new Error(`Caddyfile lost an invariant: ${name}`);
	}
}
