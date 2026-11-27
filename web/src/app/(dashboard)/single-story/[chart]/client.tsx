'use client';

import { useQueryStates } from 'nuqs';
import { useMemo } from 'react';
import { BaseCard } from '@/components/card/base-card';
import { DataTable } from '@/components/data-table';
import { createMarketColumns } from '@/components/market-columns';
import { TimezoneSwitch } from '@/components/timezone-switch';
import { type ChartId, chartById } from '@/config/charts';
import { timezoneLabel } from '@/lib/timezone';
import { labelOf } from '@/lib/trading-day';
import { PAIR_HISTORY_WINDOW, useGetPairHistory } from '@/services/pairs/get-pair-history';
import { filterMarketRows, PAIR_HISTORY_TIMEZONE } from '@/services/pairs/mappers';
import { ChartSwitcher } from '../_components/chart-switcher';
import { HeroCard } from '../_components/hero-card';
import { HistoryToolbar } from '../_components/history-toolbar';
import {
	SINGLE_STORY_DEFAULT_LIMIT,
	SINGLE_STORY_DEFAULT_TZ,
	singleStorySearchParams,
	singleStoryUrlOptions,
} from '../search-params';

function rangeText(from: string | null, to: string | null): string {
	if (!from && !to) return 'all trading days';
	return `${from ? labelOf(from) : '…'} to ${to ? labelOf(to) : '…'}`;
}

/** Query string the chart links carry over (rows per page, display timezone); defaults are omitted. */
function searchOf(params: { limit: number; tz: string }): string {
	const query = new URLSearchParams();
	if (params.limit !== SINGLE_STORY_DEFAULT_LIMIT) query.set('limit', String(params.limit));
	if (params.tz !== SINGLE_STORY_DEFAULT_TZ) query.set('tz', params.tz);
	const text = query.toString();
	return text === '' ? '' : `?${text}`;
}

/**
 * Single Story of one chart: latest-row hero + history table. The history window is the latest
 * PAIR_HISTORY_WINDOW rows, refetched every 30 s on this route only; search and the trading-day
 * range filter that window on the client, `limit` sets the rows per page.
 */
export function SingleStoryClient({ chartId }: { chartId: ChartId }) {
	const chart = chartById(chartId);
	const [params, setParams] = useQueryStates(singleStorySearchParams, singleStoryUrlOptions);
	const query = useGetPairHistory(chartId);
	const rows = query.data?.rows ?? [];
	const filtered = filterMarketRows(rows, params);
	const columns = useMemo(
		() => createMarketColumns(PAIR_HISTORY_TIMEZONE, params.tz),
		[params.tz],
	);
	const zoneLabel = timezoneLabel(params.tz);
	const search = searchOf(params);

	return (
		<div className="flex flex-col gap-4">
			<ChartSwitcher active={chartId} search={search} />
			<HeroCard
				chart={chart}
				latest={rows[0]}
				loading={query.isPending}
				fetchedAt={query.data?.fetchedAt ?? null}
				tz={params.tz}
			/>
			<TimezoneSwitch value={params.tz} onChange={(tz) => void setParams({ tz })} />
			<HistoryToolbar
				q={params.q}
				from={params.from}
				to={params.to}
				limit={params.limit}
				onChange={(next) => void setParams(next)}
			/>
			<BaseCard
				title={`${chart.label} · history`}
				description={`${filtered.length} of ${rows.length} rows (latest ${PAIR_HISTORY_WINDOW}) · ${rangeText(params.from, params.to)} · times ${zoneLabel}, UTC beneath`}
			>
				<DataTable
					key={`${chartId}:${params.limit}`}
					columns={columns}
					data={filtered}
					loading={query.isPending}
					error={query.isError ? query.error : undefined}
					onRetry={() => query.refetch()}
					emptyTitle={
						rows.length > 0 ? 'No rows match the filters' : `No data for ${chart.label}`
					}
					emptyDescription={
						rows.length > 0
							? 'Change or clear the search and the trading-day range.'
							: undefined
					}
					defaultPageSize={params.limit}
					pageSizeOptions={[params.limit]}
					getRowId={(row) => row.id}
					framed={false}
				/>
			</BaseCard>
		</div>
	);
}
