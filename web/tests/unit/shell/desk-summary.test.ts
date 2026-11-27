import { describe, expect, it } from 'vitest';
import { chartById } from '@/config/charts';
import { latestActivity, summarizePairs } from '@/lib/desk-summary';
import type { SstRecord } from '@/schemas/sst';
import type { SetStoryChart } from '@/types/sst';

function rec(id: number, timestamp: string, status: string | null): SstRecord {
	return {
		id,
		timestamp,
		date: timestamp.slice(0, 10),
		story_action: `#Set=${id}`,
		type: null,
		detection_zone: null,
		zone: null,
		status,
		pips: null,
		aq_num: null,
		aq_type: null,
		action: null,
		glossary: [],
	};
}

const chart = (id: 'peth' | 'pbtc', records: SstRecord[]): SetStoryChart => ({
	key: id,
	chart: chartById(id),
	pair: chartById(id).sstPair,
	records,
	latestStatus: 'None',
});

describe('desk summary', () => {
	const day1 = [
		chart('peth', [
			rec(1, '2026-09-08T02:55:00+00:00', '#tSP-1'),
			rec(2, '2026-09-08T03:10:00+00:00', 'None'),
		]),
		chart('pbtc', []),
	];
	const day2 = [chart('peth', [rec(3, '2026-09-09T01:00:00+00:00', '#dePrio')])];

	it('counts every record of the range per pair and keeps six cards', () => {
		const rows = summarizePairs([...day1, ...day2]);
		expect(rows).toHaveLength(6);
		expect(rows[0]).toMatchObject({ id: 'peth', count: 3, lastStatus: '#dePrio' });
		expect(rows[1]).toMatchObject({ id: 'pbtc', count: 0, lastStatus: 'None', lastTime: null });
	});

	it('last status skips None but stays verbatim', () => {
		const rows = summarizePairs(day1);
		expect(rows[0].lastStatus).toBe('#tSP-1');
		expect(rows[0].lastTime).toBe('03:10');
	});

	it('latest activity is one row per pair with chart, day and full time as context', () => {
		const rows = latestActivity([...day1, ...day2]);
		expect(rows.map((row) => row.id)).toEqual(['peth']);
		expect(rows[0]).toMatchObject({
			status: '#dePrio',
			storyAction: '#Set=3',
			context: 'peth · 8-9 Sep · 2026-09-09 01:00 ET',
		});
	});
});
