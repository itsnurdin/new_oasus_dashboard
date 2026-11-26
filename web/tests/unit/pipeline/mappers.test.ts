import { describe, expect, it } from 'vitest';
import { CHART_IDS } from '@/config/charts';
import { pipelineColumns, toPipelineAll } from '@/services/pipeline/mappers';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';
import { pipelineAllWireSchema } from '@/services/pipeline/schema';

const ROW = {
	time: '2026-09-08 00:02:00',
	crossnum: '2xn1stC',
	MR: '2',
	AQnum: '2.97',
	AQGTAtype: 'preAQ',
};

const RANGE = { from: '2026-09-08', to: '2026-09-08', limit: 2 };

describe('pipeline mappers', () => {
	it('keeps the served columns first and appends unknown row keys', () => {
		expect(pipelineColumns(['time', 'MR'], [[{ time: '', MR: '', DomainName: 'x' }]])).toEqual([
			'time',
			'MR',
			'DomainName',
		]);
		expect(pipelineColumns(undefined, [[ROW]])).toEqual(Object.keys(ROW));
	});

	it('maps all six charts, counts, capped charts and unmapped keys', () => {
		const body = pipelineAllWireSchema.parse({
			data: { aeth: [ROW, ROW], peth: [ROW], zeth: [ROW] },
			pairs: ['aeth', 'peth'],
			columns: ['time', 'crossnum', 'MR', 'AQnum', 'AQGTAtype'],
			date_from: '2026-09-08',
			date_to: '2026-09-08',
			total: 4,
		});
		const all = toPipelineAll(body, RANGE);
		expect(Object.keys(all.byChart)).toEqual([...CHART_IDS]);
		expect(all.byChart.aeth).toHaveLength(2);
		expect(all.byChart.pbtc).toEqual([]);
		expect(all.byChart.peth[0]).toEqual({ id: 'peth#0', cells: ROW });
		expect(all.capped).toEqual(['aeth']);
		expect(all.unmapped).toEqual([{ key: 'zeth', count: 1 }]);
		expect(all.total).toBe(4);
	});

	it('stringifies non-text cells and empties null', () => {
		const all = toPipelineAll(
			pipelineAllWireSchema.parse({ data: { peth: [{ time: null, AQnum: 1.5 }] } }),
			RANGE,
		);
		expect(all.byChart.peth[0].cells).toEqual({ time: '', AQnum: '1.5' });
	});

	it('keys the query by every request parameter (no merge across ranges)', () => {
		expect(pipelineQueryKeys.range(RANGE)).not.toEqual(
			pipelineQueryKeys.range({ ...RANGE, to: '2026-09-09' }),
		);
		expect(pipelineQueryKeys.range(RANGE)).toEqual(pipelineQueryKeys.range({ ...RANGE }));
	});
});
