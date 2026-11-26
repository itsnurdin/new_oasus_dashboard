import { describe, expect, it } from 'vitest';
import { isNoneStatus, STATUS_TONE, splitStatus, statusClassesOf } from '@/lib/status-class';

describe('splitStatus', () => {
	it.each([
		['#tSP-1', [['#tSP-1', 'tsp']]],
		['#tSP-12', [['#tSP-12', 'tsp']]],
		['eGVA #tSP-2', [['eGVA #tSP-2', 'egva']]],
		['#iSP', [['#iSP', 'isp']]],
		['#dePrio', [['#dePrio', 'deprio']]],
		[
			'#dePrio #iSP',
			[
				['#dePrio', 'deprio'],
				['#iSP', 'isp'],
			],
		],
		['#isoeGVA', [['#isoeGVA', 'isoegva']]],
		[
			'#isoeGVA #dePrio',
			[
				['#isoeGVA', 'isoegva'],
				['#dePrio', 'deprio'],
			],
		],
		['None', [['None', 'none']]],
		['iWinner-1', [['iWinner-1', 'legacy']]],
		['#iso-egva', [['#iso-egva', 'legacy']]],
		[
			'regSVA #dePrio',
			[
				['regSVA', 'legacy'],
				['#dePrio', 'deprio'],
			],
		],
	])('%s', (status, expected) => {
		expect(splitStatus(status).map((part) => [part.text, part.statusClass])).toEqual(expected);
	});

	it('maps null and empty to a visible None part', () => {
		expect(splitStatus(null)).toEqual([{ text: 'None', statusClass: 'none' }]);
		expect(splitStatus('')).toEqual([{ text: 'None', statusClass: 'none' }]);
	});

	it('keeps token text verbatim (no re-casing)', () => {
		const joined = splitStatus('#isoeGVA #dePrio')
			.map((part) => part.text)
			.join(' ');
		expect(joined).toBe('#isoeGVA #dePrio');
	});

	it('does not join eGVA with a following non-tSP token', () => {
		expect(statusClassesOf('eGVA #dePrio')).toEqual(['legacy', 'deprio']);
	});
});

describe('status classes', () => {
	it('detects None-only statuses', () => {
		expect(isNoneStatus('None')).toBe(true);
		expect(isNoneStatus(null)).toBe(true);
		expect(isNoneStatus('#dePrio')).toBe(false);
	});

	it('gives every class a semantic tone', () => {
		expect(STATUS_TONE).toEqual({
			tsp: 'success',
			egva: 'primary',
			isp: 'info',
			deprio: 'warning',
			isoegva: 'violet',
			none: 'muted',
			legacy: 'outline',
		});
	});
});
