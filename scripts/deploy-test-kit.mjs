// Harness for the deploy script tests: runs the REAL deploy/scripts/*.sh under bash in a temp copy of deploy/, with fake
// `docker`, `git`, `sleep` and a logging `curl` first on PATH. The fakes record argv to FAKE_LOG and print scripted output.
// No VM, no network except a local loopback server, no dependency.
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEPLOY_SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy');
const REAL_CURL = spawnSync('bash', ['-c', 'command -v curl'], { encoding: 'utf8' }).stdout.trim();

export const HASH = 'scrypt$c2FsdA$aGFzaA';
export const SECRET = 's'.repeat(40);
/** The only token-like value tests may hold: an obviously fake UUID. */
export const FAKE_TOKEN = '00000000-0000-0000-0000-000000000000';

const FAKE_DOCKER = `#!/usr/bin/env bash
echo "OASUS_RELEASE_TAG=\${OASUS_RELEASE_TAG-<unset>} :: $*" >> "$FAKE_LOG"
case " $* " in
	*" build "*) [ -z "\${FAKE_BUILD_FAIL:-}" ] || exit 1 ;;
	*" config "*)
		[ -z "\${FAKE_CONFIG_FAIL:-}" ] || exit 1
		[[ " $* " != *" --services "* ]] || printf '%b' "\${FAKE_CONFIG_SERVICES:-web\\n}" ;;
	*" up "*) [ -z "\${FAKE_UP_FAIL:-}" ] || exit 1 ;;
	*" ps "*)
		if [[ " $* " == *" --filter "* ]]; then printf '%b' "\${FAKE_EDGE_RUNNING:-}"
		elif [[ " $* " == *" --services "* ]]; then printf '%b' "\${FAKE_SERVICES:-}"
		elif [[ " $* " == *" api "* ]]; then echo "\${FAKE_API_HEALTH:-healthy}"
		else printf '%b' "\${FAKE_PS_OUT:-}"; fi ;;
esac
exit 0
`;
const FAKE_GIT = `#!/usr/bin/env bash
echo "git $*" >> "$FAKE_LOG"
case "$1" in
	status) [ -z "\${FAKE_GIT_DIRTY:-}" ] || echo " M deploy/compose.yaml" ;;
	rev-parse) [ -z "\${FAKE_GIT_NOTAG:-}" ] || exit 1 ;;
esac
exit 0
`;
const FAKE_SS = `#!/usr/bin/env bash
echo "ss $*" >> "$FAKE_LOG"
echo "State Recv-Q Send-Q Local Address:Port Peer Address:Port"
printf '%b' "\${FAKE_SS_OUT:-}"
exit 0
`;
const FAKE_SLEEP = '#!/usr/bin/env bash\nexec /bin/sleep 0.05\n';
const FAKE_CURL = `#!/usr/bin/env bash
{ echo "ARGV: $*"; env | sed 's/^/ENV: /'; } >> "$FAKE_CURL_LOG"
exec "${REAL_CURL}" "$@"
`;

function writeExec(path, body) {
	writeFileSync(path, body);
	chmodSync(path, 0o755);
}

/** A temp copy of deploy/ with the fakes. `run()` executes one script and resolves with its result. */
export function makeSandbox() {
	const root = mkdtempSync(join(tmpdir(), 'oasus-deploy-test-'));
	const dir = join(root, 'deploy');
	const bin = join(root, 'bin');
	const tmp = join(root, 'tmp');
	for (const d of [bin, tmp]) mkdirSync(d);
	cpSync(DEPLOY_SRC, dir, { recursive: true });
	for (const f of ['.release-current', '.release-previous', '.env']) rmSync(join(dir, f), { force: true });
	rmSync(join(dir, 'secrets'), { recursive: true, force: true });
	writeExec(join(bin, 'docker'), FAKE_DOCKER);
	writeExec(join(bin, 'git'), FAKE_GIT);
	writeExec(join(bin, 'ss'), FAKE_SS);
	writeExec(join(bin, 'sleep'), FAKE_SLEEP);
	writeExec(join(bin, 'curl'), FAKE_CURL);
	const log = join(root, 'fake.log');
	const curlLog = join(root, 'curl.log');
	writeFileSync(log, '');
	writeFileSync(curlLog, '');
	return {
		dir,
		tmp,
		log: () => readFileSync(log, 'utf8'),
		curlLog: () => readFileSync(curlLog, 'utf8'),
		read: (name) => {
			try {
				return readFileSync(join(dir, name), 'utf8').trim();
			} catch {
				return null;
			}
		},
		write: (name, text) => writeFileSync(join(dir, name), text),
		/** deploy/secrets/duckdns_token (fake content only). Mode defaults to 600; the owner is the test user. */
		secret: (text, { mode = 0o600 } = {}) => {
			mkdirSync(join(dir, 'secrets'), { recursive: true });
			writeFileSync(join(dir, 'secrets', 'duckdns_token'), text);
			chmodSync(join(dir, 'secrets', 'duckdns_token'), mode);
		},
		secretPath: () => join(dir, 'secrets', 'duckdns_token'),
		env: (lines, { mode = 0o600, crlf = false } = {}) => {
			const body = lines.join(crlf ? '\r\n' : '\n') + (crlf ? '\r\n' : '\n');
			writeFileSync(join(dir, '.env'), body);
			chmodSync(join(dir, '.env'), mode);
		},
		run: (script, args = [], env = {}) =>
			new Promise((resolve) => {
				const child = spawn('bash', [join(dir, 'scripts', script), ...args], {
					cwd: root,
					env: {
						PATH: `${bin}:${process.env.PATH}`,
						HOME: root,
						TMPDIR: tmp,
						FAKE_LOG: log,
						FAKE_CURL_LOG: curlLog,
						WAIT_SECONDS: '1',
						...env,
					},
					stdio: ['ignore', 'pipe', 'pipe'],
				});
				let out = '';
				child.stdout.on('data', (c) => {
					out += c;
				});
				child.stderr.on('data', (c) => {
					out += c;
				});
				child.on('close', (code) => resolve({ code, out }));
			}),
		cleanup: () => rmSync(root, { recursive: true, force: true }),
	};
}

export function validEnv(extra = []) {
	return [
		'FRONTEND_ENVIRONMENT=loopback',
		'OASUS_WEB_BIND=127.0.0.1',
		`FRONTEND_OASUS_ACCESS_HASH='${HASH}'`,
		`FRONTEND_SESSION_SECRET=${SECRET}`,
		...extra,
	];
}
