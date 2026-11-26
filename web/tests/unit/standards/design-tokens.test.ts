import { describe, expect, it } from 'vitest';
import { findLines, readSourceFiles } from './source-files';

/**
 * Design-system standards (reference repo rules + OASUS "tokens verbatim" rule):
 * 1. Semantic tokens only: no raw Tailwind palette colours, no hex/rgb arbitrary colours.
 * 2. No `dark:` variant: themes switch through tokens.css only.
 * 3. No text re-casing classes (`uppercase`, `capitalize`, `lowercase`): sst tokens such as
 *    `#dePrio`, `#Set=N`, `xPip` must render verbatim. Section labels that are plain UI words are
 *    allow-listed by file.
 */
const PALETTE =
	'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const UTILITY =
	'bg|text|border|ring|fill|stroke|from|to|via|outline|shadow|divide|decoration|accent|caret|placeholder';
const RAW_COLOUR = new RegExp(
	`(?<![\\w-])(?:[\\w-]+:)*(?:${UTILITY})-(?:(?:${PALETTE})-\\d{2,3}|white|black)(?![\\w-])|(?:${UTILITY})-\\[(?:#|rgb|hsl|oklch)`,
);
const DARK_VARIANT = /(?<![\w-])dark:[\w[]/;
const RECASE = /['"`][^'"`\n]*(?<![\w-])(?:uppercase|capitalize|lowercase)(?![\w-])[^'"`\n]*['"`]/;

/** Files whose re-cased text is a fixed UI label, never data. */
const RECASE_ALLOWED = new Set(['src/components/layout/sidebar/dashboard-sidebar.tsx']);

describe('design token standards', () => {
	const files = readSourceFiles(['.tsx', '.ts']);

	it('uses no raw Tailwind palette or arbitrary colours', () => {
		const problems = findLines(files, RAW_COLOUR);
		expect(
			problems,
			`\n${problems.join('\n')}\nUse a semantic token (text-success, bg-muted, ...).\n`,
		).toEqual([]);
	});

	it('uses no dark: variant', () => {
		const problems = findLines(files, DARK_VARIANT);
		expect(
			problems,
			`\n${problems.join('\n')}\nMove the value into tokens.css (.dark).\n`,
		).toEqual([]);
	});

	it('never re-cases text outside allow-listed label files', () => {
		const problems = findLines(
			files.filter((file) => !RECASE_ALLOWED.has(file.path)),
			RECASE,
		);
		expect(problems, `\n${problems.join('\n')}\nsst tokens must render verbatim.\n`).toEqual(
			[],
		);
	});

	it('detects the patterns it guards (self-check)', () => {
		expect(RAW_COLOUR.test('className="bg-emerald-500/15"')).toBe(true);
		expect(RAW_COLOUR.test('className="hover:text-white"')).toBe(true);
		expect(RAW_COLOUR.test('className="bg-[#fff]"')).toBe(true);
		expect(RAW_COLOUR.test('className="text-violet bg-success/15"')).toBe(false);
		expect(DARK_VARIANT.test('className="dark:bg-muted"')).toBe(true);
		expect(RECASE.test("className='text-xs uppercase'")).toBe(true);
		expect(RECASE.test("className='text-xs'")).toBe(false);
	});
});
