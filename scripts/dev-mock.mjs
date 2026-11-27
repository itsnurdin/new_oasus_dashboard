#!/usr/bin/env node
// Starts the fixture server and `next dev` together (cross-platform, no shell).
// Run from web/ (bun run dev:mock). The password gate is switched off for this process only,
// through the dev-only opt-out FRONTEND_AUTH_DISABLED=true (decision D6).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const port = process.env.MOCK_API_PORT ?? '8799';
const webRequire = createRequire(join(process.cwd(), 'package.json'));
const nextBin = join(dirname(webRequire.resolve('next/package.json')), 'dist', 'bin', 'next');

const env = {
	...process.env,
	MOCK_API_PORT: port,
	FRONTEND_ENVIRONMENT: 'development',
	FRONTEND_OASUS_API_URL: `http://127.0.0.1:${port}/api/v1`,
	FRONTEND_AUTH_DISABLED: 'true',
	FRONTEND_OASUS_ACCESS_HASH: '',
	FRONTEND_SESSION_SECRET: '',
};

const children = [
	spawn(process.execPath, [join(HERE, 'mock-api.mjs')], { env, stdio: 'inherit' }),
	spawn(process.execPath, [nextBin, 'dev', '--turbopack'], { env, stdio: 'inherit' }),
];

let stopping = false;
function stop(code) {
	if (stopping) return;
	stopping = true;
	for (const child of children) child.kill();
	process.exit(code);
}
for (const child of children) child.on('exit', (code) => stop(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(0));
