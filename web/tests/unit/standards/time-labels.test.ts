import { describe, expect, it } from 'vitest';
import { findLines, readSourceFiles, type SourceFile } from './source-files';

/**
 * Time-label standard (D19): the clock values of sst and pipeline data are used as-is and labelled
 * "ET". No UI string or label of those pages may say "UTC". The market-quote zone feature
 * (newyork / mexico / rio, decision D16) is separate and keeps its UTC secondary text; its files
 * are listed here explicitly. lib/timezone.ts sits outside the scanned folders.
 */
const MARKET_QUOTE_FILES: readonly string[] = [
	'src/app/(dashboard)/crypto-test/client.tsx',
	'src/app/(dashboard)/crypto-test/page.tsx',
	'src/components/market-columns/index.tsx',
];
const SCANNED_FOLDERS = ['src/app/', 'src/components/'];
/** The word UTC, not `Date.UTC(...)`, `getUTCHours` or a comment line. */
const UTC_LABEL = /(?<!Date\.)\bUTC\b/;
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/;

function scan(files: readonly SourceFile[]): string[] {
	const code = files.map((file) => ({
		...file,
		text: file.text
			.split('\n')
			.map((line) => (COMMENT_LINE.test(line) ? '' : line))
			.join('\n'),
	}));
	return findLines(code, UTC_LABEL);
}

describe('time label standards (D19)', () => {
	it('detects a UTC label and ignores Date.UTC, getUTC* and comments', () => {
		const sample: SourceFile = {
			path: 'sample.tsx',
			text: [
				'<th>Time (UTC)</th>',
				'const ms = Date.UTC(2026, 8, 7);',
				'const h = date.getUTCHours();',
				'// the clock is not UTC',
				' * UTC in a doc comment',
			].join('\n'),
		};
		expect(scan([sample])).toEqual(['sample.tsx:1: <th>Time (UTC)</th>']);
	});

	it('renders no UTC label for sst or pipeline times', () => {
		const files = readSourceFiles(['.tsx', '.ts']).filter(
			(file) =>
				SCANNED_FOLDERS.some((folder) => file.path.startsWith(folder)) &&
				!MARKET_QUOTE_FILES.includes(file.path),
		);
		const problems = scan(files);
		expect(
			problems,
			`\n${problems.join('\n')}\nLabel sst and pipeline times "ET" (D19).\n`,
		).toEqual([]);
	});

	it('lists only market-quote files that exist and still say UTC', () => {
		const all = readSourceFiles(['.tsx', '.ts']);
		for (const path of MARKET_QUOTE_FILES) {
			const file = all.find((candidate) => candidate.path === path);
			expect(file, `${path} is missing: remove it from the allow-list`).toBeDefined();
			if (file)
				expect(scan([file]).length, `${path} has no UTC label: remove it`).toBeGreaterThan(
					0,
				);
		}
	});
});
