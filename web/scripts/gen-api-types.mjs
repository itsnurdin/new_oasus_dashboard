/**
 * Generates `src/types/generated/oasus-api.ts` from the hand-written contract
 * `../contracts/openapi.yaml` (the API SSOT at the repo root).
 *
 * openapi-typescript 7 peers on TypeScript 5 and crashes under the TypeScript 7 this app uses, so
 * the generator runs from its own pinned toolchain in `node_modules/.gen-api-types`, installed on
 * first use (same approach as the reference repo).
 *
 * Run with: bun run gen:api-types [file-or-url]   (default ../contracts/openapi.yaml)
 * CI runs it and fails on a diff (generated file out of date).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_SOURCE = join('..', 'contracts', 'openapi.yaml');
const TOOLCHAIN_DIR = join(process.cwd(), 'node_modules', '.gen-api-types');
const CLI_PATH = join(TOOLCHAIN_DIR, 'node_modules', 'openapi-typescript', 'bin', 'cli.js');
const OUTPUT_PATH = join('src', 'types', 'generated', 'oasus-api.ts');

const TOOLCHAIN_PACKAGE = {
	name: 'gen-api-types-toolchain',
	private: true,
	dependencies: { typescript: '5.9.3', 'openapi-typescript': '7.13.0' },
};

function run(command, args, cwd) {
	const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: false });
	if (result.status !== 0) {
		console.error(`${command} ${args.join(' ')} failed with status ${result.status}`);
		process.exit(result.status ?? 1);
	}
}

const source = process.argv[2] ?? DEFAULT_SOURCE;
if (!/^https?:\/\//.test(source) && !existsSync(source)) {
	console.error(`OpenAPI source not found: ${source}. Write contracts/openapi.yaml first.`);
	process.exit(1);
}

if (!existsSync(CLI_PATH)) {
	mkdirSync(TOOLCHAIN_DIR, { recursive: true });
	writeFileSync(
		join(TOOLCHAIN_DIR, 'package.json'),
		JSON.stringify(TOOLCHAIN_PACKAGE, null, '\t'),
		'utf8',
	);
	run('bun', ['install'], TOOLCHAIN_DIR);
}

mkdirSync(join('src', 'types', 'generated'), { recursive: true });
run(
	'node',
	[CLI_PATH, source, '--root-types', '--root-types-no-schema-prefix', '-o', OUTPUT_PATH],
	process.cwd(),
);
