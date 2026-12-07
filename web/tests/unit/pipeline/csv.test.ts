import { describe, expect, it } from 'vitest';
import { csvCell, csvFileName, toCsv } from '@/app/(dashboard)/tsp-log/_lib/csv';

describe('pipeline CSV export', () => {
	it('quotes separators and quotes, keeps domain +/- tokens verbatim', () => {
		expect(csvCell('2ndC:+ route:left')).toBe('2ndC:+ route:left');
		expect(csvCell('TPRMS,RR')).toBe('"TPRMS,RR"');
		expect(csvCell('say "hi"')).toBe('"say ""hi"""');
		expect(csvCell('+2ndC')).toBe('+2ndC');
		expect(csvCell('-1stC')).toBe('-1stC');
	});

	it('neutralises formula starts', () => {
		expect(csvCell('=1+1')).toBe("'=1+1");
		expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
	});

	it('writes header + rows in column order with CRLF', () => {
		const csv = toCsv(
			['time', 'action'],
			[{ id: 'peth#0', cells: { action: 'MagBuy', time: '2026-09-08 01:10:00' } }],
		);
		expect(csv).toBe('time,action\r\n2026-09-08 01:10:00,MagBuy\r\n');
		expect(csvFileName('peth', '2026-09-01', '2026-09-30')).toBe(
			'pipeline_peth_2026-09-01_2026-09-30.csv',
		);
	});

	it('exports the stored MC_id of an id-less row: the Single Story adoption never reaches the file', () => {
		const csv = toCsv(
			['time', 'MC_id', 'MR', 'ExitType'],
			[
				{
					id: 'peth#1',
					cells: { time: '2026-10-02 12:10:00', MC_id: '', MR: '', ExitType: '' },
				},
				{
					id: 'peth#2',
					cells: {
						time: '2026-10-02 12:10:00',
						MC_id: '9d427b7b',
						MR: 'MCEND',
						ExitType: 'BA(c)-MCEND',
					},
				},
			],
		);
		expect(csv).toBe(
			'time,MC_id,MR,ExitType\r\n2026-10-02 12:10:00,,,\r\n2026-10-02 12:10:00,9d427b7b,MCEND,BA(c)-MCEND\r\n',
		);
	});
});
