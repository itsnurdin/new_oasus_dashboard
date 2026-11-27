'use client';

import { useQueryStates } from 'nuqs';
import { useMemo } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { LegendChips } from '@/components/pair-filter/legend-chips';
import { useActiveRange } from '@/hooks/use-active-range';
import { daysInRange, rangeLabel } from '@/lib/trading-range';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { defaultZoneOf } from '@/services/sst/mappers';
import { SetStoryDay } from './_components/set-story-day';
import { ChartCardsSkeleton } from './_components/states';
import { ZoneTabs } from './_components/zone-tabs';
import { setStorySearchParams, setStoryUrlOptions } from './search-params';

/**
 * Crypto Set Story: the trading-day range of the page head (clock values labelled ET), one block
 * per day, six chart cards in the fixed order per block, one row per minute and one sub-row per
 * sst record. State lives in the URL.
 */
export function SetStoryClient() {
	const [url, setUrl] = useQueryStates(setStorySearchParams, setStoryUrlOptions);
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	const zones = useSstZones();
	const zone = url.zone || (zones.data ? defaultZoneOf(zones.data) : undefined);
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const lookupError = !range && (datesError || zones.isError);

	return (
		<PageShell>
			<PageHead
				title="Crypto Set Story"
				info={
					range
						? `${rangeLabel(range)} · trading day starts 17:00 ET · times are ET · ${zone ?? ''}`
						: 'Trading day starts 17:00 ET'
				}
			/>
			<ZoneTabs
				zones={zones.data ?? []}
				value={zone}
				onChange={(next) => setUrl({ zone: next })}
			/>
			<LegendChips />
			{lookupError ? (
				<ProblemErrorState
					error={zones.error}
					onRetry={() => {
						void zones.refetch();
					}}
				/>
			) : !range && !datesPending && !datesError ? (
				<EmptyState
					kind="no-data"
					framed
					title="No trading days"
					description="The sst table holds no rows yet."
				/>
			) : !range || !zone ? (
				<ChartCardsSkeleton />
			) : (
				<div className="flex flex-col gap-8">
					{days.map((day) => (
						<SetStoryDay
							key={day}
							day={day}
							zone={zone}
							showHeading={days.length > 1}
						/>
					))}
				</div>
			)}
		</PageShell>
	);
}
