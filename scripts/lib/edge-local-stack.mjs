// Process and container plumbing for scripts/verify-edge-local.mjs. Everything started here is recorded in `started`
// so teardown stops only that. No secret is written anywhere: the password and session secret live in this process.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function freePort() {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const { port } = server.address();
			server.close(() => resolve(port));
		});
	});
}

export function portIsBusy(port) {
	return new Promise((resolve) => {
		const server = createServer();
		server.once('error', () => resolve(true));
		server.listen(port, '127.0.0.1', () => server.close(() => resolve(false)));
	});
}

export function httpStatus(url, timeoutMs = 1500) {
	return new Promise((resolve) => {
		const req = httpRequest(url, { timeout: timeoutMs }, (res) => {
			res.resume();
			resolve(res.statusCode ?? 0);
		});
		req.on('error', () => resolve(0));
		req.on('timeout', () => req.destroy());
		req.end();
	});
}

export async function waitFor(check, what, timeoutMs = 60_000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (await check()) return;
		await sleep(400);
	}
	throw new Error(`timeout waiting for ${what}`);
}

function newestMtime(path) {
	const stat = statSync(path);
	if (!stat.isDirectory()) return stat.mtimeMs;
	return readdirSync(path).reduce((max, name) => Math.max(max, newestMtime(join(path, name))), 0);
}

/** True when `.next` is missing or any source/config file is newer than its BUILD_ID. */
export function buildIsStale(web) {
	const marker = join(web, '.next', 'BUILD_ID');
	if (!existsSync(marker)) return true;
	const built = statSync(marker).mtimeMs;
	return ['src', 'public', 'next.config.ts', 'package.json', 'bun.lock'].some((name) => {
		const path = join(web, name);
		return existsSync(path) && newestMtime(path) > built;
	});
}

/** Scrypt hash of `password` from the real hash-password.mjs, fed through stdin (never argv, never disk). */
export function hashPassword(web, password) {
	const result = spawnSync('node', [join(web, 'scripts', 'hash-password.mjs')], { input: password, encoding: 'utf8' });
	if (result.status !== 0) throw new Error('hash-password.mjs failed');
	return result.stdout.trim();
}

export const randomSecret = (bytes = 24) => randomBytes(bytes).toString('base64url');

/** Spawns a detached child (own process group, so `bun run` and its node child both stop) and returns a stopper. */
export function startProcess(command, args, { cwd, env }) {
	const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
	let output = '';
	for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output = (output + chunk).slice(-4000); });
	return {
		child,
		tail: () => output,
		stop() {
			try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
		},
	};
}

export function docker(args, options = {}) {
	return spawnSync('docker', args, { encoding: 'utf8', ...options });
}
