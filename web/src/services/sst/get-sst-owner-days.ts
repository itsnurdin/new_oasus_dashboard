'use client';

import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { CHART_IDS, type ChartId } from '@/config/charts';
import type { McRowInput } from '@/lib/mc-ownership';
import { pipelineChunksOf } from '@/lib/pipeline-chunks';
import { OWNER_LOOKAHEAD_DAYS, ownerSpanOf } from '@/lib/sst-owner';
import { ownerDaysOf } from '@/lib/sst-owner-days';
import { addTradingDays, type TradingDay, zoneSpecOf } from '@/lib/trading-day';
import { useGetPipelineChunks } from '@/services/pipeline/get-pipeline-chunks';
import { pipelineQueryKeys } from '@/services/pipeline/query-keys';
import type { PipelineAll } from '@/types/pipeline';
import type {
	OwnerDayResult,
	OwnerDaysParts,
	SetStoryChart,
	SstOwnerDays,
	SstQueryPart,
} from '@/types/sst';
import { sstGroupedQueryOptions } from './get-sst-grouped';
import { sstQueryKeys } from './query-keys';

/**
 * D44: the sst of trading days by OWNER day. The API cuts sst by the clock window of a day; a record counted after the day
 * cut of the zone (17:00 in Zone 1) whose MC started earlier is listed on the MC's start day (`lib/sst-owner.ts`). This is the ONE read path of that rule
 * (Set Story day blocks, Single Story recap): it loads the clock windows `D .. D+3` through the cached per-day queries of
 * `useSstGrouped` (same keys, so a day is fetched once for all pages) and the pipeline rows in fixed chunks
 * (`useGetPipelineChunks`), and returns, per requested day, the records that day lists.
 *
 * Loading: `pending` until every clock window and every pipeline chunk answered (or failed); the page shows a skeleton
 * instead of the clock-day listing, so a record never flashes on the wrong day. Fallback: a failed pipeline load, a
 * truncated chart (row limit) or a failed later clock window keeps the affected records on their CLOCK day and says so in
 * `notice`; an error on a REQUESTED day is an error.
 *
 * The pipeline rows are read for the active zone (`zone` is sent and keyed only when it is not Zone 1). Zone bypass
 * (`ZoneSpec.ownerDayJoin`): a zone without a pipeline stream (a zone the registry does not configure) is NOT joined to
 * Zone 1 rows. It reads only the requested clock windows and no pipeline chunk, lists every record on the clock window the
 * API served it in, and says so in `notice` (`NO_OWNER_JOIN_NOTICE`).
 */
export const NO_OWNER_JOIN_NOTICE =
	'This zone has no pipeline rows: its records are listed by their clock window, not by the day their MC started.';
const NO_DAYS: ReadonlyMap<TradingDay, OwnerDayResult> = new Map();
const NO_LIVE_DAYS: ReadonlySet<TradingDay> = new Set();

/**
 * D54: the clock windows that poll. Every window `D..D+3` of a requested open live day polls, and any window that is
 * itself an open live day (a final day's later window can be the open day). Everything else keeps SST_STALE_TIME.
 */
export function livePollingDaysOf(
	days: readonly TradingDay[],
	clockDays: readonly TradingDay[],
	openLive: ReadonlySet<TradingDay>,
): ReadonlySet<TradingDay> {
	if (openLive.size === 0) return NO_LIVE_DAYS;
	const windows = new Set<TradingDay>();
	for (const day of days)
		if (openLive.has(day))
			for (let shift = 0; shift <= OWNER_LOOKAHEAD_DAYS; shift++)
				windows.add(addTradingDays(day, shift));
	return new Set(clockDays.filter((day) => windows.has(day) || openLive.has(day)));
}

/** The clock windows a set of requested days reads, ascending, without duplicates. */
export function clockDaysOf(days: readonly TradingDay[], zone?: string): TradingDay[] {
	const all = new Set<TradingDay>();
	const lookahead = zoneSpecOf(zone).ownerDayJoin ? OWNER_LOOKAHEAD_DAYS : 0;
	for (const day of days)
		for (let shift = 0; shift <= lookahead; shift++) all.add(addTradingDays(day, shift));
	return [...all].sort();
}

/** The pipeline chunks a set of requested days reads (`ownerSpanOf`, aligned chunks). */
export function chunksOfDays(
	days: readonly TradingDay[],
	zone?: string,
): { from: string; to: string }[] {
	if (days.length === 0 || !zoneSpecOf(zone).ownerDayJoin) return [];
	const sorted = [...days].sort();
	return pipelineChunksOf(
		ownerSpanOf({ start: sorted[0], end: sorted[sorted.length - 1] }, zone),
	);
}

const MC_ID = 'MC_id';
const TPPDL_TIME = 'TpPdLtime';

/** The loaded chunks as per-chart rows for the owner index. */
export function pipelineRowsOf(chunks: readonly { data?: PipelineAll }[]): {
	rows: Record<ChartId, McRowInput[]>;
	capped: ChartId[];
} {
	const rows = Object.fromEntries(
		CHART_IDS.map((chart) => [chart, [] as McRowInput[]]),
	) as Record<ChartId, McRowInput[]>;
	const capped = new Set<ChartId>();
	for (const chunk of chunks) {
		if (!chunk.data) continue;
		for (const chart of chunk.data.capped) capped.add(chart);
		for (const chart of CHART_IDS)
			for (const row of chunk.data.byChart[chart] ?? [])
				rows[chart].push({
					time: row.cells.time ?? '',
					mcId: row.cells[MC_ID] ?? '',
					mr: row.cells.MR ?? '',
					exitType: row.cells.ExitType ?? '',
					// D49: the owner day of an sst record is the day of its MC's TpPdLtime, as on the Single Story.
					tpPdLtime: row.cells[TPPDL_TIME] ?? '',
				});
	}
	return { rows, capped: [...capped] };
}

/** Pure state of the hook: status, the owner-day listing of every requested day, and the fallback notice. */
export function resolveOwnerDays(parts: OwnerDaysParts): SstOwnerDays {
	const { days, clockDays, sst, chunks, zoneKnown, ownerJoin = true, zone } = parts;
	if (!zoneKnown || days.length === 0) {
		return { status: 'pending', byDay: NO_DAYS, notice: null, error: null };
	}
	const requested = new Set(days);
	const asked = clockDays.map((day, index) => ({ day, part: sst[index] }));
	const failedRequested = asked.find(({ day, part }) => requested.has(day) && part?.isError);
	if (failedRequested) {
		return {
			status: 'error',
			byDay: NO_DAYS,
			notice: null,
			error: failedRequested.part.error,
		};
	}
	const waiting =
		asked.some(({ part }) => part === undefined || part.isPending) ||
		chunks.some((chunk) => chunk.isPending);
	if (waiting) return { status: 'pending', byDay: NO_DAYS, notice: null, error: null };

	const notes: string[] = [];
	const clock = new Map<TradingDay, readonly SetStoryChart[]>();
	let later = false;
	for (const { day, part } of asked) {
		if (part.isError || !part.data) later = true;
		else clock.set(day, part.data);
	}
	if (later) {
		notes.push(
			'A later clock window could not be loaded: a record of an MC that started on this day may be listed late.',
		);
	}
	const chunkFailed = ownerJoin && chunks.some((chunk) => chunk.isError || !chunk.data);
	const loaded = chunkFailed || !ownerJoin ? null : pipelineRowsOf(chunks);
	if (!ownerJoin) {
		notes.push(NO_OWNER_JOIN_NOTICE);
	} else if (chunkFailed) {
		notes.push(
			'The pipeline rows could not be loaded: records are listed by their clock window, not by the day their MC started.',
		);
	} else if (loaded && loaded.capped.length > 0) {
		notes.push(
			`The pipeline rows of ${loaded.capped.join(', ')} hit the row limit: its records are listed by their clock window.`,
		);
	}
	const byDay = ownerDaysOf({
		days,
		clock,
		rows: loaded ? loaded.rows : null,
		loadedFrom: chunks.length > 0 ? chunks[0].from : null,
		capped: loaded ? loaded.capped : [],
		zone,
	});
	return {
		status: 'ready',
		byDay,
		notice: notes.length > 0 ? notes.join(' ') : null,
		error: null,
	};
}

const partOf = (result: {
	data: readonly SetStoryChart[] | undefined;
	isPending: boolean;
	isError: boolean;
	error: Error | null;
}): SstQueryPart => ({
	data: result.data,
	isPending: result.isPending,
	isError: result.isError,
	error: result.error,
});

/**
 * The sst of `days` listed by owner day. `days` must be a stable array (memoise it); `zone` undefined = not yet known.
 * `openLive` = the open live trading days (D54): their clock windows poll (`livePollingDaysOf`).
 * `refetch` retries the failed clock windows and pipeline chunks only.
 */
export function useSstOwnerDays(
	days: readonly TradingDay[],
	zone: string | undefined,
	openLive: ReadonlySet<TradingDay> = NO_LIVE_DAYS,
) {
	const queryClient = useQueryClient();
	const ownerJoin = zoneSpecOf(zone).ownerDayJoin;
	const clockDays = useMemo(() => clockDaysOf(days, zone), [days, zone]);
	const chunkSpans = useMemo(() => chunksOfDays(days, zone), [days, zone]);
	const polling = livePollingDaysOf(days, clockDays, openLive);
	const sst = useQueries({
		queries: clockDays.map((day) => ({
			...sstGroupedQueryOptions({ day, zone: zone ?? '' }, polling.has(day)),
			enabled: zone !== undefined,
		})),
		combine: (results) => results.map(partOf),
	});
	const chunks = useGetPipelineChunks(chunkSpans, zone !== undefined, zone);
	const state = useMemo(
		() =>
			resolveOwnerDays({
				days,
				clockDays,
				sst,
				chunks,
				zoneKnown: zone !== undefined,
				ownerJoin,
				zone,
			}),
		[days, clockDays, sst, chunks, zone, ownerJoin],
	);
	const refetch = () => {
		sst.forEach((part, index) => {
			if (part.isError)
				void queryClient.refetchQueries({
					queryKey: sstQueryKeys.grouped({ day: clockDays[index], zone: zone ?? '' }),
				});
		});
		for (const chunk of chunks) {
			if (chunk.isError)
				void queryClient.invalidateQueries({ queryKey: pipelineQueryKeys.all });
		}
	};
	return { ...state, refetch };
}
