'use client';

import { usePathname } from 'next/navigation';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { TelemetryDesk } from '@/components/layout/desk/telemetry-desk';
import { CHART_IDS } from '@/config/charts';
import { useActiveRange } from '@/hooks/use-active-range';
import { useActiveZone } from '@/hooks/use-active-zone';
import { latestActivity, summarizePairs } from '@/lib/desk-summary';
import { daysInRange } from '@/lib/trading-range';
import { routes } from '@/routes';
import { useSstRange } from '@/services/sst/get-sst-range';

/**
 * Connects the desk to the active range and the global zone (`useActiveZone`) on every page: the summaries are those of
 * the zone the page shows. A page without a zone control (Setting, Crypto Test, Status) reads Zone 1.
 */
export function DeskPanel() {
	const { range } = useActiveRange();
	const { zone } = useActiveZone();
	const pathname = usePathname();
	const [selected, setSelected] = useQueryState('chart', {
		...parseAsStringLiteral(CHART_IDS),
		history: 'replace',
		shallow: true,
	});
	const days = useMemo(() => (range ? daysInRange(range) : []), [range]);
	const feed = useSstRange(days, zone);
	const summaries = useMemo(() => summarizePairs(feed.charts), [feed.charts]);
	const activity = useMemo(() => latestActivity(feed.charts, zone), [feed.charts, zone]);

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
