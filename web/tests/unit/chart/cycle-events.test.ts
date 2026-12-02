import { describe, expect, it } from 'vitest';
import { cycleEventsOf, cycleMarkersOf } from '@/app/(dashboard)/chart/_lib/cycle-events';
import type { PipelineRow } from '@/types/pipeline';

function row(id: number, cells: Record<string, string>): PipelineRow {
	return {
		id: `peth#${id}`,
		cells: {
			time: '2026-09-08 02:40:00',
			MR: '1',
			MC_id: 'd515e9fe',
			TpPdLnum: 'C5',
			TpPdLtime: '',
			AQGTAtype: '',
			...cells,
		},
	};
}

const RANGE = { from: '2026-09-08', to: '2026-09-08' } as const;

describe('cycleEventsOf (one pipeline row)', () => {
	it('emits TpPdL at the TpPdLtime clock, none when TpPdLtime is empty', () => {
		expect(cycleEventsOf(row(1, { TpPdLtime: '2026-09-08 02:28:00' }).cells)).toEqual([
			{ label: 'TpPdL', clock: '2026-09-08 02:28:00', key: '2026-09-08 02:28:00' },
		]);
		expect(cycleEventsOf(row(2, {}).cells)).toEqual([]);
	});

	it('maps MR1END / MR2END to MR1E / MR2E at the row time', () => {
		expect(cycleEventsOf(row(1, { MR: 'MR1END' }).cells)).toEqual([
			{ label: 'MR1E', clock: '2026-09-08 02:40:00', key: '2026-09-08 02:40' },
		]);
		expect(cycleEventsOf(row(1, { MR: 'MR2END' }).cells).map((e) => e.label)).toEqual(['MR2E']);
	});

	it('keeps MRn+0 verbatim (MR1+0, MR2+0, MR3+0) and MCEND', () => {
		for (const mr of ['MR1+0', 'MR2+0', 'MR3+0', 'MCEND']) {
			expect(cycleEventsOf(row(1, { MR: mr }).cells).map((e) => e.label)).toEqual([mr]);
		}
		expect(cycleEventsOf(row(1, { MR: '3' }).cells)).toEqual([]);
		expect(cycleEventsOf(row(1, { MR: 'MR1+05' }).cells)).toEqual([]);
	});

	it('finds cMCE parts verbatim, never cMCEhit or cMCE-Landing', () => {
		const labels = (aq: string) =>
			cycleEventsOf(row(1, { AQGTAtype: aq }).cells).map((e) => e.label);
		expect(labels('cMCE')).toEqual(['cMCE']);
		expect(labels('1.SP cMCE')).toEqual(['1.SP cMCE']);
		expect(labels('Blue vGVA xPip | cMCE')).toEqual(['cMCE']);
		expect(labels('cMCEhit')).toEqual([]);
		expect(labels('cMCE-Landing')).toEqual([]);
		expect(labels('Blue vGVA xPip | cMCE-Landing | x cMCEhit')).toEqual([]);
		expect(labels('xcMCE')).toEqual([]);
	});

	it('emits several events of one row in a fixed order', () => {
		const events = cycleEventsOf(
			row(1, { MR: 'MCEND', TpPdLtime: '2026-09-08 02:28:00', AQGTAtype: '1.SP cMCE' }).cells,
		);
		expect(events.map((e) => e.label)).toEqual(['TpPdL', 'MCEND', '1.SP cMCE']);
	});
});

describe('cycleMarkersOf (one chart)', () => {
	it('keeps one TpPdL per distinct (MC_id, TpPdLtime) pair', () => {
		const rows = [
			row(1, { TpPdLtime: '2026-09-08 02:28:00' }),
			row(2, { time: '2026-09-08 02:41:00', TpPdLtime: '2026-09-08 02:28:00' }),
			row(3, { time: '2026-09-08 02:42:00', TpPdLtime: '2026-09-08 02:28:30' }),
			row(4, { MC_id: 'other', TpPdLtime: '2026-09-08 02:28:00' }),
		];
		const markers = cycleMarkersOf('peth', rows, RANGE);
		expect(markers.map((m) => m.id)).toEqual([
			'cycle#peth#d515e9fe#TpPdL#2026-09-08 02:28:00',
			'cycle#peth#d515e9fe#TpPdL#2026-09-08 02:28:30',
			'cycle#peth#other#TpPdL#2026-09-08 02:28:00',
		]);
	});

	it('dedupes only exact duplicates (same MC, label and minute); distinct times stay', () => {
		const rows = [
			row(1, { MR: 'MCEND', time: '2026-09-08 03:00:00' }),
			row(2, { MR: 'MCEND', time: '2026-09-08 03:00:30' }),
			row(3, { MR: 'MCEND', time: '2026-09-08 03:01:00' }),
			row(4, { MR: 'MCEND', time: '2026-09-08 03:00:00', MC_id: 'other' }),
		];
		expect(cycleMarkersOf('peth', rows, RANGE)).toHaveLength(3);
	});

	it('carries the kind, label, context ref and the cycle fields', () => {
		const [marker] = cycleMarkersOf(
			'peth',
			[row(1, { MR: 'MR2END', TpPdLnum: 'C7', MC_id: 'd515e9fe-1234' })],
			RANGE,
		);
		expect(marker).toMatchObject({
			kind: 'cycle',
			chart: 'peth',
			text: 'MR2E',
			tradingDay: '2026-09-08',
			ref: 'peth · 7-8 Sep · 2026-09-08 02:40 ET',
			detail: 'MC d515e9fe-1234 · TpPdLnum C7',
			grey: false,
		});
		expect(marker.ms).toBe(Date.UTC(2026, 8, 8, 2, 40));
		expect(marker.fields).toEqual([
			{ name: 'event', values: ['MR2E'] },
			{ name: 'MC', values: ['d515e9fe-1234'] },
			{ name: 'MR', values: ['MR2END'] },
			{ name: 'TpPdLnum', values: ['C7'] },
			{ name: 'TpPdLtime', values: ['—'] },
		]);
		expect(marker.mc).toBe('d515e9fe-1234');
		expect(marker.mr).toBe('MR2END');
		expect(marker.origin).toBeNull();
		expect(marker.ref).not.toContain('UTC');
	});

	it('keeps only events whose trading day is in the range (a TpPdL of the day before stays there)', () => {
		const rows = [
			row(1, { TpPdLtime: '2026-09-07 16:30:00' }),
			row(2, { MR: 'MCEND', time: '2026-09-08 17:00:00' }),
			row(3, { MR: 'MCEND', time: '2026-09-07 17:00:00' }),
		];
		expect(cycleMarkersOf('peth', rows, RANGE).map((m) => m.ref)).toEqual([
			'peth · 7-8 Sep · 2026-09-07 17:00 ET',
		]);
	});

	it('keeps an event whose clock does not parse, without a time (table only)', () => {
		const [marker] = cycleMarkersOf('peth', [row(1, { MR: 'MCEND', time: 'garbled' })], RANGE);
		expect(marker.ms).toBeNull();
		expect(marker.ref).toContain('unparsed time');
	});
});
