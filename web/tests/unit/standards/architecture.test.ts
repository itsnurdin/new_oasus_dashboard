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
			// instrumentation.ts reads only the Next-set NEXT_RUNTIME marker, before env.ts may load.
			files.filter(
				(file) =>
					file.path !== 'src/config/env.ts' && file.path !== 'src/instrumentation.ts',
			),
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
			/^(?!\s*(\/\*|\*|\/\/)).*['"`]\/(api|set-story|single-story|pipeline|tsp-log|setting|crypto-test|status|login)\b/,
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

	it('keeps types and schemas out of services, and barrels out of services', () => {
		const problems = files
			.filter(
				(file) =>
					file.path.startsWith('src/services/') &&
					/\/(types|schema|[\w-]+-schema|index)\.ts$/.test(file.path),
			)
			.map((file) => file.path);
		expect(problems, `\n${problems.join('\n')}\nMove to src/types or src/schemas.\n`).toEqual(
			[],
		);
	});

	it('declares no exported type or interface in services (they live in src/types)', () => {
		const problems = findLines(
			files.filter((file) => file.path.startsWith('src/services/')),
			/^export\s+(interface|type)\s/,
		);
		expect(problems, `\n${problems.join('\n')}\nMove to src/types/<domain>.\n`).toEqual([]);
	});

	it('prefetches the status page on the server (no URL state, so no nuqs loader)', () => {
		const file = files.find((entry) => entry.path === 'src/app/(dashboard)/status/page.tsx');
		expect(file?.text).toMatch(/getQueryClient\(\)/);
		expect(file?.text).toMatch(/prefetchUpstreamStatus\(/);
		expect(file?.text).toMatch(/<HydrationBoundary state=\{dehydrate\(queryClient\)\}>/);
	});

	it('renders every data route from a server page with a loader, prefetch and HydrationBoundary', () => {
		const pages = [
			'set-story/page.tsx',
			'set-story/winners/page.tsx',
			'crypto-test/page.tsx',
			'tsp-log/page.tsx',
			'single-story/[chart]/page.tsx',
		];
		const problems = pages.flatMap((page) => {
			const file = files.find((entry) => entry.path === `src/app/(dashboard)/${page}`);
			if (!file) return [`${page}: missing`];
			return [
				[/searchParams: Promise</, 'searchParams Promise'],
				[/load\w+SearchParams\(/, 'nuqs server loader'],
				[/getQueryClient\(\)/, 'shared query client'],
				[/prefetch\w+\(/, 'server prefetch'],
				[/<HydrationBoundary state=\{dehydrate\(queryClient\)\}>/, 'HydrationBoundary'],
			].flatMap(([pattern, name]) =>
				(pattern as RegExp).test(file.text) ? [] : [`${page}: no ${name as string}`],
			);
		});
		expect(problems, `\n${problems.join('\n')}\nSee dashboard-web.md rule 12.\n`).toEqual([]);
	});

	it("never imports another route's _components", () => {
		const problems = findLines(
			files.filter((file) => file.path.startsWith('src/app/')),
			/from ['"]\.\.\/(?!_components|_lib)[\w-]+\/_components\//,
		);
		expect(problems, `\n${problems.join('\n')}\nMove it to src/components.\n`).toEqual([]);
	});

	it('gates every dashboard page that prefetches data with requireSession()', () => {
		// A layout guard does not re-run on soft navigation between sibling pages.
		const pages = files.filter(
			(file) =>
				/^src\/app\/\(dashboard\)\/.*page\.tsx$/.test(file.path) &&
				file.text.includes('prefetch.server'),
		);
		expect(pages.length).toBeGreaterThan(0);
		const problems = pages
			.filter((page) => !/await requireSession\(\)/.test(page.text))
			.map((page) => page.path);
		expect(problems, `\n${problems.join('\n')}\n`).toEqual([]);
	});
});
