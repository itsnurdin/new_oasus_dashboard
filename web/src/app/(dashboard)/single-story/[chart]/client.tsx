'use client';

import { useQueryStates } from 'nuqs';
import { BaseCard } from '@/components/card/base-card';
import { DataTable } from '@/components/data-table';
import { type ChartId, chartById } from '@/config/charts';
import { labelOf } from '@/lib/trading-day';
import { PAIR_HISTORY_WINDOW, useGetPairHistory } from '@/services/pairs/get-pair-history';
import { filterMarketRows } from '@/services/pairs/mappers';
import { ChartSwitcher } from '../_components/chart-switcher';
import { marketColumns } from '../_components/columns';
import { HeroCard } from '../_components/hero-card';
import { HistoryToolbar } from '../_components/history-toolbar';
import {
	SINGLE_STORY_DEFAULT_LIMIT,
	singleStorySearchParams,
	singleStoryUrlOptions,
} from '../search-params';

function rangeText(from: string | null, to: string | null): string {
	if (!from && !to) return 'all trading days';
	return `${from ? labelOf(from) : '…'} to ${to ? labelOf(to) : '…'}`;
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
	const search = params.limit === SINGLE_STORY_DEFAULT_LIMIT ? '' : `?limit=${params.limit}`;

	return (
		<div className="flex flex-col gap-4">
			<ChartSwitcher active={chartId} search={search} />
			<HeroCard
				chart={chart}
				latest={rows[0]}
				loading={query.isPending}
				fetchedAt={query.data?.fetchedAt ?? null}
			/>
			<HistoryToolbar
				q={params.q}
				from={params.from}
				to={params.to}
				limit={params.limit}
				onChange={(next) => void setParams(next)}
			/>
			<BaseCard
				title={`${chart.label} · history`}
				description={`${filtered.length} of ${rows.length} rows (latest ${PAIR_HISTORY_WINDOW}) · ${rangeText(params.from, params.to)} · times UTC`}
			>
				<DataTable
					key={`${chartId}:${params.limit}`}
					columns={marketColumns}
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
