'use client';

import { parseAsString, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { TelemetryDesk } from '@/components/layout/desk/telemetry-desk';
import { useActiveRange } from '@/hooks/use-active-range';
import { latestActivity, summarizePairs } from '@/lib/desk-summary';
import { daysInRange } from '@/lib/trading-range';
import { useSstRange } from '@/services/sst/get-sst-range';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { defaultZoneOf } from '@/services/sst/mappers';

/** Connects the desk to the active range and the zone of the URL (default zone as Set Story). */
export function DeskPanel() {
	const { range } = useActiveRange();
	const [zoneParam] = useQueryState('zone', parseAsString);
	const zones = useSstZones();
	const zone = zoneParam || (zones.data ? defaultZoneOf(zones.data) : undefined);
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const feed = useSstRange(days, zone);
	const summaries = useMemo(() => summarizePairs(feed.charts), [feed.charts]);
	const activity = useMemo(() => latestActivity(feed.charts), [feed.charts]);

	return (
		<TelemetryDesk
			summaries={summaries}
			activity={activity}
			loading={feed.isPending && !range}
		/>
	);
}
