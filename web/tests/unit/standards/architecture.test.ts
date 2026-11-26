import { describe, expect, it } from 'vitest';
import { findLines, readSourceFiles } from './source-files';

/**
 * Architecture rules from the reference CLAUDE.md, enforced:
 * - `config/env.ts` is the only reader of process.env (no NODE_ENV branches: use behaviour.ts).
 * - Components never call axios/fetch for data: services only.
 * - The browser never knows an upstream host: no http(s) URL literal outside config/tests.
 */
const files = readSourceFiles();

describe('architecture standards', () => {
	it('reads process.env only in config/env.ts', () => {
		const problems = findLines(
			files.filter((file) => file.path !== 'src/config/env.ts'),
			/process\.env\b/,
		);
		expect(problems, `\n${problems.join('\n')}\n`).toEqual([]);
	});

	it('keeps axios out of components and app routes', () => {
		const problems = findLines(
			files.filter((file) => /^src\/(components|app)\//.test(file.path)),
			/from ['"](axios|@\/lib\/axios\/[\w-]+)['"]/,
		);
		expect(
			problems,
			`\n${problems.join('\n')}\nFetch through a service in src/services.\n`,
		).toEqual([]);
	});

	it('keeps fetch() out of components and app pages (BFF route handlers excepted)', () => {
		const problems = findLines(
			files.filter(
				(file) =>
					/^src\/(components|app)\//.test(file.path) &&
					!file.path.startsWith('src/app/api/'),
			),
			/\bfetch\(/,
		);
		expect(
			problems,
			`\n${problems.join('\n')}\nFetch through a service in src/services.\n`,
		).toEqual([]);
	});

	it('keeps path literals in src/routes', () => {
		const problems = findLines(
			files.filter((file) => !/^src\/(routes|config|types\/generated)\//.test(file.path)),
			// Comment lines are skipped; code lines must not carry an app or BFF path literal.
			/^(?!\s*(\/\*|\*|\/\/)).*['"`]\/(api|set-story|single-story|pipeline|crypto-test|status|login)\b/,
		);
		expect(problems, `\n${problems.join('\n')}\nAdd the path to src/routes.\n`).toEqual([]);
	});

	it('hardcodes no upstream host', () => {
		const problems = findLines(
			files.filter((file) => !file.path.startsWith('src/config/')),
			/['"`]https?:\/\/(?!www\.w3\.org)[^'"`]+['"`]/,
		);
		expect(
			problems,
			`\n${problems.join('\n')}\nUse FRONTEND_OASUS_API_URL via the BFF.\n`,
		).toEqual([]);
	});
});
