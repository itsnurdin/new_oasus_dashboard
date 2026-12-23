'use client';

import { useState } from 'react';
import type { ChartId } from '@/config/charts';
import { withZone } from '@/lib/nuqs/zone-params';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import { routes } from '@/routes';
import { useViewSettings } from '@/stores/view-settings';
import type { SetStoryChart } from '@/types/sst';
import { SetStoryChartGroup } from '../../set-story/_components/chart-group';
import { buildDayView, type ViewLayout } from '../../set-story/_lib/view-model';

const NO_FILTERS = { q: '', statuses: [], chart: 'all', zone: null, withStatus: false } as const;

/**
 * One trading day of the chart's Set Story recap: the same chart group (table or cards) as /set-story, on the darker
 * recap surface. `charts` are the day's cards BY OWNER DAY (D44, `useSstOwnerDays`): the page loads them once for the
 * whole range, so a record never shows on the clock day it was only counted on.
 */
export function StoryDay({
	chart,
	day,
	charts,
	zone,
	layout,
	compact,
	showHeading,
}: {
	chart: ChartId;
	day: TradingDay;
	charts: readonly SetStoryChart[];
	zone: string;
	layout: ViewLayout;
	compact: boolean;
	showHeading: boolean;
}) {
	const autoExpand = useViewSettings((state) => state.autoExpand);
	const [open, setOpen] = useState<boolean | null>(null);
	const dayLabel = labelOf(day, zone);
	const section = buildDayView({
		charts: charts.filter((entry) => entry.chart?.id === chart),
		day,
		filters: { ...NO_FILTERS, datasetZone: zone },
		hiddenCharts: [],
		dir: 'asc',
	}).sections[0];
	return (
		<section
			aria-label={`${chart} Single Story recap ${dayLabel}`}
			data-slot="single-story-day"
			data-day={day}
			className="flex flex-col gap-2"
		>
			{showHeading ? (
				<h3 className="font-mono text-sm font-semibold">
					{dayLabel} · {day}
				</h3>
			) : null}
			{section ? (
				<SetStoryChartGroup
					section={section}
					day={day}
					dayLabel={dayLabel}
					zone={zone}
					open={open ?? autoExpand}
					filtered={false}
					layout={layout}
					dir="asc"
					compact={compact}
					tone="recap"
					ownerHref={(owner) =>
						withZone(
							`${routes.web.singleStory.chart(chart)}?start=${owner}&end=${owner}`,
							{
								get: () => zone,
							},
						)
					}
					onOpenChange={setOpen}
				/>
			) : (
				<p className="m-0 text-sm font-semibold">
					No data for {chart} on {dayLabel}
				</p>
			)}
		</section>
	);
}
