import { describe, expect, it } from 'vitest';
import {
	detectColumnKind,
	isNumericText,
	searchPipelineRows,
	sortPipelineRows,
} from '@/app/(dashboard)/pipeline/_lib/typed-sort';
import type { PipelineRow } from '@/services/pipeline/types';

const row = (id: string, cells: Record<string, string>): PipelineRow => ({ id, cells });

const ROWS = [
	row('a', { AQnum: '10', TpPdLnum: 'C10', action: 'TPRMS,RR' }),
	row('b', { AQnum: '', TpPdLnum: 'C5', action: 'MagBuy' }),
	row('c', { AQnum: '-2.5', TpPdLnum: 'C2', action: '' }),
	row('d', { AQnum: '9', TpPdLnum: '', action: 'to F03' }),
];

const ids = (rows: readonly PipelineRow[]) => rows.map((entry) => entry.id);

describe('pipeline typed sort', () => {
	it('detects decimal text', () => {
		expect(isNumericText('2.97')).toBe(true);
		expect(isNumericText('-4.8')).toBe(true);
		expect(isNumericText('1e3')).toBe(true);
		expect(isNumericText('+2ndC')).toBe(false);
		expect(isNumericText('C5')).toBe(false);
	});

	it('detects a column kind from every non-empty value', () => {
		expect(detectColumnKind(ROWS, 'AQnum')).toBe('number');
		expect(detectColumnKind(ROWS, 'TpPdLnum')).toBe('text');
		expect(detectColumnKind([row('x', { AQnum: '' })], 'AQnum')).toBe('text');
	});

	it('sorts numbers numerically, not as text, with empty cells last', () => {
		const asc = sortPipelineRows(ROWS, { columnId: 'AQnum', direction: 'asc' }, 'number');
		expect(ids(asc)).toEqual(['c', 'd', 'a', 'b']);
		const desc = sortPipelineRows(ROWS, { columnId: 'AQnum', direction: 'desc' }, 'number');
		expect(ids(desc)).toEqual(['a', 'd', 'c', 'b']);
	});

	it('sorts text naturally (C2 < C5 < C10)', () => {
		const asc = sortPipelineRows(ROWS, { columnId: 'TpPdLnum', direction: 'asc' }, 'text');
		expect(ids(asc)).toEqual(['c', 'b', 'a', 'd']);
	});

	it('returns a new array and keeps the served order without a sort', () => {
		const result = sortPipelineRows(ROWS, null, 'text');
		expect(result).not.toBe(ROWS);
		expect(ids(result)).toEqual(['a', 'b', 'c', 'd']);
	});

	it('is stable for equal values', () => {
		const equal = [row('1', { v: '5' }), row('2', { v: '5' }), row('3', { v: '1' })];
		expect(
			ids(sortPipelineRows(equal, { columnId: 'v', direction: 'desc' }, 'number')),
		).toEqual(['1', '2', '3']);
	});

	it('searches every column case-insensitively', () => {
		expect(ids(searchPipelineRows(ROWS, ['AQnum', 'TpPdLnum', 'action'], 'magbuy'))).toEqual([
			'b',
		]);
		expect(ids(searchPipelineRows(ROWS, ['action'], '  '))).toEqual(['a', 'b', 'c', 'd']);
		expect(searchPipelineRows(ROWS, ['missing'], 'x')).toEqual([]);
	});
});
