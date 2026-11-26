'use client';

import { StatStrip, type StatStripItem } from '@/components/card/stat-strip';
import { useNow } from '@/hooks/use-now';
import { STATUS_CLASS_LABEL, type StatusClass } from '@/lib/status-class';
import { formatUtcTime, labelOf, tradingDayOf, zoneOf } from '@/lib/trading-day';
import type { SetStoryStats as Stats } from '../_lib/stats';

/** Rows, charts with data (x/6), records per status class and the UTC clock for the selected day. */
const SHOWN_CLASSES: readonly StatusClass[] = ['tsp', 'egva', 'isp', 'deprio', 'isoegva', 'none'];
const CLOCK_INTERVAL_MS = 1000;

const TONE: Partial<Record<StatusClass, StatStripItem['tone']>> = {
	tsp: 'success',
	isp: 'info',
	deprio: 'warning',
};

function UtcClock() {
	const now = useNow(CLOCK_INTERVAL_MS);
	if (now === null) return <span>--:--</span>;
	return (
		<span title={`Now in trading day ${labelOf(tradingDayOf(now))}, ${zoneOf(now)}`}>
			{formatUtcTime(now)}
		</span>
	);
}

export function SetStoryStats({ stats }: { stats: Stats }) {
	const items: StatStripItem[] = [
		{ label: 'Records', value: stats.rows },
		{ label: 'Charts with data', value: `${stats.chartsWithData}/${stats.chartsTotal}` },
		...SHOWN_CLASSES.map((statusClass) => ({
			label: STATUS_CLASS_LABEL[statusClass],
			value: stats.byClass[statusClass],
			tone: TONE[statusClass],
		})),
		...(stats.byClass.legacy > 0
			? [{ label: STATUS_CLASS_LABEL.legacy, value: stats.byClass.legacy }]
			: []),
		...(stats.unknownPairRows > 0
			? [{ label: 'Unknown pairs', value: stats.unknownPairRows, tone: 'warning' as const }]
			: []),
		{ label: 'UTC now', value: <UtcClock /> },
	];
	return <StatStrip items={items} />;
}
