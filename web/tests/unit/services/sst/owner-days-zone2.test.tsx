// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SstRecord } from '@/schemas/sst';
import {
	chunksOfDays,
	clockDaysOf,
	NO_OWNER_JOIN_NOTICE,
	resolveOwnerDays,
	useSstOwnerDays,
} from '@/services/sst/get-sst-owner-days';
import { toSetStoryCharts } from '@/services/sst/mappers';
import type { PipelineAll, PipelineRow } from '@/types/pipeline';

/**
 * Zone 2 is configured with an owner-day join (its pipeline rows are served per zone). A zone the registry does not
 * configure (here "Zone 9") has no pipeline stream: its records are NOT joined to Zone 1 MC rows for the owner day. They
 * are listed by their clock window, each on the day the API served it (nothing dropped, nothing moved).
 */
const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/axios/client', () => ({ axiosClient: { get } }));

const D0 = '2026-10-16';
const D1 = '2026-10-17';

function rec(id: number, timestamp: string): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `action-${id}`,
		type: null,
		detection_zone: 'Postzone',
		status: 'None',
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
	};
}

const charts = (zone: string, records: SstRecord[]) =>
	toSetStoryCharts({
		success: true,
		pairs_count: 1,
		data: [{ pair: 'fx-ethusd', zone, status: null, count: records.length, records }],
	});

const ok = (data: ReturnType<typeof charts>) => ({
	data,
	isPending: false,
	isError: false,
	error: null,
});

const zone1Row = (index: number, time: string, mr = '1'): PipelineRow => ({
	id: `fxeth#${index}`,
	cells: { time, MC_id: 'a', MR: mr, ExitType: '', TpPdLtime: '' },
});

function chunk(from: string, to: string, rows: PipelineRow[]) {
	const data = {
		range: { from, to, limit: 5000 },
		columns: [],
		byChart: { peth: [], pbtc: [], fxeth: rows, fxbtc: [], aeth: [], abtc: [] },
		total: rows.length,
		capped: [],
		unmapped: [],
	} as unknown as PipelineAll;
	return { from, to, data, isPending: false, isError: false, error: null };
}

const fx = (day: string, result: ReturnType<typeof resolveOwnerDays>) =>
	result.byDay.get(day)?.charts.find((entry) => entry.key === 'fxeth');

describe('what Zone 2 reads', () => {
	it('Zone 1 and Zone 2 read the day and three clock windows after it, and the pipeline chunks', () => {
		const expected = [D1, '2026-10-18', '2026-10-19', '2026-10-20'];
		expect(clockDaysOf([D1])).toEqual(expected);
		expect(clockDaysOf([D1], 'Zone 1')).toEqual(expected);
		expect(clockDaysOf([D1], 'Zone 2')).toEqual(expected);
		expect(chunksOfDays([D1], 'Zone 1').length).toBeGreaterThan(0);
		expect(chunksOfDays([D1], 'Zone 2')).toEqual(chunksOfDays([D1], 'Zone 1'));
		// Zone 3 (D-56): the last clock window ends at 04:59 of the date after it, so that date is read too.
		expect(clockDaysOf([D1], 'Zone 3')).toEqual(expected);
		expect((chunksOfDays([D1], 'Zone 3').at(-1)?.to ?? '') >= '2026-10-21').toBe(true);
	});

	it('an unconfigured zone reads only the requested days and no pipeline chunk', () => {
		expect(clockDaysOf([D1], 'Zone 9')).toEqual([D1]);
		expect(clockDaysOf([D1, D0], 'Zone 9')).toEqual([D0, D1]);
		expect(chunksOfDays([D1], 'Zone 9')).toEqual([]);
	});
});

describe('resolveOwnerDays with ownerJoin false (an unconfigured zone)', () => {
	const rows = [zone1Row(0, '2026-10-16 09:00:00'), zone1Row(1, '2026-10-17 06:55:00', 'MCEND')];
	const close = rec(42125, '2026-10-17T06:55:00+00:00');

	it('keeps the record on its clock day, with no pointer, even when Zone 1 rows would move it', () => {
		const joined = resolveOwnerDays({
			days: [D1],
			clockDays: [D1],
			sst: [ok(charts('Zone 1', [close]))],
			chunks: [chunk('2026-10-10', '2026-10-17', rows)],
			zoneKnown: true,
		});
		// the Zone 1 control: this MC started the day before, so the join moves the record to D0
		expect(fx(D1, joined)?.records).toEqual([]);

		const bypass = resolveOwnerDays({
			days: [D1],
			clockDays: [D1],
			sst: [ok(charts('Zone 9', [close]))],
			chunks: [],
			zoneKnown: true,
			ownerJoin: false,
		});
		expect(bypass.status).toBe('ready');
		expect(fx(D1, bypass)?.records.map((record) => record.id)).toEqual([42125]);
		expect(fx(D1, bypass)?.pointers ?? []).toEqual([]);
		expect(fx(D1, bypass)?.records[0]).not.toHaveProperty('displayOwner');
	});

	it('says why in a notice that names the clock window', () => {
		const out = resolveOwnerDays({
			days: [D1],
			clockDays: [D1],
			sst: [ok(charts('Zone 9', [close]))],
			chunks: [],
			zoneKnown: true,
			ownerJoin: false,
		});
		expect(out.notice).toBe(NO_OWNER_JOIN_NOTICE);
		expect(NO_OWNER_JOIN_NOTICE).toContain('This zone');
		expect(NO_OWNER_JOIN_NOTICE).toContain('clock window');
	});

	it('still waits for the clock window and still errors on a failed requested day', () => {
		const pending = resolveOwnerDays({
			days: [D1],
			clockDays: [D1],
			sst: [{ data: undefined, isPending: true, isError: false, error: null }],
			chunks: [],
			zoneKnown: true,
			ownerJoin: false,
		});
		expect(pending.status).toBe('pending');
		const failed = resolveOwnerDays({
			days: [D1],
			clockDays: [D1],
			sst: [{ data: undefined, isPending: false, isError: true, error: new Error('down') }],
			chunks: [],
			zoneKnown: true,
			ownerJoin: false,
		});
		expect(failed.status).toBe('error');
	});

	it('Zone 1 parts (no ownerJoin field) carry no notice', () => {
		const out = resolveOwnerDays({
			days: [D1],
			clockDays: [D1],
			sst: [ok(charts('Zone 1', [close]))],
			chunks: [chunk('2026-10-10', '2026-10-17', rows)],
			zoneKnown: true,
		});
		expect(out.notice).toBeNull();
	});
});

function wrapper() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	);
}

function transport() {
	get.mockImplementation(async (url: string, options: { params: Record<string, string> }) => {
		if (url === '/sst/grouped') {
			const records =
				options.params.date_filter === D1 ? [rec(42125, '2026-10-17T06:55:00+00:00')] : [];
			return {
				data: {
					success: true,
					pairs_count: 1,
					data: [
						{
							pair: 'fx-ethusd',
							zone: options.params.zone,
							status: null,
							count: records.length,
							records,
						},
					],
				},
			};
		}
		throw new Error(`unexpected request ${String(url)}`);
	});
}

beforeEach(() => {
	get.mockReset();
});

describe('useSstOwnerDays', () => {
	it('Zone 2 reads the day and the clock windows after it AND the Zone 2 pipeline chunks (zone param sent)', async () => {
		get.mockImplementation(async (url: string, options: { params: Record<string, string> }) => {
			if (url === '/sst/grouped') {
				return {
					data: { success: true, pairs_count: 0, data: [] },
				};
			}
			if (url === '/pipeline/all') return { data: { data: { peth: [] }, total: 0 } };
			throw new Error(`unexpected request ${String(url)} ${JSON.stringify(options)}`);
		});
		const days = [D1];
		const { result } = renderHook(() => useSstOwnerDays(days, 'Zone 2'), {
			wrapper: wrapper(),
		});
		await waitFor(() => expect(result.current.status).toBe('ready'));
		const grouped = get.mock.calls.filter(([url]) => url === '/sst/grouped');
		expect(grouped.map(([, o]) => o.params.zone)).toEqual(Array(4).fill('Zone 2'));
		const pipeline = get.mock.calls.filter(([url]) => url === '/pipeline/all');
		expect(pipeline.length).toBeGreaterThan(0);
		for (const [, o] of pipeline) expect(o.params.zone).toBe('Zone 2');
		expect(result.current.notice).toBeNull();
	});

	it('Zone 1 sends no zone to the pipeline (request unchanged)', async () => {
		get.mockImplementation(async (url: string) => {
			if (url === '/sst/grouped')
				return { data: { success: true, pairs_count: 0, data: [] } };
			if (url === '/pipeline/all') return { data: { data: { peth: [] }, total: 0 } };
			throw new Error(`unexpected request ${String(url)}`);
		});
		const days = [D1];
		const { result } = renderHook(() => useSstOwnerDays(days, 'Zone 1'), {
			wrapper: wrapper(),
		});
		await waitFor(() => expect(result.current.status).toBe('ready'));
		for (const [, o] of get.mock.calls.filter(([url]) => url === '/pipeline/all'))
			expect(o.params).not.toHaveProperty('zone');
	});

	it('an unconfigured zone requests only the day with its zone and never the pipeline', async () => {
		transport();
		const days = [D1];
		const { result } = renderHook(() => useSstOwnerDays(days, 'Zone 9'), {
			wrapper: wrapper(),
		});
		await waitFor(() => expect(result.current.status).toBe('ready'));
		expect(get.mock.calls.map(([url]) => url)).toEqual(['/sst/grouped']);
		expect(get.mock.calls[0][1].params).toMatchObject({ date_filter: D1, zone: 'Zone 9' });
		const fxeth = result.current.byDay.get(D1)?.charts.find((entry) => entry.key === 'fxeth');
		expect(fxeth?.records.map((record) => record.id)).toEqual([42125]);
		expect(result.current.notice).toBe(NO_OWNER_JOIN_NOTICE);
	});
});
