import { describe, expect, it } from 'vitest';
import {
	parseGlossary,
	parseGlossaryList,
	splitStoryAction,
	storyTokenRole,
} from '@/lib/glossary-tokens';

describe('parseGlossary: "<pass|fail|valid|invalid> <ACTION> - {tag}"', () => {
	it.each([
		['pass RTQ1 - {#tSP-1}', 'pass', 'RTQ1', '#tSP-1', 'success'],
		['fail btSP - {eGVA #tSP-2}', 'fail', 'btSP', 'eGVA #tSP-2', 'destructive'],
		['valid RT Scan - {#isoeGVA #dePrio}', 'valid', 'RT Scan', '#isoeGVA #dePrio', 'success'],
		['invalid atSP - {#Set=3}', 'invalid', 'atSP', '#Set=3', 'destructive'],
	])('%s', (raw, verdict, action, tag, tone) => {
		const entry = parseGlossary(raw);
		expect(entry.kind).toBe('parsed');
		if (entry.kind !== 'parsed') return;
		expect(entry).toMatchObject({ verdict, action, tag, tone, raw });
	});

	it('keeps the verdict text exactly as written', () => {
		const entry = parseGlossary('Pass RTQ2 - {x}');
		expect(entry.kind === 'parsed' && entry.verdictText).toBe('Pass');
		expect(entry.raw).toBe('Pass RTQ2 - {x}');
	});

	it.each([
		'pass RTQ1',
		'RTQ1 - {#tSP-1}',
		'maybe RTQ1 - {#tSP-1}',
		'pass RTQ1 - #tSP-1',
		'pass RTQ1 - {a}{b}',
		'',
	])('returns raw (never hidden) for %j', (raw) => {
		expect(parseGlossary(raw)).toEqual({ kind: 'raw', raw });
	});

	it('round-trips every entry verbatim through .raw', () => {
		const values = ['pass RTQ1 - {#tSP-1}', 'odd text #Set=2 xPip', 'fail X - {y}'];
		expect(parseGlossaryList(values).map((entry) => entry.raw)).toEqual(values);
	});

	it('treats a null glossary as an empty list', () => {
		expect(parseGlossaryList(null)).toEqual([]);
		expect(parseGlossaryList(undefined)).toEqual([]);
	});
});

describe('story action tokens', () => {
	it.each([
		['#Set=1', 'set'],
		['#Set=12', 'set'],
		['3xPip', 'pip'],
		['xPip', 'pip'],
		['regSVA', 'generic'],
		['#set=1', 'generic'],
	])('%s -> %s', (token, role) => {
		expect(storyTokenRole(token)).toBe(role);
	});

	it('splits on whitespace without changing a token', () => {
		expect(splitStoryAction('FrA1-cMR AC #Set=2 3xPip')).toEqual([
			'FrA1-cMR',
			'AC',
			'#Set=2',
			'3xPip',
		]);
		expect(splitStoryAction(null)).toEqual([]);
	});
});
