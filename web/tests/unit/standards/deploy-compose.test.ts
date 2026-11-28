import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The VM host also runs the live engine and has no swap: the web container must be capped (council fix 7). */
const read = (name: string) => readFileSync(join(process.cwd(), '..', 'deploy', name), 'utf8');

const LIMITS: readonly RegExp[] = [
	/^ {4}mem_limit: 768m$/m,
	/^ {4}memswap_limit: 768m$/m,
	/^ {4}cpus: 1\.0$/m,
	/^ {4}pids_limit: 128$/m,
	/^ {4}oom_score_adj: 500$/m,
	/^ {6}- \/tmp:rw,nosuid,size=64m$/m,
];

describe.each(['compose.yaml', 'compose.local.yaml'])('deploy/%s limits', (name) => {
	const text = read(name);
	it.each(LIMITS.map((re) => [String(re), re] as const))('has %s', (_label, re) => {
		expect(text).toMatch(re);
	});
	it('does not use noexec on /tmp (unproven with Next standalone)', () => {
		expect(text).not.toMatch(/^ *- \/tmp:.*noexec/m);
	});
});

describe('deploy/compose.yaml network', () => {
	it('gives web a unique alias on the old stack network', () => {
		expect(read('compose.yaml')).toMatch(/oldstack:\n\s+aliases:\n\s+- oasus-v2-web/);
	});
	it('no longer claims a TLS reverse proxy', () => {
		expect(read('compose.yaml')).not.toMatch(/TLS reverse proxy/i);
		expect(read('env.example')).not.toMatch(/TLS reverse proxy/i);
	});
});
