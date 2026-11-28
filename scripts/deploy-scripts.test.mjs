import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { makeSandbox, SECRET, validEnv } from './deploy-test-kit.mjs';

const HEALTHY = 'oasus-v2-web-1 healthy\n';
let sb;
beforeEach(() => {
	sb = makeSandbox();
	sb.env(validEnv());
});
afterEach(() => sb.cleanup());

const deploy = (tag, env) => sb.run('deploy.sh', tag === undefined ? [] : [tag], { FAKE_PS_OUT: HEALTHY, ...env });
const dockerCalls = () => sb.log().split('\n').filter((l) => l.includes(' :: '));

describe('deploy.sh pre-checks', () => {
	for (const bad of ['0.1.0', 'v1.2', 'v1.2.3.4', 'main', 'v1.2.3;rm', 'v1.2.3-']) {
		it(`rejects tag ${bad}`, async () => {
			const r = await deploy(bad);
			assert.equal(r.code, 1);
			assert.match(r.out, /tag must look like/);
			assert.equal(dockerCalls().length, 0);
		});
	}
	it('accepts v1.2.3 and v1.2.3-rc.1', async () => {
		assert.equal((await deploy('v1.2.3')).code, 0);
		assert.equal((await deploy('v1.2.3-rc.1')).code, 0);
	});
	it('parses a hash holding $ and single quotes without printing it', async () => {
		const hash = "scrypt$sa'lt$ha'sh";
		sb.env(validEnv().map((l) => (l.startsWith('FRONTEND_OASUS_ACCESS_HASH') ? `FRONTEND_OASUS_ACCESS_HASH='${hash}'` : l)));
		const r = await deploy('v0.1.0');
		assert.equal(r.code, 0, r.out);
		assert.ok(!r.out.includes(hash) && !r.out.includes(SECRET));
	});
	it('rejects a CRLF .env', async () => {
		sb.env(validEnv(), { crlf: true });
		const r = await deploy('v0.1.0');
		assert.equal(r.code, 1);
		assert.match(r.out, /CR|CRLF|carriage/i);
		assert.equal(dockerCalls().length, 0);
	});
	for (const mode of [0o644, 0o640, 0o666, 0o400]) {
		it(`rejects .env mode ${mode.toString(8)}`, async () => {
			sb.env(validEnv(), { mode });
			const r = await deploy('v0.1.0');
			assert.equal(r.code, 1);
			assert.match(r.out, /mode 600/);
		});
	}
	for (const [name, hash] of [
		['empty', "''"],
		['not scrypt', "'argon2$a$b'"],
		['one segment', "'scrypt$abc'"],
	]) {
		it(`rejects hash: ${name}`, async () => {
			sb.env(validEnv().map((l) => (l.startsWith('FRONTEND_OASUS_ACCESS_HASH') ? `FRONTEND_OASUS_ACCESS_HASH=${hash}` : l)));
			const r = await deploy('v0.1.0');
			assert.equal(r.code, 1);
			assert.match(r.out, /FRONTEND_OASUS_ACCESS_HASH/);
		});
	}
	for (const [name, secret] of [['empty', ''], ['31 chars', 'x'.repeat(31)]]) {
		it(`rejects session secret: ${name}`, async () => {
			sb.env(validEnv().map((l) => (l.startsWith('FRONTEND_SESSION_SECRET') ? `FRONTEND_SESSION_SECRET=${secret}` : l)));
			const r = await deploy('v0.1.0');
			assert.equal(r.code, 1);
			assert.match(r.out, /FRONTEND_SESSION_SECRET/);
		});
	}
	it('accepts a 32 character secret', async () => {
		sb.env(validEnv().map((l) => (l.startsWith('FRONTEND_SESSION_SECRET') ? `FRONTEND_SESSION_SECRET=${'x'.repeat(32)}` : l)));
		assert.equal((await deploy('v0.1.0')).code, 0);
	});
	it('rejects FRONTEND_AUTH_DISABLED=true', async () => {
		sb.env(validEnv(['FRONTEND_AUTH_DISABLED=true']));
		const r = await deploy('v0.1.0');
		assert.equal(r.code, 1);
		assert.match(r.out, /FRONTEND_AUTH_DISABLED/);
	});
	it('warns, but continues, when OASUS_WEB_BIND is not 127.0.0.1 (production only; loopback fails)', async () => {
		sb.env(
			validEnv().map((l) =>
				l.startsWith('OASUS_WEB_BIND')
					? 'OASUS_WEB_BIND=0.0.0.0'
					: l.startsWith('FRONTEND_ENVIRONMENT')
						? 'FRONTEND_ENVIRONMENT=production'
						: l,
			),
		);
		const r = await deploy('v0.1.0');
		assert.equal(r.code, 0, r.out);
		assert.match(r.out, /WARNING.*OASUS_WEB_BIND/);
	});
	it('does not warn on the default bind', async () => {
		assert.doesNotMatch((await deploy('v0.1.0')).out, /WARNING/);
	});
	const setEnvVar = (name, value) =>
		sb.env([...validEnv().filter((l) => !l.startsWith(`${name}=`)), ...(value === null ? [] : [`${name}=${value}`])]);
	it('rejects FRONTEND_ENVIRONMENT=loopback with a non-loopback OASUS_WEB_BIND', async () => {
		for (const bind of ['0.0.0.0', '10.0.0.5', 'localhost']) {
			setEnvVar('OASUS_WEB_BIND', bind);
			const r = await deploy('v0.1.0');
			assert.equal(r.code, 1, `${bind}: ${r.out}`);
			assert.match(r.out, /loopback.*OASUS_WEB_BIND|OASUS_WEB_BIND.*loopback/);
			assert.equal(dockerCalls().length, 0);
		}
	});
	it('accepts loopback with the default (unset) bind', async () => {
		setEnvVar('OASUS_WEB_BIND', null);
		assert.equal((await deploy('v0.1.0')).code, 0);
	});
	it('rejects a missing or unknown FRONTEND_ENVIRONMENT', async () => {
		for (const value of [null, 'development', 'staging', 'Loopback']) {
			setEnvVar('FRONTEND_ENVIRONMENT', value);
			const r = await deploy('v0.1.0');
			assert.equal(r.code, 1, `${value}: ${r.out}`);
			assert.match(r.out, /FRONTEND_ENVIRONMENT/);
		}
	});
	it('warns, but continues, for production on a loopback bind (needs TLS in front)', async () => {
		setEnvVar('FRONTEND_ENVIRONMENT', 'production');
		const r = await deploy('v0.1.0');
		assert.equal(r.code, 0, r.out);
		assert.match(r.out, /WARNING.*production.*TLS/);
	});
	it('does not warn about the environment for loopback on 127.0.0.1', async () => {
		assert.doesNotMatch((await deploy('v0.1.0')).out, /WARNING/);
	});
	it('rejects a dirty checkout before any docker call', async () => {
		const r = await deploy('v0.1.0', { FAKE_GIT_DIRTY: '1' });
		assert.equal(r.code, 1);
		assert.match(r.out, /local changes/);
		assert.equal(dockerCalls().length, 0);
	});
	it('rejects a tag missing on origin', async () => {
		const r = await deploy('v0.1.0', { FAKE_GIT_NOTAG: '1' });
		assert.equal(r.code, 1);
		assert.match(r.out, /does not exist on origin/);
	});
});

describe('deploy.sh release bookkeeping', () => {
	it('first deploy writes .release-current after healthy and never .release-previous', async () => {
		const r = await deploy('v0.1.0');
		assert.equal(r.code, 0, r.out);
		assert.equal(sb.read('.release-current'), 'v0.1.0');
		assert.equal(sb.read('.release-previous'), null);
		const calls = dockerCalls().join('\n');
		assert.match(calls, /OASUS_RELEASE_TAG=v0\.1\.0 :: compose -p oasus-v2 build/);
		assert.match(calls, /compose -p oasus-v2 up -d/);
	});
	it('second deploy sets .release-previous to the old tag only after success', async () => {
		sb.write('.release-current', 'v0.1.0\n');
		const r = await deploy('v0.1.1');
		assert.equal(r.code, 0, r.out);
		assert.equal(sb.read('.release-previous'), 'v0.1.0');
		assert.equal(sb.read('.release-current'), 'v0.1.1');
	});
	it('redeploying the same tag keeps .release-previous', async () => {
		sb.write('.release-current', 'v0.1.1\n');
		sb.write('.release-previous', 'v0.1.0\n');
		assert.equal((await deploy('v0.1.1')).code, 0);
		assert.equal(sb.read('.release-previous'), 'v0.1.0');
	});
	for (const [name, env] of [
		['a failed build', { FAKE_BUILD_FAIL: '1' }],
		['an unhealthy container', { FAKE_PS_OUT: 'oasus-v2-web-1 unhealthy\n' }],
		['empty compose ps output', { FAKE_PS_OUT: '' }],
	]) {
		it(`${name} leaves both release files untouched (second deploy, hint = rollback to old tag)`, async () => {
			sb.write('.release-current', 'v0.1.0\n');
			sb.write('.release-previous', 'v0.0.9\n');
			const r = await deploy('v0.1.1', env);
			assert.equal(r.code, 1);
			assert.match(r.out, /rollback: \.\/scripts\/rollback\.sh v0\.1\.0\)/);
			assert.equal(sb.read('.release-current'), 'v0.1.0');
			assert.equal(sb.read('.release-previous'), 'v0.0.9');
		});
		it(`${name} on a first deploy writes nothing and hints --stop`, async () => {
			const r = await deploy('v0.1.0', env);
			assert.equal(r.code, 1);
			assert.match(r.out, /first deploy: \.\/scripts\/rollback\.sh --stop/);
			assert.equal(sb.read('.release-current'), null);
			assert.equal(sb.read('.release-previous'), null);
		});
	}
	it('a failed build never reaches up -d', async () => {
		await deploy('v0.1.0', { FAKE_BUILD_FAIL: '1' });
		assert.doesNotMatch(sb.log(), / up -d/);
	});
	it('empty compose ps output is never healthy: it times out instead of passing', async () => {
		const r = await deploy('v0.1.0', { FAKE_PS_OUT: '' });
		assert.match(r.out, /not healthy after 1s/);
	});
	it('a container without a health state is not healthy', async () => {
		const r = await deploy('v0.1.0', { FAKE_PS_OUT: 'oasus-v2-web-1 \n' });
		assert.equal(r.code, 1);
	});
	it('every container must be healthy', async () => {
		const r = await deploy('v0.1.0', { FAKE_PS_OUT: 'oasus-v2-web-1 healthy\noasus-v2-api-1 starting\n' });
		assert.equal(r.code, 1);
		assert.match(r.out, /oasus-v2-api-1/);
	});
	it('uses ps -a so a crashed container is seen', async () => {
		await deploy('v0.1.0');
		assert.match(sb.log(), /compose -p oasus-v2 ps -a --format/);
	});
});

describe('rollback.sh', () => {
	it('--stop exports OASUS_RELEASE_TAG from .release-current', async () => {
		sb.write('.release-current', 'v0.1.1\n');
		const r = await sb.run('rollback.sh', ['--stop']);
		assert.equal(r.code, 0, r.out);
		assert.match(sb.log(), /OASUS_RELEASE_TAG=v0\.1\.1 :: compose -p oasus-v2 stop/);
		assert.match(r.out, /rollback\.sh --start/);
	});
	it('--start exports OASUS_RELEASE_TAG from .release-current and runs compose start', async () => {
		sb.write('.release-current', 'v0.1.1\n');
		const r = await sb.run('rollback.sh', ['--start']);
		assert.equal(r.code, 0, r.out);
		assert.match(sb.log(), /OASUS_RELEASE_TAG=v0\.1\.1 :: compose -p oasus-v2 start/);
	});
	it('keeps an OASUS_RELEASE_TAG already set by the caller', async () => {
		sb.write('.release-current', 'v0.1.1\n');
		await sb.run('rollback.sh', ['--stop'], { OASUS_RELEASE_TAG: 'v9.9.9' });
		assert.match(sb.log(), /OASUS_RELEASE_TAG=v9\.9\.9 :: compose/);
	});
	it('without .release-current the tag is "unset", never empty', async () => {
		await sb.run('rollback.sh', ['--stop']);
		assert.match(sb.log(), /OASUS_RELEASE_TAG=unset :: compose -p oasus-v2 stop/);
	});
	it('without .release-previous prints the first-deploy message and exits 1', async () => {
		const r = await sb.run('rollback.sh');
		assert.equal(r.code, 1);
		assert.match(r.out, /first deploy, nothing to roll back to; use --stop/);
		assert.equal(sb.log(), '');
	});
	it('with .release-previous redeploys it through deploy.sh', async () => {
		sb.write('.release-current', 'v0.1.1\n');
		sb.write('.release-previous', 'v0.1.0\n');
		const r = await sb.run('rollback.sh', [], { FAKE_PS_OUT: HEALTHY });
		assert.equal(r.code, 0, r.out);
		assert.equal(sb.read('.release-current'), 'v0.1.0');
		assert.equal(sb.read('.release-previous'), 'v0.1.1');
	});
	it('never runs down, prune or a volume removal', async () => {
		sb.write('.release-current', 'v0.1.1\n');
		await sb.run('rollback.sh', ['--stop']);
		await sb.run('rollback.sh', ['--start']);
		assert.doesNotMatch(sb.log(), /\b(down|prune|rm)\b|-v\b/);
	});
});

describe('env.example', () => {
	it('does not carry an empty OASUS_RELEASE_TAG= line', async () => {
		const { readFileSync } = await import('node:fs');
		const text = readFileSync(new URL('../deploy/env.example', import.meta.url), 'utf8');
		assert.doesNotMatch(text, /^OASUS_RELEASE_TAG=/m);
	});
});
