import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = new URL('../deploy/scripts/old-dashboard-tunnel.sh', import.meta.url).pathname;
const run = (args, dir) =>
	spawnSync('bash', [script, ...args], {
		encoding: 'utf8',
		env: { ...process.env, OLD_DASHBOARD_PLIST_DIR: dir, OLD_DASHBOARD_NO_LAUNCHCTL: '1' },
	});

test('install writes a KeepAlive LaunchAgent that forwards local 3000 to the old dashboard', () => {
	const dir = mkdtempSync(join(tmpdir(), 'tunnel-'));
	const result = run(['install', 'oasusserver'], dir);
	assert.equal(result.status, 0, result.stderr);
	const file = join(dir, 'id.oasus.old-dashboard-tunnel.plist');
	const text = readFileSync(file, 'utf8');
	assert.match(text, /<key>KeepAlive<\/key><true\/>/);
	assert.match(text, /<key>RunAtLoad<\/key><true\/>/);
	assert.match(text, /127\.0\.0\.1:3000:127\.0\.0\.1:3000/);
	assert.match(text, /BatchMode=yes/);
	assert.match(text, /<string>oasusserver<\/string>/);
});

test('uninstall removes the plist and a bad host name is refused', () => {
	const dir = mkdtempSync(join(tmpdir(), 'tunnel-'));
	assert.equal(run(['install'], dir).status, 0);
	assert.equal(run(['uninstall'], dir).status, 0);
	assert.equal(existsSync(join(dir, 'id.oasus.old-dashboard-tunnel.plist')), false);
	assert.notEqual(run(['install', 'bad host;rm'], dir).status, 0);
});
