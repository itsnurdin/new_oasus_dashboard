import { describe, expect, it } from 'vitest';
import {
	isNoneStatus,
	STATUS_CLASS_LABEL,
	STATUS_TONE,
	splitStatus,
	statusBadges,
	statusClassesOf,
} from '@/lib/status-class';
import { REAL_STATUSES } from './oct-review-shapes';
import { hasFixtures, septSstRows } from './oracle-fixtures';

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
		['#shadowVoid', [['#shadowVoid', 'shadowvoid']]],
		[
			'#dePrio #shadowVoid',
			[
				['#dePrio', 'deprio'],
				['#shadowVoid', 'shadowvoid'],
			],
		],
		['#shadowvoid', [['#shadowvoid', 'legacy']]],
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
			shadowvoid: 'neutral',
			none: 'muted',
			legacy: 'outline',
		});
	});
});

describe('statusBadges: the single badge model (one badge per token, role colour)', () => {
	it('gives #isoeGVA #dePrio two badges with their own role tones', () => {
		expect(statusBadges('#isoeGVA #dePrio')).toEqual([
			{
				text: '#isoeGVA',
				statusClass: 'isoegva',
				tone: 'violet',
				hatch: false,
				title: undefined,
			},
			{
				text: '#dePrio',
				statusClass: 'deprio',
				tone: 'warning',
				hatch: false,
				title: undefined,
			},
		]);
	});

	it('keeps eGVA #tSP-N as one primary badge', () => {
		expect(statusBadges('eGVA #tSP-3')).toMatchObject([
			{ text: 'eGVA #tSP-3', tone: 'primary' },
		]);
	});

	it('shows None muted with a hatch', () => {
		expect(statusBadges('None')).toMatchObject([{ text: 'None', tone: 'muted', hatch: true }]);
		expect(statusBadges(null)).toMatchObject([{ text: 'None', tone: 'muted', hatch: true }]);
	});

	it('gives an unknown token the legacy outline and the full status as tooltip', () => {
		expect(statusBadges('iWinner-1')).toMatchObject([
			{
				text: 'iWinner-1',
				statusClass: 'legacy',
				tone: 'outline',
				title: 'Legacy status token: iWinner-1',
			},
		]);
	});

	it('gives #shadowVoid its own class, label and tone (not legacy, no tooltip)', () => {
		expect(statusBadges('#shadowVoid')).toEqual([
			{
				text: '#shadowVoid',
				statusClass: 'shadowvoid',
				tone: 'neutral',
				hatch: false,
				title: undefined,
			},
		]);
		expect(STATUS_CLASS_LABEL.shadowvoid).toBe('#shadowVoid');
	});

	it('knows every distinct status of the Sept + Oct C output (none is legacy)', () => {
		for (const status of REAL_STATUSES) {
			expect(statusClassesOf(status)).not.toContain('legacy');
			const joined = statusBadges(status)
				.map((badge) => badge.text)
				.join(' ');
			expect(joined).toBe(status);
		}
	});

	it('maps every class to its STATUS_TONE', () => {
		for (const badge of statusBadges('#tSP-1 #iSP #dePrio #isoeGVA #shadowVoid x')) {
			expect(badge.tone).toBe(STATUS_TONE[badge.statusClass]);
		}
	});

	it.skipIf(!hasFixtures)('renders every Sept sst status verbatim, token for token', () => {
		for (const row of septSstRows()) {
			const joined = statusBadges(row.status)
				.map((badge) => badge.text)
				.join(' ');
			expect(joined).toBe(row.status.trim().replace(/\s+/g, ' '));
		}
	});
});
