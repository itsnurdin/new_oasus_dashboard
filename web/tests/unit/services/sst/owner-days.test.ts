import { describe, expect, it } from 'vitest';
import { PIPELINE_CHUNK_DAYS } from '@/lib/pipeline-chunks';
import type { SstRecord } from '@/schemas/sst';
import {
	chunksOfDays,
	clockDaysOf,
	pipelineRowsOf,
	resolveOwnerDays,
} from '@/services/sst/get-sst-owner-days';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { PipelineAll, PipelineRow } from '@/types/pipeline';
import type { OwnerDaysParts } from '@/types/sst';

/**
 * D44 hook state, pure part (`resolveOwnerDays`): when the page waits, when it falls back to the clock day and what it
 * says. The scenario is the operator case: fxeth 17 Oct 06:55 (clock day 16-17) closes an MC that started 16 Oct 09:00.
 */
const D0 = '2026-10-16';
const D1 = '2026-10-17';

function rec(id: number, timestamp: string, status = 'None'): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `action-${id}`,
		type: null,
		detection_zone: 'Postzone',
		status,
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
	};
}

const charts = (records: SstRecord[]) =>
	toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [{ pair: 'fx-ethusd', zone: 'Zone 1', status: null, count: records.length, records }],
	});

const row = (index: number, time: string, mcId: string, mr = '1'): PipelineRow => ({
	id: `fxeth#${index}`,
	cells: { time, MC_id: mcId, MR: mr, ExitType: '', TpPdLtime: '' },
});

function chunk(from: string, to: string, rows: PipelineRow[], capped: string[] = []) {
	const empty = { peth: [], pbtc: [], fxeth: rows, fxbtc: [], aeth: [], abtc: [] };
	const data = {
		range: { from, to, limit: 5000 },
		columns: [],
		byChart: empty,
		total: rows.length,
		capped,
		unmapped: [],
	} as unknown as PipelineAll;
	return { from, to, data, isPending: false, isError: false, error: null };
}

const ROWS = [row(0, '2026-10-16 09:00:00', 'a'), row(1, '2026-10-17 06:55:00', 'a', 'MCEND')];
const ok = (data: ReturnType<typeof charts>) => ({
	data,
	isPending: false,
	isError: false,
	error: null,
});
const pendingPart = { data: undefined, isPending: true, isError: false, error: null };

function parts(overrides: Partial<OwnerDaysParts> = {}): OwnerDaysParts {
	const days = [D1];
	const clockDays = clockDaysOf(days);
	return {
		days,
		clockDays,
		sst: clockDays.map((day) =>
			ok(day === D1 ? charts([rec(42125, '2026-10-17T06:55:00+00:00')]) : charts([])),
		),
		chunks: chunksOfDays(days).map((span) => chunk(span.from, span.to, ROWS)),
		zoneKnown: true,
		...overrides,
	};
}

const fx = (day: string, result: ReturnType<typeof resolveOwnerDays>) =>
	result.byDay.get(day)?.charts.find((entry) => entry.key === 'fxeth');

describe('what a set of days reads', () => {
	it('reads the day and the three clock windows after it', () => {
		expect(clockDaysOf([D1])).toEqual([D1, '2026-10-18', '2026-10-19', '2026-10-20']);
		expect(clockDaysOf([D0, D1])).toEqual([D0, D1, '2026-10-18', '2026-10-19', '2026-10-20']);
	});

	it('reads the pipeline in aligned chunks that cover 5 dates before and 3 after, each below the row limit', () => {
		const spans = chunksOfDays([D1]);
		expect(spans[0].from <= '2026-10-12').toBe(true);
		expect(spans[spans.length - 1].to >= '2026-10-20').toBe(true);
		expect(PIPELINE_CHUNK_DAYS * 166).toBeLessThan(5000);
		expect(chunksOfDays([])).toEqual([]);
	});

	it('D49: carries the TpPdLtime cell of the row into the owner rows (the owner day reads the TpPdL)', () => {
		const tp = '2026-10-16 08:19:00';
		const withTp: PipelineRow = {
			id: 'fxeth#9',
			cells: {
				time: '2026-10-16 09:00:00',
				MC_id: 'a',
				MR: '1',
				ExitType: '',
				TpPdLtime: tp,
			},
		};
		const out = pipelineRowsOf([chunk('2026-10-16', '2026-10-23', [withTp])]);
		expect(out.rows.fxeth[0]?.tpPdLtime).toBe(tp);
		const none: PipelineRow = {
			id: 'fxeth#8',
			cells: { time: '2026-10-16 09:00:00', MC_id: 'a' },
		};
		expect(
			pipelineRowsOf([chunk('2026-10-16', '2026-10-23', [none])]).rows.fxeth[0]?.tpPdLtime,
		).toBe('');
	});

	it('maps chunk rows to owner rows and unions the capped charts', () => {
		const out = pipelineRowsOf([
			chunk('2026-10-08', '2026-10-15', [row(0, '2026-10-09 09:00:00', 'z')], ['fxeth']),
			chunk('2026-10-16', '2026-10-23', ROWS, ['abtc']),
		]);
		expect(out.rows.fxeth).toHaveLength(3);
		expect(out.rows.fxeth[1]).toEqual({
			time: '2026-10-16 09:00:00',
			mcId: 'a',
			mr: '1',
			exitType: '',
			tpPdLtime: '',
		});
		expect(out.capped.sort()).toEqual(['abtc', 'fxeth']);
	});
});

describe('resolveOwnerDays: loading never shows the clock-day listing', () => {
	it('is pending while the zone is unknown', () => {
		expect(resolveOwnerDays(parts({ zoneKnown: false })).status).toBe('pending');
	});

	it('is pending while a LATER clock window is loading (it may hold a record of this day)', () => {
		const base = parts();
		const sst = base.sst.map((part, index) => (index === 2 ? pendingPart : part));
		const out = resolveOwnerDays({ ...base, sst });
		expect(out.status).toBe('pending');
		expect(out.byDay.size).toBe(0);
	});

	it('is pending while a pipeline chunk is loading (the record would show on the wrong day)', () => {
		const base = parts();
		const chunks = base.chunks.map((entry, index) =>
			index === 0 ? { ...entry, data: undefined, isPending: true } : entry,
		);
		const out = resolveOwnerDays({ ...base, chunks });
		expect(out.status).toBe('pending');
		expect(out.byDay.size).toBe(0);
	});
});

describe('resolveOwnerDays: ready', () => {
	it('lists the record on its owner day only: the requested day shows a pointer, not the record', () => {
		const out = resolveOwnerDays(parts());
		expect(out.status).toBe('ready');
		expect(out.notice).toBeNull();
		expect(fx(D1, out)?.records).toEqual([]);
		expect(fx(D1, out)?.pointers?.[0]).toMatchObject({
			ownerDay: D0,
			mcId: 'a',
			recordIds: [42125],
		});
	});

	it('lists the record on 15-16 when that day is asked (it reads the clock windows after it)', () => {
		const days = [D0];
		const clockDays = clockDaysOf(days);
		const out = resolveOwnerDays({
			days,
			clockDays,
			sst: clockDays.map((day) =>
				ok(day === D1 ? charts([rec(42125, '2026-10-17T06:55:00+00:00')]) : charts([])),
			),
			chunks: chunksOfDays(days).map((span) => chunk(span.from, span.to, ROWS)),
			zoneKnown: true,
		});
		expect(fx(D0, out)?.records.map((record) => record.id)).toEqual([42125]);
		expect(fx(D0, out)?.records[0].displayOwner?.ownerDay).toBe(D0);
	});
});

describe('resolveOwnerDays: fallback to the clock day, always said', () => {
	it('keeps the clock day and says so when a pipeline chunk failed', () => {
		const base = parts();
		const chunks = base.chunks.map((entry, index) =>
			index === 0
				? { ...entry, data: undefined, isError: true, error: new Error('boom') }
				: entry,
		);
		const out = resolveOwnerDays({ ...base, chunks });
		expect(out.status).toBe('ready');
		expect(fx(D1, out)?.records.map((record) => record.id)).toEqual([42125]);
		expect(out.notice).toContain('pipeline rows could not be loaded');
	});

	it('keeps the clock day of a chart whose chunk hit the row limit, and names it', () => {
		const base = parts();
		const chunks = base.chunks.map((entry) => chunk(entry.from, entry.to, ROWS, ['fxeth']));
		const out = resolveOwnerDays({ ...base, chunks });
		expect(fx(D1, out)?.records.map((record) => record.id)).toEqual([42125]);
		expect(out.notice).toContain('fxeth');
		expect(out.notice).toContain('row limit');
	});

	it('is ready with a notice when only a later clock window failed', () => {
		const base = parts();
		const sst = base.sst.map((part, index) =>
			index === 3
				? { data: undefined, isPending: false, isError: true, error: new Error('late') }
				: part,
		);
		const out = resolveOwnerDays({ ...base, sst });
		expect(out.status).toBe('ready');
		expect(out.notice).toContain('later clock window');
	});

	it('is an error when a REQUESTED clock window failed', () => {
		const base = parts();
		const boom = new Error('day failed');
		const sst = base.sst.map((part, index) =>
			index === 0 ? { data: undefined, isPending: false, isError: true, error: boom } : part,
		);
		const out = resolveOwnerDays({ ...base, sst });
		expect(out.status).toBe('error');
		expect(out.error).toBe(boom);
	});
});

describe('resolveOwnerDays: an MC whose first loaded row is on the first loaded date may have started earlier (F2 b)', () => {
	it('keeps the record on its clock day when the first chunk starts on the date of the MC first row', () => {
		const base = parts();
		// The first chunk starts on 16 Oct: MC `a` first row (16 Oct 09:00) is the edge of the load, not the proven start.
		const chunks = [chunk(D0, '2026-10-23', ROWS)];
		const out = resolveOwnerDays({ ...base, chunks });
		expect(out.status).toBe('ready');
		expect(fx(D1, out)?.records.map((record) => record.id)).toEqual([42125]);
		expect(fx(D1, out)?.pointers).toBeUndefined();
	});

	it('moves it when the first chunk starts before the MC first row', () => {
		const base = parts();
		const chunks = [chunk('2026-10-15', '2026-10-23', ROWS)];
		const out = resolveOwnerDays({ ...base, chunks });
		expect(fx(D1, out)?.records).toEqual([]);
		expect(fx(D1, out)?.pointers?.[0]).toMatchObject({ ownerDay: D0, recordIds: [42125] });
	});
});
