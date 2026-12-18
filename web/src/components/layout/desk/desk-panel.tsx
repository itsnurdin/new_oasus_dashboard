'use client';

import { usePathname } from 'next/navigation';
import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { TelemetryDesk } from '@/components/layout/desk/telemetry-desk';
import { CHART_IDS } from '@/config/charts';
import { useActiveRange } from '@/hooks/use-active-range';
import { latestActivity, summarizePairs } from '@/lib/desk-summary';
import { daysInRange } from '@/lib/trading-range';
import { routes } from '@/routes';
import { useSstRange } from '@/services/sst/get-sst-range';
import { useSstZones } from '@/services/sst/get-sst-zones';
import { DEFAULT_ZONE, defaultZoneOf } from '@/services/sst/mappers';

/**
 * Connects the desk to the active range. Only Set Story honours the zone of the URL (default zone as Set Story); every
 * other page stays Zone 1 like its body, so a `?zone=Zone 2` URL never feeds Zone 2 summaries to its desk (D62).
 */
export function DeskPanel() {
	const { range } = useActiveRange();
	const [zoneParam] = useQueryState('zone', parseAsString);
	const pathname = usePathname();
	const [selected, setSelected] = useQueryState('chart', {
		...parseAsStringLiteral(CHART_IDS),
		history: 'replace',
		shallow: true,
	});
	const zones = useSstZones();
	const onSetStory = pathname.startsWith(routes.web.setStory.index);
	const zone = onSetStory
		? zoneParam || (zones.data ? defaultZoneOf(zones.data) : undefined)
		: DEFAULT_ZONE;
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const feed = useSstRange(days, zone);
	const summaries = useMemo(() => summarizePairs(feed.charts), [feed.charts]);
	const activity = useMemo(() => latestActivity(feed.charts), [feed.charts]);

	return (
		<TelemetryDesk
			summaries={summaries}
			activity={activity}
			loading={feed.isPending && !range}
			selection={
				pathname === routes.web.chart
					? {
							chart: selected ?? 'peth',
							onSelect: (id) => void setSelected(id === 'peth' ? null : id),
						}
					: undefined
			}
		/>
	);
}
