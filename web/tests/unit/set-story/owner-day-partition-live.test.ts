import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHART_IDS } from '@/config/charts';
import { tradingDayOf } from '@/lib/trading-day';
import { readLiveRows, tradingDaysOfSeptOct } from '../single-story/nomcid-helpers';
import {
	type DumpRecord,
	idsOf,
	pipelineTablesOf,
	rangeOf,
	readSstDump,
} from './owner-day-helpers';

/**
 * D49 (F5) partition proof over the REAL data (`NOMCID_LIVE_DIR` + `OWNER_SST_DUMP`, skipped without both): the
 * Prev / Next walk of a user. For every range length k = 1..14, 21, 31 and every offset of the first range, the 61
 * trading days of Sept + Oct 2026 are cut into consecutive ranges of k days (the first one is shortened by the offset),
 * and each range is built the way the page builds it (clock windows first..last+3, the chunked pipeline span).
 * Nothing hide: every sst record is listed EXACTLY ONCE over the partition, and a record that left its clock window is
 * named by a pointer in the range that holds its clock day. The weekend MCs (fxeth ca2d34dc 4 Oct, fxbtc dc048ef6 11 Oct)
 * and the six D45 MCs (TpPdL before 17:00, first row after) are inside the data.
 */
const DIR = process.env.NOMCID_LIVE_DIR ?? '';
const DUMP = process.env.OWNER_SST_DUMP ?? '';
const hasLive =
	DIR !== '' && existsSync(`${DIR}/pbtc_V5_maincrypto.csv`) && DUMP !== '' && existsSync(DUMP);
const LENGTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 21, 31];

describe.skipIf(!hasLive)('real data: sst records over the range partitions (D49)', () => {
	const days = tradingDaysOfSeptOct();
	const records: DumpRecord[] = hasLive
		? readSstDump(DUMP).filter((record) => {
				const day = tradingDayOf(record.timestamp);
				return day >= days[0] && day <= days[days.length - 1];
			})
		: [];
	const tables = hasLive
		? pipelineTablesOf(
				Object.fromEntries(
					CHART_IDS.map((chart) => [chart, readLiveRows(DIR, chart)]),
				) as unknown as Parameters<typeof pipelineTablesOf>[0],
			)
		: null;
	const everyId = records.map((record) => record.id).sort((a, b) => a - b);

	function partitionOf(length: number, offset: number): string[][] {
		const cuts: string[][] = [];
		const first = offset === 0 ? length : offset;
		cuts.push(days.slice(0, first));
		for (let at = first; at < days.length; at += length) cuts.push(days.slice(at, at + length));
		return cuts.filter((cut) => cut.length > 0);
	}

	it.each(LENGTHS)(
		'k = %i: every record is listed exactly once over every partition offset, and a left record is pointed at',
		(length) => {
			for (let offset = 0; offset < length; offset++) {
				const listed: number[] = [];
				for (const range of partitionOf(length, offset)) {
					const result = rangeOf(range, records, tables);
					const pointed = new Set<number>();
					for (const day of range) {
						const page = result.get(day);
						expect(
							page,
							`${range[0]}..${range[range.length - 1]} ${day}`,
						).toBeDefined();
						listed.push(...idsOf(page?.charts ?? []));
						for (const entry of page?.charts ?? [])
							for (const pointer of entry.pointers ?? [])
								for (const id of pointer.recordIds) pointed.add(id);
					}
					// every pointer names a record whose clock day is in this range and that another day lists
					for (const id of pointed) {
						const record = records.find((candidate) => candidate.id === id);
						expect(record).toBeDefined();
						const clockDay = tradingDayOf(record?.timestamp ?? '');
						expect(
							range.includes(clockDay),
							`${id} pointer in the range of its clock day`,
						).toBe(true);
					}
				}
				expect(listed.length, `k=${length} offset=${offset}`).toBe(records.length);
				expect([...listed].sort((a, b) => a - b)).toEqual(everyId);
			}
		},
		240_000,
	);

	it('the range of the whole data (k = 61) lists every record once and names the 32 moves by 11 pointers (chart + MC)', () => {
		const result = rangeOf(days, records, tables);
		const listed = days.flatMap((day) => idsOf(result.get(day)?.charts ?? []));
		expect([...listed].sort((a, b) => a - b)).toEqual(everyId);
		const pointers = days.flatMap((day) =>
			(result.get(day)?.charts ?? []).flatMap((entry) => entry.pointers ?? []),
		);
		expect(pointers).toHaveLength(11);
		expect(new Set(pointers.flatMap((pointer) => pointer.recordIds)).size).toBe(32);
	});
});
