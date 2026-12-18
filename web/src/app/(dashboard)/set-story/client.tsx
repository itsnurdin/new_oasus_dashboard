'use client';

import { useQueryStates } from 'nuqs';
import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import { PageHead } from '@/components/layout/page-head';
import { PageShell } from '@/components/page-header';
import { LegendChips } from '@/components/pair-filter/legend-chips';
import { WindowedList } from '@/components/windowed-list';
import { useActiveRange } from '@/hooks/use-active-range';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { zoneRangesText, zoneSpecOf, zoneWindowText } from '@/lib/trading-day';
import { daysInRange, rangeLabel } from '@/lib/trading-range';
import { useSstLiveStatus } from '@/services/sst/get-sst-live-status';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { defaultZoneOf, liveDayOf, liveDaysOf, openLiveDaysOf } from '@/services/sst/mappers';
import { usePairFilter } from '@/stores/pair-filter';
import { useViewSettings } from '@/stores/view-settings';
import { LivePageStrip } from './_components/live-page-strip';
import { type BulkOpen, SetStoryDay } from './_components/set-story-day';
import { ChartCardsSkeleton } from './_components/states';
import { SstToolbar } from './_components/toolbar';
import { ZoneTabs } from './_components/zone-tabs';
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
	// D54: live status (same query as the day list), 30 s poll; days only while serving is enabled.
	const liveStatus = useSstLiveStatus();
	// Cache-dependent branches wait for hydration: the cache can hold data the server HTML lacks.
	const hydrated = useIsHydrated();
	// D54: the open live days poll in every day block whose owner windows reach them.
	const openLiveDaysAll = useMemo(
		() => (hydrated ? openLiveDaysOf(liveStatus.data) : undefined),
		[hydrated, liveStatus.data],
	);
	const zone = hydrated
		? url.zone || (zones.data ? defaultZoneOf(zones.data) : undefined)
		: undefined;
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const spec = zoneSpecOf(zone);
	// A zone the live engine does not serve (Zone 2) shows no live strip, no live day block and no per-day
	// clock-window polling; the zone-independent live-status query above still polls every 30 s.
	const liveServed = spec.liveServed;
	// D54 / LIVE-03: the cycle alerts and the open live days outside the range, once per page.
	const liveDays = hydrated && liveServed ? liveDaysOf(liveStatus.data) : [];
	const rangesPart = spec.name === 'Zone 1' ? '' : ` · ${zoneRangesText(zone)}`;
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
						? `${rangeLabel(range)} · ${zoneWindowText(zone)}${rangesPart} · times are ET · ${zone ?? ''}`
						: 'Trading day starts 17:00 ET'
				}
			/>
			<ZoneTabs
				zones={hydrated ? (zones.data ?? []) : []}
				value={zone}
				onChange={(next) => setUrl({ zone: next })}
			/>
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
					title="No trading days"
					description="The sst table holds no rows yet."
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
