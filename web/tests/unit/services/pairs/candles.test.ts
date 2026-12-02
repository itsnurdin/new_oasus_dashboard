import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AxiosInstance } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { ProblemError } from '@/lib/api/problem';
import { routes } from '@/routes';
import { candleSeriesWireSchema } from '@/schemas/pairs';
import { toPairCandles } from '@/services/pairs/mappers';
import { pairsQueryKeys } from '@/services/pairs/query-keys';
import { requestPairCandles } from '@/services/pairs/requests';

/**
 * GET /api/v2/pairs/{chart}/candles (D23): synthetic contract fixtures (contracts/fixtures/synthetic),
 * never the VM. Times are the ET clock as stored; the mapper turns them into chart seconds.
 */
const SYNTHETIC = join(process.cwd(), '..', 'contracts', 'fixtures', 'synthetic');
const hasSynthetic = existsSync(join(SYNTHETIC, 'INDEX.json'));
const fixture = (path: string): unknown => JSON.parse(readFileSync(join(SYNTHETIC, path), 'utf8'));

interface IndexEntry {
	readonly file: string;
	readonly operation: string;
	readonly status: number;
}

const okCandleFiles = (): string[] =>
	hasSynthetic
		? (fixture('INDEX.json') as { entries: IndexEntry[] }).entries
				.filter((entry) => entry.operation === 'candles' && entry.status === 200)
				.map((entry) => entry.file)
		: [];

const body = {
	data: [
		{
			time: '2026-09-07 17:00:00',
			open: 1000,
			high: 1002.5,
			low: 999,
			close: 1001,
			volume: 120.5,
			spread: null,
		},
		{
			time: '2026-09-08 16:45:00',
			open: 1011,
			high: 1011.5,
			low: 1009,
			close: 1010.5,
			volume: null,
			spread: 260,
		},
	],
	meta: {
		chart: 'peth',
		tf: 15,
		from: '2026-09-08',
		to: '2026-09-08',
		total: 2,
		first: '2026-08-31 17:00:00',
		last: null,
	},
};

describe('candleSeriesWireSchema', () => {
	it.skipIf(!hasSynthetic).each(okCandleFiles())('parses the synthetic 200 body %s', (file) => {
		const parsed = candleSeriesWireSchema.parse(fixture(file));
		expect(parsed.data).toHaveLength(parsed.meta.total);
	});

	it('rejects a tf outside 1/5/15/60/240 and a time that is not the ET clock format', () => {
		expect(
			candleSeriesWireSchema.safeParse({ ...body, meta: { ...body.meta, tf: 30 } }).success,
		).toBe(false);
		const badTime = { ...body, data: [{ ...body.data[0], time: '2026-09-07T17:00:00Z' }] };
		expect(candleSeriesWireSchema.safeParse(badTime).success).toBe(false);
	});
});

describe('candle spread (D29)', () => {
	it('reads a missing spread (API before D29) as null, and refuses a negative or fractional one', () => {
		const { spread: _omit, ...old } = body.data[1];
		const parsed = candleSeriesWireSchema.parse({ ...body, data: [old] });
		expect(toPairCandles('aeth', parsed).candles[0].spread).toBeNull();
		for (const spread of [-1, 2.5]) {
			const bad = { ...body, data: [{ ...body.data[1], spread }] };
			expect(candleSeriesWireSchema.safeParse(bad).success).toBe(false);
		}
	});
});

describe('toPairCandles', () => {
	it('keeps every candle, maps the ET clock to chart seconds and keeps a null volume', () => {
		const series = toPairCandles('peth', candleSeriesWireSchema.parse(body));
		expect(series.chart).toBe('peth');
		expect(series.tf).toBe(15);
		expect(series.candles).toHaveLength(2);
		expect(series.candles[0]).toMatchObject({
			clock: '2026-09-07 17:00:00',
			time: Date.UTC(2026, 8, 7, 17, 0) / 1000,
			open: 1000,
			close: 1001,
			volume: 120.5,
		});
		expect(series.candles[1].volume).toBeNull();
		expect(series.candles[0].spread).toBeNull();
		expect(series.candles[1].spread).toBe(260);
		expect(series.first).toBe('2026-08-31 17:00:00');
		expect(series.last).toBeNull();
		expect(series.total).toBe(2);
	});

	it.skipIf(!hasSynthetic)('maps an empty window to zero candles', () => {
		const series = toPairCandles(
			'aeth',
			candleSeriesWireSchema.parse(fixture('candles/aeth__tf60__empty-window.json')),
		);
		expect(series.candles).toEqual([]);
	});
});

describe('requestPairCandles', () => {
	it('calls the v2 candles path with from, to and tf and returns the domain series', async () => {
		const get = vi.fn().mockResolvedValue({ data: body });
		const http = { get } as unknown as AxiosInstance;
		const series = await requestPairCandles(http, {
			chart: 'peth',
			from: '2026-09-08',
			to: '2026-09-08',
			tf: 15,
		});
		expect(routes.api.pairs.candles('peth')).toBe('/v2/pairs/peth/candles');
		expect(get).toHaveBeenCalledWith('/v2/pairs/peth/candles', {
			params: { from: '2026-09-08', to: '2026-09-08', tf: 15 },
		});
		expect(series.candles).toHaveLength(2);
	});

	it('turns a body that breaks the contract into a ProblemError', async () => {
		const http = {
			get: vi.fn().mockResolvedValue({ data: { data: 'x' } }),
		} as unknown as AxiosInstance;
		await expect(
			requestPairCandles(http, {
				chart: 'peth',
				from: '2026-09-08',
				to: '2026-09-08',
				tf: 15,
			}),
		).rejects.toBeInstanceOf(ProblemError);
	});
});

describe('pairsQueryKeys.candles', () => {
	it('keys by chart, window and tf', () => {
		expect(
			pairsQueryKeys.candles({ chart: 'peth', from: '2026-09-07', to: '2026-09-08', tf: 60 }),
		).toEqual(['pairs', 'candles', 'peth', '2026-09-07', '2026-09-08', 60]);
	});
});
