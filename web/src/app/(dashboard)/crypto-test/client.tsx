'use client';

import { RefreshCwIcon } from 'lucide-react';
import { useQueryStates } from 'nuqs';
import { useMemo } from 'react';
import { BaseCard } from '@/components/card/base-card';
import { FreshnessStrip } from '@/components/data-freshness';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { AqValue, SignalBadge } from '@/components/market-cells';
import { createMarketColumns } from '@/components/market-columns';
import { TimezoneSwitch } from '@/components/timezone-switch';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LIVE_REFETCH_MS } from '@/config/cache';
import { CHARTS, chartById, isChartId } from '@/config/charts';
import { useNow } from '@/hooks/use-now';
import { freshnessOfCharts } from '@/lib/data-freshness';
import { timezoneLabel } from '@/lib/timezone';
import { useGetCryptoTest } from '@/services/crypto-test/get-crypto-test';
import { cryptoTestRowCount } from '@/services/crypto-test/mappers';
import type { CryptoTest } from '@/types/crypto-test';
import { cryptoTestSearchParams, cryptoTestUrlOptions } from './search-params';

function UnmappedNotice({ data }: { data: CryptoTest }) {
	if (data.unmapped.length === 0) return null;
	return (
		<p role="status" className="text-xs text-muted-foreground">
			Rows under keys outside the six charts:{' '}
			{data.unmapped.map((entry) => (
				<span key={entry.key} className="mr-2 font-mono">
					{entry.key} ({entry.rows.length})
				</span>
			))}
		</p>
	);
}

/**
 * Crypto Test: forex result tables served under crypto names, per timezone variant. Zone and
 * trading day come from lib/trading-day (UTC rule), not the old New York 13-17 rule.
 */
export function CryptoTestClient() {
	const [{ tz, chart }, setParams] = useQueryStates(cryptoTestSearchParams, cryptoTestUrlOptions);
	const query = useGetCryptoTest(tz);
	const columns = useMemo(() => createMarketColumns(tz), [tz]);
	const zoneLabel = timezoneLabel(tz);
	const def = chartById(chart);
	const rows = query.data?.byChart[chart] ?? [];
	const latest = rows[0];
	const now = useNow(LIVE_REFETCH_MS);
	const freshness = useMemo(
		() => (query.data ? freshnessOfCharts(query.data.byChart, tz, now) : []),
		[query.data, tz, now],
	);

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<TimezoneSwitch value={tz} onChange={(next) => void setParams({ tz: next })} />
				<Button
					variant="outline"
					onClick={() => query.refetch()}
					disabled={query.isFetching}
				>
					<RefreshCwIcon data-icon="inline-start" />
					Refresh
				</Button>
				{query.data?.fetchedAt ? (
					<span className="font-mono text-xs text-muted-foreground tabular-nums">
						fetched {query.data.fetchedAt}
					</span>
				) : null}
			</div>
			{query.isError ? (
				<ProblemErrorState error={query.error} onRetry={() => query.refetch()} />
			) : query.isPending ? (
				<Skeleton className="h-96 w-full rounded-2xl" />
			) : cryptoTestRowCount(query.data) === 0 ? (
				<EmptyState
					kind="no-data"
					framed
					title={`No data for ${tz}`}
					description="The data service returned no rows for this timezone variant."
				/>
			) : (
				<>
					<FreshnessStrip entries={freshness} />
					<UnmappedNotice data={query.data} />
					<Tabs
						value={chart}
						onValueChange={(value) => {
							if (isChartId(value)) void setParams({ chart: value });
						}}
					>
						<TabsList aria-label="Chart" className="flex-wrap">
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
					</Tabs>
					<BaseCard
						title={`${def.label} · ${tz}`}
						description={`${rows.length} rows · ${def.historyPair} · times ${zoneLabel}, UTC beneath`}
						headerRight={
							latest ? (
								<span className="flex items-center gap-2 text-xs text-muted-foreground">
									Latest
									<SignalBadge signal={latest.signal} />
									<AqValue aqNum={latest.aqNum} aqText={latest.aqText} />
								</span>
							) : null
						}
					>
						<DataTable
							key={`${tz}:${chart}`}
							columns={columns}
							data={[...rows]}
							emptyTitle={`No data for ${def.label} · ${tz}`}
							getRowId={(row) => row.id}
							framed={false}
						/>
					</BaseCard>
				</>
			)}
		</div>
	);
}
