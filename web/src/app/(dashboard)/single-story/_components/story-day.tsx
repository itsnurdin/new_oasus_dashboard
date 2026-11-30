'use client';

import { useState } from 'react';
import { ProblemErrorState } from '@/components/error-state/problem-error-state';
import type { ChartId } from '@/config/charts';
import { labelOf, type TradingDay } from '@/lib/trading-day';
import { useSstGrouped } from '@/services/sst/get-sst-grouped';
import { useViewSettings } from '@/stores/view-settings';
import { SetStoryChartGroup } from '../../set-story/_components/chart-group';
import { ChartCardsSkeleton } from '../../set-story/_components/states';
import { buildDayView, type ViewLayout } from '../../set-story/_lib/view-model';

const NO_FILTERS = { q: '', statuses: [], chart: 'all', zone: null, withStatus: false } as const;

/** One trading day of the chart's Set Story recap: the same chart group (table or cards) as /set-story, on the darker recap surface. */
export function StoryDay({
	chart,
	day,
	zone,
	layout,
	compact,
	showHeading,
}: {
	chart: ChartId;
	day: TradingDay;
	zone: string;
	layout: ViewLayout;
	compact: boolean;
	showHeading: boolean;
}) {
	const grouped = useSstGrouped({ day, zone });
	const autoExpand = useViewSettings((state) => state.autoExpand);
	const [open, setOpen] = useState<boolean | null>(null);
	const dayLabel = labelOf(day);
	if (grouped.isError) {
		return <ProblemErrorState error={grouped.error} onRetry={() => void grouped.refetch()} />;
	}
	if (!grouped.isSuccess) return <ChartCardsSkeleton />;
	const mine = grouped.data.filter((entry) => entry.chart?.id === chart);
	const section = buildDayView({
		charts: mine,
		day,
		filters: NO_FILTERS,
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
