import type { ChartId } from '@/config/charts';
import { type McRowInput, normaliseClock } from '@/lib/mc-ownership';
import { createOwnerIndex, type OwnerDecision, type OwnerIndex } from '@/lib/sst-owner';
import { nonDefaultZone, type TradingDay } from '@/lib/trading-day';
import type { OwnerDayResult, OwnerPointer, SetStoryChart, SstOwnedRecord } from '@/types/sst';

/**
 * D44 assembly: which records each requested trading day lists once the OWNER day replaces the clock day.
 *
 * Input: the clock windows the API served (`GET /sst/grouped`, one per trading day: the requested days and the
 * `OWNER_LOOKAHEAD_DAYS` after them) and the loaded pipeline rows of each chart. Output per requested day: the six chart
 * cards with the records whose owner day is that day (a moved record carries `displayOwner`, its stored fields are the
 * same), the latest status recomputed from them, and one pointer per MC for the records of the day's own clock window
 * that left. A card that no record entered or left is returned as the SAME object, so a day without a move is
 * byte-identical to the API listing.
 *
 * Every record is listed on exactly one day: records stay in their own clock window unless the SAFE RULE
 * (`sst-owner.ts`) moves them earlier. Nothing is dropped; a record on a requested clock day that left is named by a
 * pointer.
 */
export interface OwnerDaysInput {
	/** The trading days to build (a contiguous range, or one day). */
	readonly days: readonly TradingDay[];
	/** Every loaded clock window: the requested days and the days after them. */
	readonly clock: ReadonlyMap<TradingDay, readonly SetStoryChart[]>;
	/** Loaded pipeline rows per chart; null = not loaded (every record keeps its clock day). */
	readonly rows: Readonly<Partial<Record<ChartId, readonly McRowInput[]>>> | null;
	/** First calendar date the pipeline load covers. */
	readonly loadedFrom: string | null;
	/** Charts whose pipeline load hit the row limit. */
	readonly capped: readonly ChartId[];
	/** Zone of the page (default Zone 1): its day cut decides the clock day and the owner day. */
	readonly zone?: string | null;
}

interface Placement {
	readonly record: SstOwnedRecord;
	readonly decision: OwnerDecision;
}

/**
 * The status of the newest record that carries one, else `None`: the rule of the API (`model.Record.HasStatus`, Python
 * truthiness): NULL, '' and exactly 'None' carry none; any other text is a status, stored verbatim.
 */
function latestStatusOf(records: readonly SstOwnedRecord[]): string {
	for (let index = records.length - 1; index >= 0; index--) {
		const status = records[index].status;
		if (status !== null && status !== undefined && status !== '' && status !== 'None')
			return status;
	}
	return 'None';
}

const timeOf = (record: SstOwnedRecord) => {
	const time = Date.parse(record.timestamp);
	return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
};

/** Timestamp ASC, id ASC: the order `sortRecordsAsc` gives the API listing. */
const sortAsc = (records: readonly SstOwnedRecord[]) =>
	[...records].sort((a, b) => timeOf(a) - timeOf(b) || a.id - b.id);

function pointersOf(
	entry: SetStoryChart,
	clockDay: TradingDay,
	left: readonly Placement[],
): OwnerPointer[] {
	const groups = new Map<string, Placement[]>();
	for (const placement of left) {
		const key = `${placement.decision.ownerDay}|${placement.decision.mcId}`;
		groups.set(key, [...(groups.get(key) ?? []), placement]);
	}
	return [...groups.values()]
		.map((group) => {
			const clocks = group
				.map(({ record }) => normaliseClock(record.timestamp) ?? record.timestamp)
				.sort();
			const { decision } = group[0];
			return {
				chartKey: entry.key,
				chartLabel: entry.chart?.id ?? entry.pair,
				clockDay,
				ownerDay: decision.ownerDay as TradingDay,
				mcId: decision.mcId,
				mcStart: decision.mcStart ?? '',
				count: group.length,
				first: clocks[0],
				last: clocks[clocks.length - 1],
				recordIds: group.map(({ record }) => record.id),
			};
		})
		.sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0));
}

export function ownerDaysOf(input: OwnerDaysInput): Map<TradingDay, OwnerDayResult> {
	const requested = new Set(input.days);
	// The marks and pointers name the zone (Zone 1 / none: no key), so their texts use its day names.
	const active = nonDefaultZone(input.zone);
	const zoned = active === undefined ? {} : { zone: active };
	const indexes = new Map<ChartId, OwnerIndex>();
	const indexOf = (chart: ChartId): OwnerIndex => {
		const known = indexes.get(chart);
		if (known) return known;
		const built = createOwnerIndex({
			rows: input.rows === null ? null : (input.rows[chart] ?? []),
			loadedFrom: input.loadedFrom,
			truncated: input.capped.includes(chart),
			zone: input.zone,
		});
		indexes.set(chart, built);
		return built;
	};

	// listing day -> chart key -> the records it lists; (clock day | chart key) -> records that left that clock window
	const listed = new Map<TradingDay, Map<string, SstOwnedRecord[]>>();
	const left = new Map<string, Placement[]>();
	for (const [clockDay, charts] of input.clock) {
		for (const entry of charts) {
			const chartId = entry.chart?.id;
			for (const record of entry.records) {
				const decision: OwnerDecision | null = chartId
					? indexOf(chartId).decide(record.timestamp)
					: null;
				const owner = decision?.moved ? (decision.ownerDay ?? clockDay) : clockDay;
				const shown: SstOwnedRecord =
					decision?.moved && decision.ownerDay !== null
						? {
								...record,
								displayOwner: {
									chart: entry.chart?.id ?? entry.pair,
									clockDay,
									ownerDay: decision.ownerDay,
									mcId: decision.mcId,
									mcStart: decision.mcStart ?? '',
									...zoned,
								},
							}
						: record;
				if (requested.has(owner)) {
					const day = listed.get(owner) ?? new Map<string, SstOwnedRecord[]>();
					day.set(entry.key, [...(day.get(entry.key) ?? []), shown]);
					listed.set(owner, day);
				}
				if (decision?.moved && requested.has(clockDay)) {
					const key = `${clockDay}|${entry.key}`;
					left.set(key, [...(left.get(key) ?? []), { record, decision }]);
				}
			}
		}
	}

	const result = new Map<TradingDay, OwnerDayResult>();
	for (const day of requested) {
		const own = input.clock.get(day);
		if (!own) continue;
		let movedIn = 0;
		let movedOut = 0;
		const charts = own.map((entry) => {
			const mine = listed.get(day)?.get(entry.key) ?? [];
			const gone = left.get(`${day}|${entry.key}`) ?? [];
			const entered = mine.filter((record) => record.displayOwner !== undefined).length;
			if (entered === 0 && gone.length === 0) return entry;
			movedIn += entered;
			movedOut += gone.length;
			const records = sortAsc(mine);
			return {
				...entry,
				records,
				latestStatus: latestStatusOf(records),
				pointers: pointersOf(entry, day, gone).map((pointer) => ({ ...pointer, ...zoned })),
			};
		});
		result.set(day, { charts, movedIn, movedOut });
	}
	return result;
}
