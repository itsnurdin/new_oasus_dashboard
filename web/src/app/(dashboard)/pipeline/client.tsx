'use client';

import { useQueryStates } from 'nuqs';
import { useState } from 'react';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { VirtualSort } from '@/components/virtual-table';
import { CHARTS, type ChartId, isChartId } from '@/config/charts';
import { PIPELINE_MAX_LIMIT } from '@/config/paging';
import { useGetPipelineAll } from '@/services/pipeline/get-pipeline-all';
import type { PipelineAll } from '@/services/pipeline/types';
import { PipelineNotices } from './_components/pipeline-notices';
import { PipelineTable } from './_components/pipeline-table';
import { PipelineToolbar } from './_components/pipeline-toolbar';
import { csvFileName, downloadCsv, toCsv } from './_lib/csv';
import { detectColumnKinds, searchPipelineRows, sortPipelineRows } from './_lib/typed-sort';
import { pipelineSearchParams, pipelineUrlOptions } from './search-params';

type SortByChart = Partial<Record<ChartId, VirtualSort | null>>;

function visibleRows(data: PipelineAll, chart: ChartId, q: string, sort: VirtualSort | null) {
	const rows = data.byChart[chart];
	const kinds = detectColumnKinds(rows, data.columns);
	const searched = searchPipelineRows(rows, data.columns, q);
	const sorted = sortPipelineRows(
		searched,
		sort,
		sort ? (kinds[sort.columnId] ?? 'text') : 'text',
	);
	return { kinds, rows: sorted };
}

function InvalidRangeAlert() {
	return (
		<p role="alert" className="text-xs text-destructive">
			The start date is after the end date. Pick a start on or before the end.
		</p>
	);
}

export function PipelineClient() {
	const [{ chart, from, to, q }, setParams] = useQueryStates(
		pipelineSearchParams,
		pipelineUrlOptions,
	);
	const [sortByChart, setSortByChart] = useState<SortByChart>({});
	const rangeValid = from <= to;
	const range = { from, to, limit: PIPELINE_MAX_LIMIT };
	const query = useGetPipelineAll(range, rangeValid);
	const scope = `${from}..${to}`;
	const sort = sortByChart[chart] ?? null;
	const view = query.data ? visibleRows(query.data, chart, q, sort) : null;
	const chartLabel = CHARTS.find((entry) => entry.id === chart)?.label ?? chart;

	function exportCsv() {
		if (!query.data || !view) return;
		downloadCsv(csvFileName(chart, from, to), toCsv(query.data.columns, view.rows));
	}

	return (
		<div className="flex flex-col gap-4">
			<PipelineToolbar
				from={from}
				to={to}
				q={q}
				onRangeChange={(next) => {
					setSortByChart({});
					void setParams(next);
				}}
				onSearchChange={(value) => void setParams({ q: value })}
				onExport={exportCsv}
				exportDisabled={!view || view.rows.length === 0}
			/>
			{rangeValid ? null : <InvalidRangeAlert />}
			{query.isError ? (
				<ProblemErrorState error={query.error} onRetry={() => query.refetch()} />
			) : null}
			{rangeValid && query.isPending ? (
				<Skeleton className="h-96 w-full rounded-2xl" />
			) : null}
			{query.data && view ? (
				<>
					<PipelineNotices data={query.data} />
					<Tabs
						value={chart}
						onValueChange={(value) => {
							if (isChartId(value)) void setParams({ chart: value });
						}}
					>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<TabsList aria-label="Chart">
								{CHARTS.map((entry) => (
									<TabsTrigger
										key={entry.id}
										value={entry.id}
										count={query.data.byChart[entry.id].length}
									>
										{entry.label}
									</TabsTrigger>
								))}
							</TabsList>
							<p className="text-xs text-muted-foreground">
								<span className="font-mono tabular-nums">
									{view.rows.length.toLocaleString('en-US')}
								</span>{' '}
								of{' '}
								<span className="font-mono tabular-nums">
									{query.data.byChart[chart].length.toLocaleString('en-US')}
								</span>{' '}
								rows · {chartLabel} · {from}..{to} ·{' '}
								<span className="font-mono tabular-nums">
									{query.data.total.toLocaleString('en-US')}
								</span>{' '}
								rows in all charts
							</p>
						</div>
						<TabsContent value={chart}>
							<PipelineTable
								key={`${scope}:${chart}`}
								chart={chart}
								scope={scope}
								columns={query.data.columns}
								kinds={view.kinds}
								rows={view.rows}
								sort={sort}
								onSortChange={(next) =>
									setSortByChart((prev) => ({ ...prev, [chart]: next }))
								}
								emptyTitle={
									q.trim() !== '' && query.data.byChart[chart].length > 0
										? 'No rows match the search'
										: `No data for ${chartLabel}`
								}
								emptyDescription={`${from}..${to}`}
							/>
						</TabsContent>
					</Tabs>
				</>
			) : null}
		</div>
	);
}
