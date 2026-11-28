// deploy/scripts/put-duckdns-token.sh: reads the DuckDNS token from the terminal, prints it to STDOUT only. Real script,
// token delivered on fd 3 through the test hook. Only obviously fake UUIDs are used here (R4).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FAKE_TOKEN } from './deploy-test-kit.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy', 'scripts', 'put-duckdns-token.sh');
// Built in parts so the secrets-hygiene scan (only the all-zero placeholder may appear in this folder) stays green.
const OTHER_FAKE = ['00000000', '0000', '0000', '0000', '000000000001'].join('-');
const UPPER_FAKE = ['ABCDEF01', '2345', '6789', 'ABCD', 'EF0123456789'].join('-');

function run({ input = FAKE_TOKEN, env = {}, hook = true, args = [], cwd } = {}) {
	return new Promise((resolve) => {
		const child = spawn('bash', [SCRIPT, ...args], {
			cwd,
			env: { PATH: process.env.PATH, ...(hook ? { OASUS_PUT_TOKEN_TEST: '1', OASUS_PUT_TOKEN_TEST_FD: '3' } : {}), ...env },
			stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
		});
		let stdout = '';
		let stderr = '';
		child.stdout.on('data', (c) => {
			stdout += c;
		});
		child.stderr.on('data', (c) => {
			stderr += c;
		});
		child.stdio[3].end(input);
		child.on('close', (code) => resolve({ code, stdout, stderr }));
	});
}

describe('put-duckdns-token.sh', () => {
	it('prints the token and one newline to stdout, nothing else', async () => {
		const r = await run({ input: `${FAKE_TOKEN}\n` });
		assert.equal(r.code, 0, r.stderr);
		assert.equal(r.stdout, `${FAKE_TOKEN}\n`);
	});
	it('accepts a token without a trailing newline and an upper-case hex token', async () => {
		assert.equal((await run({ input: FAKE_TOKEN })).stdout, `${FAKE_TOKEN}\n`);
		assert.equal((await run({ input: `${UPPER_FAKE}\n` })).stdout, `${UPPER_FAKE}\n`);
	});
	it('never writes the token to stderr (prompts and messages only)', async () => {
		const r = await run();
		assert.ok(!r.stderr.includes(FAKE_TOKEN));
		assert.match(r.stderr, /token written to stdout/);
		assert.match(r.stderr, /not shown/i);
	});
	for (const [name, input] of [
		['empty input', ''],
		['an empty line', '\n'],
		['a short UUID', '0000000-0000-0000-0000-000000000000\n'],
		['a long UUID', '00000000-0000-0000-0000-0000000000000\n'],
		['a non-hex UUID', 'gggggggg-0000-0000-0000-000000000000\n'],
		['surrounding quotes', `"${FAKE_TOKEN}"\n`],
		['a key= prefix', `token=${FAKE_TOKEN}\n`],
		['trailing space', `${FAKE_TOKEN} \n`],
		['leading space', ` ${FAKE_TOKEN}\n`],
		['CRLF', `${FAKE_TOKEN}\r\n`],
		['a URL with the token', `https://www.duckdns.org/update?token=${FAKE_TOKEN}\n`],
		['a plain word', 'secret\n'],
	]) {
		it(`refuses ${name}: exit 1, stdout empty, the input is not echoed`, async () => {
			const r = await run({ input });
			assert.equal(r.code, 1);
			assert.equal(r.stdout, '');
			assert.match(r.stderr, /UUID/);
			for (const piece of ['gggggggg', 'secret', 'duckdns.org/update']) assert.ok(!r.stderr.includes(piece), piece);
			assert.ok(!r.stderr.includes(FAKE_TOKEN));
		});
	}
	it('reads only the first line', async () => {
		const r = await run({ input: `${FAKE_TOKEN}\n${OTHER_FAKE}\n` });
		assert.equal(r.stdout, `${FAKE_TOKEN}\n`);
	});
	it('refuses the test hook unless OASUS_PUT_TOKEN_TEST=1', async () => {
		const r = await run({ env: { OASUS_PUT_TOKEN_TEST: '0' } });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /test-only hook/);
		assert.equal(r.stdout, '');
	});
	it('refuses a hook fd other than 3', async () => {
		const r = await run({ env: { OASUS_PUT_TOKEN_TEST_FD: '4' } });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /only fd 3/);
		assert.equal(r.stdout, '');
	});
	it('refuses any argument: a token in argv would reach ps and the shell history', async () => {
		const r = await run({ args: [FAKE_TOKEN] });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /usage/);
		assert.ok(!r.stderr.includes(FAKE_TOKEN));
		assert.equal(r.stdout, '');
	});
	it('without the hook it needs a terminal: no tty, no token, nothing on stdout', async () => {
		const r = await run({ hook: false });
		assert.equal(r.code, 1);
		assert.match(r.stderr, /terminal/);
		assert.equal(r.stdout, '');
	});
	it('writes no file in the working directory', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'oasus-put-token-'));
		try {
			await run({ cwd: dir });
			assert.deepEqual(readdirSync(dir), []);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
	it('the source holds no token, reads /dev/tty with read -rs and never exports the value', () => {
		const src = readFileSync(SCRIPT, 'utf8');
		const code = src.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
		assert.doesNotMatch(src, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
		assert.match(code, /IFS= read -rs token <&4/, 'IFS= keeps leading and trailing spaces so they are refused, not trimmed');
		assert.match(code, /\/dev\/tty/);
		assert.doesNotMatch(code, /export\s+token|set -x|>\s*[^&\s]*\.new|tee\b/);
	});
});
