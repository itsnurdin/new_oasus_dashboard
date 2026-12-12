import { describe, expect, it } from 'vitest';
import {
	type GlossaryEntry,
	parseGlossary,
	parseGlossaryList,
	splitStoryAction,
	storyTokenRole,
} from '@/lib/glossary-tokens';
import { BATCH_GLOSSARY, EZREG_STORY_ACTIONS } from './oct-review-shapes';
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

/**
 * D51 (System C AMB-172, operator 2026-12-12 Q3 'Tidak dihitung (Rekomendasi)'): a row whose `#Set` is hardcoded to 0
 * prints `#setjoin=0` (`0SP Blue cMCE #Set=0 #setjoin=0`, pbtc 6 Sep 03:44 / aeth 16 Sep 01:59). `#Set=0` already has the
 * Set pill, so `#setjoin=0` gets it too; N is now a running count of the joined family (`#setjoin=5` on TD 28-29 Oct).
 */
describe('D51: #setjoin=0 and running #setjoin=N are Set-family tokens like #Set=0', () => {
	it.each([
		['#setjoin=0', 'set'],
		['#Set=0', 'set'],
		['#setjoin=5', 'set'],
		['#setjoin=00', 'generic'],
		['#setjoin=-1', 'generic'],
	])('%s -> %s', (token, role) => {
		expect(storyTokenRole(token)).toBe(role);
	});

	it('splits the hardcoded #Set=0 row unchanged, both counters as Set pills', () => {
		const parts = splitStoryAction('0SP Blue cMCE #Set=0 #setjoin=0');
		expect(parts).toEqual(['0SP', 'Blue', 'cMCE', '#Set=0', '#setjoin=0']);
		expect(parts.map(storyTokenRole)).toEqual(['generic', 'generic', 'generic', 'set', 'set']);
	});
});

/** D47: `#setjoin=N` (N >= 1) follows `#Set=N` on the C rows that join a Set; real rows of the live sst table (2026-12-11). */
describe('D47: #setjoin=N is a Set-family token', () => {
	it.each([
		['#setjoin=1', 'set'],
		['#setjoin=2', 'set'],
		['#setjoin=3', 'set'],
		['#setjoin=12', 'set'],
		['#setjoin=01', 'generic'],
		['#setjoin=00', 'generic'],
		['#setjoin=', 'generic'],
		['#setjoin', 'generic'],
		['#Setjoin=1', 'generic'],
		['#setjoin=1x', 'generic'],
		['#Set=1', 'set'],
	])('%s -> %s', (token, role) => {
		expect(storyTokenRole(token)).toBe(role);
	});

	it.each([
		[
			'RT pink normal xPip #Set=1 #setjoin=1',
			['RT', 'pink', 'normal', 'xPip', '#Set=1', '#setjoin=1'],
			['generic', 'generic', 'generic', 'pip', 'set', 'set'],
		],
		[
			'0SP Blue cMCE #Set=0 #setjoin=1',
			['0SP', 'Blue', 'cMCE', '#Set=0', '#setjoin=1'],
			['generic', 'generic', 'generic', 'set', 'set'],
		],
		[
			'RT pink normal xPip #Set=3 #setjoin=2',
			['RT', 'pink', 'normal', 'xPip', '#Set=3', '#setjoin=2'],
			['generic', 'generic', 'generic', 'pip', 'set', 'set'],
		],
	])(
		'real row "%s" splits unchanged and both Set tokens get the set role',
		(row, tokens, roles) => {
			const parts = splitStoryAction(row);
			expect(parts).toEqual(tokens);
			expect(parts.join(' ')).toBe(row);
			expect(parts.map(storyTokenRole)).toEqual(roles);
		},
	);
});

describe('Oct review batch: story action tokens (AMB-157, FSP / EZreg labels)', () => {
	it('drops the `|` separator: FrA2-cMR AC | EZreg gives the tokens FrA2-cMR, AC, EZreg', () => {
		for (const value of EZREG_STORY_ACTIONS) {
			const tokens = splitStoryAction(value);
			expect(tokens).not.toContain('|');
			expect(tokens.at(-1)).toBe('EZreg');
		}
		expect(splitStoryAction('FrA2-cMR AC | EZreg')).toEqual(['FrA2-cMR', 'AC', 'EZreg']);
	});

	it('keeps a {range} brace token as ONE token, verbatim', () => {
		expect(splitStoryAction('FrA1-nMR AO {FSP range = 11 minutes}')).toEqual([
			'FrA1-nMR',
			'AO',
			'{FSP range = 11 minutes}',
		]);
		expect(splitStoryAction('regSVA {EZreg range = 0 minutes}')).toEqual([
			'regSVA',
			'{EZreg range = 0 minutes}',
		]);
	});

	it('keeps an unbalanced brace as one trailing token (nothing dropped)', () => {
		expect(splitStoryAction('regSVA {EZreg range = 0')).toEqual(['regSVA', '{EZreg range = 0']);
	});

	it.each([
		['EZreg', 'marker'],
		['FSP', 'marker'],
		['{FSP range = 11 minutes}', 'marker'],
		['{EZreg range = 0 minutes}', 'marker'],
		['FrA1-nMR AO {FSP range = 2 minutes}', 'marker'],
		['regSVA {EZreg range = 54 minutes}', 'marker'],
		['invalid-nonPersonal-1.SP AQH xPip', 'pip'],
		['pink normal xPip', 'pip'],
		['#1-postMCE marker', 'generic'],
		['FrA2-cMR AC', 'generic'],
		['cMCE', 'generic'],
		['ezreg', 'generic'],
		['EZregX', 'generic'],
	])('%s -> %s', (token, role) => {
		expect(storyTokenRole(token)).toBe(role);
	});
});

describe('Oct review batch: glossary tokens', () => {
	it.each(BATCH_GLOSSARY)('%s keeps its stored string and its verdict / plain role', (raw) => {
		const entry = parseGlossary(raw);
		expect(entry.raw).toBe(raw);
		expect(entry.role).not.toBe('raw');
	});

	it('styles pass Gate success, valid void neutral, fail RT destructive, {MaxCap +7.9} plain', () => {
		expect(parseGlossary('pass Gate - {nonP-1SP.RTQ-3}')).toMatchObject({
			role: 'pass',
			tone: 'success',
			action: 'Gate',
			tag: 'nonP-1SP.RTQ-3',
		});
		expect(parseGlossary('valid void - {VoidRTQattempt.nonP1SP-3}')).toMatchObject({
			role: 'valid',
			tone: 'neutral',
			tag: 'VoidRTQattempt.nonP1SP-3',
		});
		expect(parseGlossary('fail RT - {RT Scan}')).toMatchObject({
			role: 'fail',
			tone: 'destructive',
			action: 'RT',
			tag: 'RT Scan',
		});
		expect(parseGlossary('{MaxCap +7.9}')).toMatchObject({ role: 'plain', tag: 'MaxCap +7.9' });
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
