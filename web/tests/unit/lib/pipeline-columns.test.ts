import { describe, expect, it } from 'vitest';
import { storyTokenRole } from '@/lib/glossary-tokens';
import {
	brokerRuleNoteOf,
	MT5_EQUITY_NOTE,
	MT5_MARGIN_NOTE,
	NOT_IN_PREZONE,
	NOT_IN_PREZONE_SHORT,
	PIPELINE_COLUMN_KEYS,
	PIPELINE_LABELS,
	pipelineColumnsOf,
	pipelineTag,
	SINGLE_STORY_STORYCHAR_WIDTH,
	SINGLE_STORY_TAG_WIDTH,
	storyCharParts,
	TAG_WIDTH,
	TSP_LOG_BROKER_KEY,
} from '@/lib/pipeline-columns';
import { ZONE_RANGES } from '@/lib/trading-day';
import { LONGEST_REAL_CHAR, STORYCHAR_CELLS } from './oct-review-shapes';

const LABELS = [
	'Time',
	'CrossNum',
	'MR',
	'MC_id',
	'EntryType',
	'ExitType',
	'AQnum',
	'AQGTAtype',
	'Action',
	'Route',
	'TpPdLnum',
	'TpPdLtime',
];

describe('brokerRuleNoteOf', () => {
	it('names no eGVA reason: an eGVA holder executes orders (D-69)', () => {
		expect(brokerRuleNoteOf('Zone 1')).not.toContain('eGVA');
	});

	it('names the real execute time of the active zone only as a reason for no order (D-62)', () => {
		for (const zone of Object.values(ZONE_RANGES)) {
			const noOrder = brokerRuleNoteOf(zone.name).split('No order:')[1];
			expect(noOrder).toContain('outside the real execute time');
			expect(noOrder).toContain('a close is never held back');
			expect(noOrder).toContain(`(${zone.name} ${zone.executeFrom}-${zone.executeTo} ET;`);
			expect(noOrder.match(/Zone \d/g)).toHaveLength(1);
		}
	});

	it('is the Zone 1 note without a zone, and assumes no hours for an unconfigured zone', () => {
		expect(brokerRuleNoteOf()).toContain('(Zone 1 01:00-11:00 ET;');
		expect(brokerRuleNoteOf('Zone 9')).toContain(
			'(Zone 9: window for this zone is not configured;',
		);
	});

	it('is the header hint of the Broker order column of the zone', () => {
		const hint = pipelineColumnsOf([], { variant: 'tsp-log', zone: 'Zone 3.5' }).find(
			(column) => column.key === TSP_LOG_BROKER_KEY,
		)?.hint;
		expect(hint).toBe(brokerRuleNoteOf('Zone 3.5'));
	});
});

describe('pipelineColumnsOf', () => {
	it('lists the twelve pipeline columns in the fixed order whatever the API order is', () => {
		const served = [
			'time',
			'crossnum',
			'MR',
			'TpPdLnum',
			'TpPdLtime',
			'MC_id',
			'action',
			'route',
		];
		expect(pipelineColumnsOf(served).map((column) => column.label)).toEqual(LABELS);
		expect(PIPELINE_LABELS).toEqual(LABELS);
		expect(PIPELINE_COLUMN_KEYS).toHaveLength(12);
	});

	it('Single Story: TpPdLtime, TpPdLnum right after AQnum, AQGTAtype labelled StoryChar, extras last', () => {
		const labels = pipelineColumnsOf(['DomainName'], { variant: 'single-story' }).map(
			(column) => column.label,
		);
		expect(labels).toEqual([
			'Time',
			'CrossNum',
			'MR',
			'MC_id',
			'EntryType',
			'ExitType',
			'AQnum',
			'TpPdLtime',
			'TpPdLnum',
			'StoryChar',
			'Action',
			'Route',
			'DomainName',
		]);
	});

	it('TSP Log: no CrossNum, Kind, Status, Pips, Side (read) and Broker order right after Time (D70: no Broker pips), the rest in the fixed order, extras last', () => {
		const columns = pipelineColumnsOf(['crossnum', 'time', 'DomainName'], {
			variant: 'tsp-log',
		});
		expect(columns.map((column) => column.label)).toEqual([
			'Time',
			'Kind',
			'Status',
			'Pips',
			'Side (read)',
			'Broker order',
			'MR',
			'MC_id',
			'EntryType',
			'ExitType',
			'AQnum',
			'AQGTAtype',
			'Action',
			'Route',
			'TpPdLnum',
			'TpPdLtime',
			'DomainName',
		]);
		expect(columns.map((column) => column.key)).not.toContain('crossnum');
	});

	it('TSP Log: a served crossnum column is dropped, not shown as an extra', () => {
		const keys = pipelineColumnsOf(['crossnum'], { variant: 'tsp-log' }).map((c) => c.key);
		expect(keys).not.toContain('crossnum');
	});

	it('the default and Single Story column sets keep CrossNum and get no Status or Pips', () => {
		for (const options of [undefined, { variant: 'single-story' as const }]) {
			const labels = pipelineColumnsOf([], options).map((column) => column.label);
			expect(labels).toContain('CrossNum');
			expect(labels).not.toContain('Pips');
			expect(labels).not.toContain('Status');
		}
	});

	it('keeps the AQGTAtype key and label outside Single Story (TSP Log)', () => {
		const column = pipelineColumnsOf([]).find((entry) => entry.key === 'AQGTAtype');
		expect(column?.label).toBe('AQGTAtype');
		const single = pipelineColumnsOf([], { variant: 'single-story' }).find(
			(entry) => entry.key === 'AQGTAtype',
		);
		expect(single?.label).toBe('StoryChar');
	});

	it('keeps TpPdLnum and TpPdLtime as two separate columns', () => {
		const keys = pipelineColumnsOf([]).map((column) => column.key);
		expect(keys.slice(-2)).toEqual(['TpPdLnum', 'TpPdLtime']);
	});

	it('puts any extra served column after TpPdLtime, in served order, label verbatim', () => {
		const columns = pipelineColumnsOf(['DomainName', 'time', 'Other', 'route']);
		expect(columns.slice(12).map((column) => column.label)).toEqual(['DomainName', 'Other']);
		expect(columns[11].label).toBe('TpPdLtime');
	});
});

describe('TSP Log MT5 broker snapshot columns (D71)', () => {
	const columns = pipelineColumnsOf([], { variant: 'tsp-log', mt5: true });
	const column = (key: string) => columns.find((entry) => entry.key === key);

	it('keeps Lot size unit, Margin and Total equity in the MT5 group and explains the open and close meaning in the header hint', () => {
		expect(column('mt5_lot_unit')?.label).toBe('Lot size unit');
		expect(column('mt5_margin')?.hint).toBe(MT5_MARGIN_NOTE);
		expect(column('mt5_equity')?.hint).toBe(MT5_EQUITY_NOTE);
		expect(MT5_EQUITY_NOTE).toContain('starting equity at the beginning of the trade');
		expect(MT5_EQUITY_NOTE).toContain('equity at the end of the trade');
		expect(MT5_MARGIN_NOTE).toContain('percent of the equity at the beginning of the trade');
	});
});

describe('pipelineTag', () => {
	it('grey carry row', () => {
		expect(pipelineTag('carry', true, '2026-09-01 18:00:00')).toBe(
			'carry · not in Prezone yet',
		);
	});
	it('grey own row', () => {
		expect(pipelineTag('', true, '2026-09-01 18:00:00')).toBe('not in Prezone yet');
	});
	it('Prezone clock 17:00 to 00:59', () => {
		expect(pipelineTag('', false, '2026-09-01 17:00:00')).toBe('Prezone');
		expect(pipelineTag('', false, '2026-09-02 00:59:00')).toBe('Prezone');
	});
	it('Postzone clock 01:00 to 16:59', () => {
		expect(pipelineTag('', false, '2026-09-02 01:00:00')).toBe('Postzone');
		expect(pipelineTag('', false, '2026-09-02 16:59:00')).toBe('Postzone');
	});
	it('keeps the tail and carry prefix when the row is not grey', () => {
		expect(pipelineTag('tail', false, '2026-09-02 03:00:00')).toBe('tail · Postzone');
		expect(pipelineTag('carry', false, '2026-09-01 18:00:00')).toBe('carry · Prezone');
	});
	it('an unparsable clock gets no zone', () => {
		expect(pipelineTag('', false, 'oops')).toBe('');
	});
});

describe('pipelineTag compact (Single Story Tag column, user 2026-12-05)', () => {
	const compact = { compact: true } as const;
	it('writes the grey state as noPZ, with and without a kind', () => {
		expect(NOT_IN_PREZONE_SHORT).toBe('noPZ');
		expect(NOT_IN_PREZONE).toBe('not in Prezone yet');
		expect(pipelineTag('carry', true, '2026-09-01 18:00:00', compact)).toBe('carry · noPZ');
		expect(pipelineTag('tail', true, '2026-09-28 18:00:00', compact)).toBe('tail · noPZ');
		expect(pipelineTag('', true, '2026-09-01 18:00:00', compact)).toBe('noPZ');
	});
	it('keeps Prezone and Postzone as they are (already short)', () => {
		expect(pipelineTag('', false, '2026-09-01 17:00:00', compact)).toBe('Prezone');
		expect(pipelineTag('tail', false, '2026-09-29 01:07:00', compact)).toBe('tail · Postzone');
	});
	it('fits the longest compact tag "carry · Postzone" in a narrower column; TSP Log keeps 264', () => {
		expect(SINGLE_STORY_TAG_WIDTH).toBe(152);
		expect(TAG_WIDTH).toBe(264);
	});
});

describe('storyCharParts (Single Story StoryChar, one char per line; the stored AQGTAtype stays raw)', () => {
	it('splits the B " | " separator into its chars, in order', () => {
		expect(
			storyCharParts('pink normal xPip | nonPersonal-0.SP AQH xPip | FrA1-cMR AO'),
		).toEqual(['pink normal xPip', 'nonPersonal-0.SP AQH xPip', 'FrA1-cMR AO']);
	});
	it('keeps a single char and its text verbatim (braces, #, case)', () => {
		expect(storyCharParts('regSVA {EZreg range = 0 minutes}')).toEqual([
			'regSVA {EZreg range = 0 minutes}',
		]);
	});
	it('gives no part for an empty cell', () => {
		expect(storyCharParts('')).toEqual([]);
		expect(storyCharParts('   ')).toEqual([]);
	});
	it('drops nothing but empty pieces around a separator', () => {
		expect(storyCharParts('FrA2-cMR AC |  | cMRE-Landing')).toEqual([
			'FrA2-cMR AC',
			'cMRE-Landing',
		]);
	});
});

describe('storyCharParts on the real Oct review shapes (one pill per char, braces stay inside the char)', () => {
	it.each(STORYCHAR_CELLS)('%s', (cell, chars) => {
		expect(storyCharParts(cell)).toEqual(chars);
	});

	it('gives EZreg and FSP the marker role, never a pill for the separator', () => {
		expect(storyCharParts('FrA2-cMR AC | EZreg').map(storyTokenRole)).toEqual([
			'generic',
			'marker',
		]);
		expect(storyTokenRole(storyCharParts('FSP')[0])).toBe('marker');
		expect(storyCharParts('pink normal xPip | cMCE').map(storyTokenRole)).toEqual([
			'pip',
			'generic',
		]);
		for (const [cell] of STORYCHAR_CELLS) expect(storyCharParts(cell)).not.toContain('|');
	});
});

describe('StoryChar column width', () => {
	/** 11 px mono is about 7 px per char (6.6 px nominal, 6.9 px measured); a pill adds px-1.5 each side; the cell adds px-3 each side. */
	const PILL_PX = (chars: number) => chars * 7 + 12 + 24;
	it('fits the longest real Sept + Oct char (41 characters) with room to spare', () => {
		expect(LONGEST_REAL_CHAR).toHaveLength(41);
		for (const [, chars] of STORYCHAR_CELLS) {
			for (const char of chars) {
				expect(PILL_PX(char.length)).toBeLessThanOrEqual(SINGLE_STORY_STORYCHAR_WIDTH);
			}
		}
		expect(PILL_PX(LONGEST_REAL_CHAR.length)).toBeLessThanOrEqual(SINGLE_STORY_STORYCHAR_WIDTH);
	});

	const width = (variant?: 'single-story' | 'tsp-log') =>
		pipelineColumnsOf([], variant ? { variant } : {}).find((c) => c.key === 'AQGTAtype')?.width;
	it('is narrower in Single Story (one char per line as token pills, longest char 41 characters)', () => {
		expect(width('single-story')).toBe(400);
	});
	it('stays 560 in TSP Log (raw joined value)', () => {
		expect(width()).toBe(560);
		expect(width('tsp-log')).toBe(560);
	});
});
