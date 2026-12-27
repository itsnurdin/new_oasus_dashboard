'use client';

import { useQueryStates } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { LegendChips } from '@/components/pair-filter/legend-chips';
import { Skeleton } from '@/components/ui/skeleton';
import { ZoneContextNote } from '@/components/zone-note';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { useActiveRange } from '@/hooks/use-active-range';
import { useActiveZone } from '@/hooks/use-active-zone';
import { brokerRuleNoteOf, pipelineColumnsOf } from '@/lib/pipeline-columns';
import { createPrezoneIndex } from '@/lib/prezone-grey';
import { DEFAULT_ZONE_NAME, nonDefaultZone, zoneSpecOf, zoneWindowText } from '@/lib/trading-day';
import { calendarSpanOf, daysInRange, rangeLabel } from '@/lib/trading-range';
import { useGetPipelineAll } from '@/services/pipeline/get-pipeline-all';
import { useSstRange } from '@/services/sst/get-sst-range';
import { tradeOrdersWindow, useTradeOrders } from '@/services/trade/get-trade-orders';
import { usePairFilter } from '@/stores/pair-filter';
import { useViewSettings } from '@/stores/view-settings';
import { Mt5Notices } from './_components/mt5-notice';
import { PipelineNotices } from './_components/pipeline-notices';
import { TspKpiStrip } from './_components/tsp-kpis';
import { TspTable } from './_components/tsp-table';
import { TspToolbar } from './_components/tsp-toolbar';
import { csvFileName, downloadCsv, toTspLogCsv } from './_lib/csv';
import { joinMt5Orders, type Mt5Source, readySource } from './_lib/mt5-orders';
import { centisText } from './_lib/pips';
import {
	applyTspFilters,
	buildTspLogData,
	flatLogItems,
	groupedLogItems,
	groupTspRows,
	isLogFiltered,
	logRowsOf,
	sortTspRows,
	tspLogKpis,
} from './_lib/tsp-log-view';
import type { SstPoint } from './_lib/tsp-windows';
import { pipelineSearchParams, pipelineUrlOptions } from './search-params';

const ROW_HEIGHT = { comfortable: 36, compact: 28 } as const;
const fmt = (value: number) => value.toLocaleString('en-US');

/**
 * TSP Log (D58): the transaction rows (entry, exit, action) of the six charts that lie inside a non-eGVA tSP window
 * (`#tSP-N` until `#dePrio`) over the shared trading-day range, with the sst status and the pips of each row and one
 * Total pips row per trading day. Flat Chronological or Grouped by Magnetic Cycle; every row and every MC group
 * is in one virtualized table that the page scrolls. Clock values are ET, as stored (D19).
 */
export function PipelineClient() {
	const [url, setUrl] = useQueryStates(pipelineSearchParams, pipelineUrlOptions);
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	// The global zone (top bar, `?zone=`): `zone` is undefined until it has settled (no request starts before), `value` is the
	// URL zone known on the first render. Zone 1 is the default and adds no key to any request.
	const active = useActiveZone();
	const { zone, value: zoneValue } = active;
	const requestZone = nonDefaultZone(zoneValue);
	// Only a traded zone (`ZoneSpec.ordersTraded`) asks for or joins MT5 orders; the decision follows the URL zone, never a cached answer.
	const traded = zoneSpecOf(zoneValue).ordersTraded;
	// The zone of the orders (D72): Zone 1 is the default and adds no key to the request; Zone 2 asks for `?zone=Zone 2`.
	const orderZone = requestZone ?? DEFAULT_ZONE_NAME;
	const settings = useViewSettings();
	const hidden = usePairFilter((state) => state.hidden);
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const sst = useSstRange(days, zone);
	const span = range ? calendarSpanOf(range, zoneValue) : { from: '', to: '' };
	const pipeline = useGetPipelineAll(
		{
			from: span.from,
			to: span.to,
			limit: PIPELINE_MAX_LIMIT,
			...(requestZone === undefined ? {} : { zone: requestZone }),
		},
		range !== undefined,
	);
	// D61: the real MT5 orders of the demo executor, an additional column group. A failure never breaks the page. The window
	// starts one day before the range (`tradeOrdersWindow`); a range over 365 days is not asked for.
	const ordersWindow = range ? tradeOrdersWindow(range) : null;
	const tooLong = traded && range !== undefined && ordersWindow === null;
	const orders = useTradeOrders(
		ordersWindow
			? { ...ordersWindow, ...(requestZone === undefined ? {} : { zone: requestZone }) }
			: { from: '', to: '' },
		traded && ordersWindow !== null,
	);
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
	const rangeKey = range ? `${range.start}:${range.end}` : '';

	useEffect(() => {
		void useViewSettings.persist.rehydrate();
	}, []);
	// Auto-expand: every MC group opens again on a new range and when the setting turns on.
	// biome-ignore lint/correctness/useExhaustiveDependencies: rangeKey is the trigger
	useEffect(() => {
		if (settings.autoExpand) setCollapsed(new Set());
	}, [rangeKey, settings.autoExpand]);

	const data = useMemo(() => {
		if (!range || !pipeline.data || sst.isPending || sst.isError) return null;
		const index = createPrezoneIndex(
			sst.charts.flatMap((entry) => {
				const chart = entry.chart?.id;
				if (chart === undefined) return [];
				return entry.records.map((record) => ({
					chart,
					timestamp: record.timestamp,
					detectionZone: record.detection_zone,
				}));
			}),
			requestZone,
		);
		const points: SstPoint[] = sst.charts.flatMap((entry) => {
			const chart = entry.chart?.id;
			if (chart === undefined) return [];
			return entry.records.map((record) => ({
				id: record.id,
				chart,
				timestamp: record.timestamp,
				status: record.status,
				pips: record.pips,
				aqNum: record.aq_num,
				storyAction: record.story_action,
			}));
		});
		return buildTspLogData(
			pipeline.data.byChart,
			index,
			{ from: range.start, to: range.end },
			points,
			{ zone: requestZone },
		);
	}, [range, pipeline.data, sst.charts, sst.isPending, sst.isError, requestZone]);

	// D-g: a zone that is not traded never reads `orders.data` (the Zone 1 answer can sit in the cache): every row says so.
	const mt5Source = useMemo<Mt5Source>(
		() =>
			!traded
				? { state: 'not-traded', zone: zoneValue }
				: orders.data
					? readySource(orders.data.orders, orders.data.truncated, orderZone)
					: tooLong
						? { state: 'too-long' }
						: orders.isError
							? { state: 'unavailable' }
							: { state: 'pending' },
		[traded, zoneValue, orderZone, orders.data, orders.isError, tooLong],
	);
	// Joined over every listed row (not the filtered ones), so a filter never changes the unmatched count. The carrier of an
	// order that several rows share is chosen later, over the rows shown (`mt5Shown`).
	const mt5 = useMemo(
		() => (data && range ? joinMt5Orders(data.rows, mt5Source, range, requestZone) : undefined),
		[data, range, mt5Source, requestZone],
	);

	const filters = useMemo(
		() => ({ kind: url.kind, windowKind: url.windowKind, q: url.q, hidden }),
		[url.kind, url.windowKind, url.q, hidden],
	);
	const filtered = isLogFiltered(filters);
	const shown = useMemo(
		() => (data ? sortTspRows(applyTspFilters(data.rows, filters), url.order) : []),
		[data, filters, url.order],
	);
	const groups = useMemo(() => (url.mode === 'mc' ? groupTspRows(shown) : []), [url.mode, shown]);
	const items = useMemo(
		() =>
			url.mode === 'mc'
				? groupedLogItems(groups, collapsed, shown, url.order, requestZone)
				: flatLogItems(shown, url.order, requestZone),
		[url.mode, url.order, groups, collapsed, shown, requestZone],
	);
	const mt5Shown = useMemo(() => mt5?.carry(logRowsOf(items)), [mt5, items]);
	const kpis = useMemo(
		() => (data ? tspLogKpis(data, shown, filtered) : null),
		[data, shown, filtered],
	);

	function clearFilters() {
		void setUrl({ q: null, kind: null, windowKind: null });
		usePairFilter.getState().showAll();
	}
	function toggleGroup(key: string) {
		setCollapsed((current) => {
			const next = new Set(current);
			if (!next.delete(key)) next.add(key);
			return next;
		});
	}
	function exportCsv() {
		if (!pipeline.data || !range) return;
		// The file follows the table: its columns and its end-of-day Total pips rows, in the flat order shown.
		downloadCsv(
			csvFileName('all', range.start, range.end, requestZone),
			toTspLogCsv(
				pipelineColumnsOf(pipeline.data.columns, { variant: 'tsp-log', mt5: true }),
				flatLogItems(shown, url.order, requestZone),
				mt5,
				requestZone,
			),
		);
	}

	const loading = !zone || sst.isPending || pipeline.isPending;
	const error = pipeline.isError ? pipeline.error : sst.isError ? sst.error : null;
	function retry() {
		if (pipeline.isError) void pipeline.refetch();
		if (sst.isError) sst.refetch();
	}
	const allOpen = collapsed.size === 0;
	const windowsText = kpis?.hasIspWindows ? 'tSP/iSP windows' : 'tSP windows';
	// Zone 1 keeps its text; another zone names its own window (or says it is not configured).
	const dayText =
		requestZone === undefined ? 'trading day 17:00-17:00 ET' : zoneWindowText(zoneValue);

	return (
		<PageShell>
			<PageHead
				title="TSP Log"
				info={
					range
						? `${rangeLabel(range, zoneValue)} · non-eGVA tSP windows (#tSP-N until #dePrio) and iSP windows (#iSP until #dePrio) · ${dayText} · times are ET`
						: requestZone === undefined
							? 'Trading day starts 17:00 ET'
							: zoneWindowText(zoneValue)
				}
			/>
			{/* One row with the legend: the note adds no vertical gap, so the windowed rows keep their place. */}
			<div className="flex flex-wrap items-center gap-x-4 gap-y-1">
				<LegendChips />
				<ZoneContextNote zone={zoneValue} noData={active.isUnknown} />
			</div>
			<TspToolbar
				q={url.q}
				kind={url.kind}
				windowKind={url.windowKind}
				mode={url.mode}
				dir={url.order}
				allOpen={allOpen}
				exportDisabled={shown.length === 0}
				onSearch={(q) => void setUrl({ q: q || null })}
				onKind={(kind) => void setUrl({ kind: kind === 'all' ? null : kind })}
				onWindowKind={(windowKind) =>
					void setUrl({ windowKind: windowKind === 'all' ? null : windowKind })
				}
				onMode={(mode) => void setUrl({ mode: mode === 'flat' ? null : mode })}
				onDir={(order) => void setUrl({ order: order === 'asc' ? null : order })}
				onToggleAll={() =>
					setCollapsed(allOpen ? new Set(groups.map((group) => group.key)) : new Set())
				}
				onExport={exportCsv}
			/>
			{error ? (
				<ProblemErrorState error={error} onRetry={retry} />
			) : !range && !datesPending && !datesError ? (
				<EmptyState
					kind="no-data"
					framed
					title={
						requestZone === undefined
							? 'No trading days'
							: `No trading days for ${zoneValue}`
					}
					description={
						requestZone === undefined
							? 'The sst table holds no rows yet.'
							: `The sst table holds no rows for ${zoneValue}.`
					}
				/>
			) : loading || !data || !kpis || !range ? (
				<Skeleton className="h-96 w-full rounded-2xl" />
			) : (
				<div className="flex flex-col gap-3">
					{pipeline.data ? <PipelineNotices data={pipeline.data} /> : null}
					{traded ? (
						<Mt5Notices
							query={orders}
							tooLong={tooLong}
							unmatched={mt5?.unmatched ?? []}
							brokerExits={mt5?.brokerExits ?? []}
							onRetry={() => void orders.refetch()}
						/>
					) : null}
					<TspKpiStrip kpis={kpis} zone={requestZone} />
					<p
						data-slot="tsp-count"
						role="status"
						className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
					>
						<span className="font-mono text-foreground tabular-nums">
							{fmt(shown.length)} rows
						</span>
						<span data-slot="tsp-outside">
							{fmt(data.outsideWindows)} of {fmt(data.transactionCount)} transactions
							of this range are outside {windowsText} and not listed
						</span>
						{data.unparsedClockRows > 0 ? (
							<span data-slot="tsp-unparsed">
								{fmt(data.unparsedClockRows)} more with an unparseable clock cannot
								be placed in a window
							</span>
						) : null}
						<span data-slot="tsp-total-line">
							Total pips of the rows shown: {centisText(kpis.totalPipsCentis)}
							{kpis.hasIspWindows ? ' (tSP rows; iSP pips are separate)' : ''}
						</span>
						{kpis.ispWindows > 0 ? (
							<span
								data-slot="tsp-isp-total-line"
								title={brokerRuleNoteOf(requestZone)}
							>
								iSP pips {centisText(kpis.ispPipsCentis)} (inverted), never added to
								the tSP total
							</span>
						) : null}
						{data.orderAnomalies.length > 0 ? (
							<span data-slot="tsp-order-anomalies">
								{fmt(data.orderAnomalies.length)} order record(s) did not fit their
								window and are no order (anomaly)
							</span>
						) : null}
						{data.anomalies.length > 0 ? (
							<span data-slot="tsp-anomalies">
								{fmt(data.anomalies.length)} record(s) of one window kind inside an
								open window of the other kind opened no window
							</span>
						) : null}
						{filtered ? (
							<>
								<span>
									Showing {fmt(shown.length)} of {fmt(data.rows.length)}{' '}
									tSP-window rows
								</span>
								<button
									type="button"
									onClick={clearFilters}
									className="rounded-md border border-border bg-card px-2 py-0.5 text-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
								>
									Clear filters
								</button>
							</>
						) : null}
					</p>
					<TspTable
						items={items}
						columns={pipeline.data?.columns ?? []}
						rowHeight={ROW_HEIGHT[settings.density]}
						label={`tSP window rows of all charts, ${rangeLabel(range, zoneValue)}, times in ET`}
						onToggleGroup={toggleGroup}
						mt5={mt5Shown}
						zone={requestZone}
						empty={
							<EmptyState
								kind={data.rows.length > 0 ? 'search' : 'no-data'}
								size="compact"
								title={
									data.rows.length > 0
										? `${fmt(data.rows.length)} tSP-window rows in this range, 0 match the current filter`
										: active.isUnknown
											? `No data for ${zoneValue}`
											: 'No non-eGVA tSP window in this range'
								}
								description={`${rangeLabel(range, zoneValue)} · ${fmt(data.transactionCount)} transactions of the range are outside tSP windows`}
							/>
						}
					/>
				</div>
			)}
		</PageShell>
	);
}
