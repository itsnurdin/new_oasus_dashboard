import { describe, expect, it } from 'vitest';
import {
	NOT_IN_PREZONE,
	NOT_IN_PREZONE_SHORT,
	PIPELINE_COLUMN_KEYS,
	PIPELINE_LABELS,
	pipelineColumnsOf,
	pipelineTag,
	SINGLE_STORY_TAG_WIDTH,
	storyCharParts,
	TAG_WIDTH,
} from '@/lib/pipeline-columns';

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

describe('StoryChar column width', () => {
	const width = (variant?: 'single-story' | 'tsp-log') =>
		pipelineColumnsOf([], variant ? { variant } : {}).find((c) => c.key === 'AQGTAtype')?.width;
	it('is narrower in Single Story (one char per line as token pills, longest char 46 characters)', () => {
		expect(width('single-story')).toBe(400);
	});
	it('stays 560 in TSP Log (raw joined value)', () => {
		expect(width()).toBe(560);
		expect(width('tsp-log')).toBe(560);
	});
});
