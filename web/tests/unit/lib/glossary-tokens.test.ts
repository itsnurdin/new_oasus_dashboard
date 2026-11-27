import { describe, expect, it } from 'vitest';
import {
	type GlossaryEntry,
	parseGlossary,
	parseGlossaryList,
	splitStoryAction,
	storyTokenRole,
} from '@/lib/glossary-tokens';
import { hasFixtures, septSstRows } from './oracle-fixtures';

describe('parseGlossary: "<pass|fail|valid|invalid> <ACTION> - {tag}"', () => {
	it.each([
		['pass RTQ1 - {#tSP-1}', 'pass', 'RTQ1', '#tSP-1', 'success'],
		['fail btSP - {eGVA #tSP-2}', 'fail', 'btSP', 'eGVA #tSP-2', 'destructive'],
		// 2026-11-18 grammar: a void result is information, never an error (neutral).
		[
			'valid void - {VoidRTQattempt.nonP1SP-3}',
			'valid',
			'void',
			'VoidRTQattempt.nonP1SP-3',
			'neutral',
		],
		[
			'invalid void - {VoidRTQattempt.PoffPost-1}',
			'invalid',
			'void',
			'VoidRTQattempt.PoffPost-1',
			'neutral',
		],
	])('%s', (raw, verdict, action, tag, tone) => {
		const entry = parseGlossary(raw);
		expect(entry.kind).toBe('parsed');
		if (entry.kind !== 'parsed') return;
		expect(entry).toMatchObject({ verdict, role: verdict, action, tag, tone, raw });
	});

	it('keeps the verdict text exactly as written', () => {
		const entry = parseGlossary('Pass RTQ2 - {x}');
		expect(entry.kind === 'parsed' && entry.verdictText).toBe('Pass');
		expect(entry.raw).toBe('Pass RTQ2 - {x}');
	});

	it('gives a plain {tag} (MaxCap) the role plain, no marker, text verbatim', () => {
		expect(parseGlossary('{MaxCap +V}')).toEqual({
			kind: 'plain',
			role: 'plain',
			raw: '{MaxCap +V}',
			tag: 'MaxCap +V',
		});
		expect(parseGlossary('{InV MaxCap +Vp}')).toMatchObject({ role: 'plain' });
	});

	it.each([
		'pass RTQ1',
		'RTQ1 - {#tSP-1}',
		'maybe RTQ1 - {#tSP-1}',
		'pass RTQ1 - #tSP-1',
		'pass RTQ1 - {a}{b}',
		'',
	])('returns raw (never hidden) for %j', (raw) => {
		expect(parseGlossary(raw)).toEqual({ kind: 'raw', role: 'raw', marker: 'raw', raw });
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

describe.skipIf(!hasFixtures)('oracle: Sept 2026 sst glossary tokens', () => {
	const entries = septSstRows().flatMap((row) => parseGlossaryList(row.glossary));

	it('counts 135 pass, 84 fail, 32 invalid void, 11 valid void, 41 plain, 0 raw', () => {
		const count = (predicate: (entry: GlossaryEntry) => boolean) =>
			entries.filter(predicate).length;
		const parsed = (verdict: string, action?: string) => (entry: GlossaryEntry) =>
			entry.kind === 'parsed' &&
			entry.verdict === verdict &&
			(action === undefined || entry.action === action);
		expect(count(parsed('pass'))).toBe(135);
		expect(count(parsed('fail'))).toBe(84);
		expect(count(parsed('invalid', 'void'))).toBe(32);
		expect(count(parsed('valid', 'void'))).toBe(11);
		expect(count((entry) => entry.role === 'plain')).toBe(41);
		expect(count((entry) => entry.role === 'raw')).toBe(0);
	});

	it('styles fail as the error and invalid void as neutral (not inverted)', () => {
		for (const entry of entries) {
			if (entry.role === 'fail') expect(entry).toMatchObject({ tone: 'destructive' });
			if (entry.role === 'pass') expect(entry).toMatchObject({ tone: 'success' });
			if (entry.role === 'invalid' || entry.role === 'valid') {
				expect(entry).toMatchObject({ tone: 'neutral' });
			}
		}
	});

	it('keeps every stored string byte-identical in .raw', () => {
		const stored = septSstRows().flatMap((row) => [...row.glossary]);
		expect(entries.map((entry) => entry.raw)).toEqual(stored);
	});
});
