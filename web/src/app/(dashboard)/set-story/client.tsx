'use client';

import { useQueryStates } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { LegendChips } from '@/components/pair-filter/legend-chips';
import { WindowedList } from '@/components/windowed-list';
import { ZoneContextNote } from '@/components/zone-note';
import { useActiveRange } from '@/hooks/use-active-range';
import { useActiveZone } from '@/hooks/use-active-zone';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { zoneSpecOf, zoneWindowText } from '@/lib/trading-day';
import { daysInRange, rangeLabel } from '@/lib/trading-range';
import { useSstLiveStatus } from '@/services/sst/get-sst-live-status';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { liveDayOf, liveDaysOf, openLiveDaysOf } from '@/services/sst/mappers';
import { usePairFilter } from '@/stores/pair-filter';
import { useViewSettings } from '@/stores/view-settings';
import { LivePageStrip } from './_components/live-page-strip';
import { type BulkOpen, SetStoryDay } from './_components/set-story-day';
import { ChartCardsSkeleton } from './_components/states';
import { SstToolbar } from './_components/toolbar';
import { setStorySearchParams, setStoryUrlOptions } from './search-params';

/** First guess of one day block in px; the real height is measured when the block mounts. */
const DAY_BLOCK_ESTIMATE = 1600;

/**
 * Crypto Set Story: the trading-day range of the page head (clock values labelled ET), one block
 * per day, six chart cards in the fixed order per block, one row per minute and one sub-row per
 * sst record. State lives in the URL.
 */
export function SetStoryClient() {
	const [url, setUrl] = useQueryStates(setStorySearchParams, setStoryUrlOptions);
	const { range, isError: datesError, isPending: datesPending } = useActiveRange();
	const zones = useSstZones();
	// Cache-dependent branches wait for hydration: the cache can hold data the server HTML lacks.
	const hydrated = useIsHydrated();
	// The ONE global zone (top-bar dropdown, `?zone=`): `value` is known on the first render, `zone` once the list settled.
	const { value: zoneValue, zone, spec, isDefault, isUnknown } = useActiveZone();
	// A zone the live engine does not serve (an unconfigured zone) reads no live status: no live strip, no live day block
	// and no polling.
	const liveServed = spec?.liveServed ?? false;
	// D54: live status of the zone (same query as the day list), 30 s poll; days only while serving is enabled.
	const liveStatus = useSstLiveStatus(zoneSpecOf(zoneValue).liveServed, zoneValue);
	// D54: the open live days poll in every day block whose owner windows reach them.
	const openLiveDaysAll = useMemo(
		() => (hydrated ? openLiveDaysOf(liveStatus.data) : undefined),
		[hydrated, liveStatus.data],
	);
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	// D54 / LIVE-03: the cycle alerts and the open live days outside the range, once per page.
	const liveDays = hydrated && liveServed ? liveDaysOf(liveStatus.data) : [];
	const lookupError = hydrated && !range && (datesError || zones.isError);
	const settings = useViewSettings();
	const mode = url.mode ?? settings.defaultMode;
	const layout = url.layout ?? settings.defaultLayout;
	const compact = settings.density === 'compact';
	const rangeKey = range ? `${range.start}:${range.end}` : '';
	const [bulk, setBulk] = useState<BulkOpen>({ open: true, epoch: 0 });

	// Preferences live in localStorage; rehydrate after mount so server and client markup match.
	useEffect(() => {
		void useViewSettings.persist.rehydrate();
	}, []);
	// Auto-expand: every chart group opens again on a new range and when the setting turns on.
	// biome-ignore lint/correctness/useExhaustiveDependencies: rangeKey is the trigger
	useEffect(() => {
		if (settings.autoExpand) setBulk((current) => ({ open: true, epoch: current.epoch + 1 }));
	}, [rangeKey, settings.autoExpand]);

	function clearFilters() {
		void setUrl({ q: null, status: null, chart: null, dz: null, ws: null });
		usePairFilter.getState().showAll();
	}

	return (
		<PageShell>
			<PageHead
				title="Crypto Set Story"
				info={
					range
						? isDefault
							? `${rangeLabel(range, zoneValue)} · ${zoneWindowText(zoneValue)} · times are ET · ${zone ?? ''}`
							: `${rangeLabel(range, zoneValue)} · times are ET · ${zoneValue}`
						: isDefault
							? 'Trading day starts 17:00 ET'
							: zoneWindowText(zoneValue)
				}
			/>
			{isDefault ? null : (
				<ZoneContextNote zone={zoneValue} noData={isUnknown && liveDays.length === 0} />
			)}
			<LegendChips />
			<LivePageStrip days={liveDays} shown={days} />
			<SstToolbar
				q={url.q}
				datasetZone={zone}
				zone={url.dz}
				withStatus={url.ws}
				mode={mode}
				layout={layout}
				dir={url.order}
				compact={compact}
				allOpen={bulk.open}
				onSearch={(q) => setUrl({ q: q || null })}
				onZone={(next) => setUrl({ dz: next })}
				onWithStatus={(on) => setUrl({ ws: on ? true : null })}
				onMode={(next) => setUrl({ mode: next })}
				onLayout={(next) => setUrl({ layout: next })}
				onDir={(next) => setUrl({ order: next === 'asc' ? null : next })}
				onCompact={(on) => settings.set({ density: on ? 'compact' : 'comfortable' })}
				onToggleAll={() =>
					setBulk((current) => ({ open: !current.open, epoch: current.epoch + 1 }))
				}
			/>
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
					title={isDefault ? 'No trading days' : `No trading days for ${zoneValue}`}
					description={
						isDefault
							? 'The sst table holds no rows yet.'
							: `The sst table holds no rows for ${zoneValue}.`
					}
				/>
			) : !range || !zone ? (
				<ChartCardsSkeleton />
			) : (
				<WindowedList
					items={days}
					getKey={(day) => day}
					estimateSize={DAY_BLOCK_ESTIMATE}
					noun={days.length === 1 ? 'trading day' : 'trading days'}
					itemClassName="pb-8"
					renderItem={(day) => (
						<SetStoryDay
							day={day}
							zone={zone}
							showHeading={days.length > 1}
							mode={mode}
							layout={layout}
							dir={url.order}
							compact={compact}
							bulk={bulk}
							live={
								hydrated && liveServed ? liveDayOf(liveStatus.data, day) : undefined
							}
							openLiveDays={liveServed ? openLiveDaysAll : undefined}
							onClearFilters={clearFilters}
						/>
					)}
				/>
			)}
		</PageShell>
	);
}
