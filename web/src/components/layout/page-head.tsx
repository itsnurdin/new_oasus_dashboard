'use client';

import type { ReactNode } from 'react';
import { TradingRangeFilter } from '@/components/layout/range-filter';
import { useActiveRange } from '@/hooks/use-active-range';
import { useActiveZone } from '@/hooks/use-active-zone';

/**
 * Page head: h1, info text and (top right) the shared trading-day range filter. Pages without a
 * day scope pass `range={false}`.
 */
export function PageHead({
	title,
	info,
	range = true,
	actions,
}: {
	title: string;
	info?: ReactNode;
	range?: boolean;
	actions?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-end justify-between gap-3">
			<div className="flex min-w-0 flex-col gap-1">
				<h1 className="text-title text-foreground">{title}</h1>
				{info ? <p className="text-xs text-muted-foreground">{info}</p> : null}
			</div>
			<div className="flex flex-wrap items-center justify-end gap-2">
				{actions}
				{range ? <ActiveRangeFilter /> : null}
			</div>
		</div>
	);
}

function ActiveRangeFilter() {
	const { range, bounds, setRange } = useActiveRange();
	const { value: zone } = useActiveZone();
	if (!range) return <p className="text-xs text-muted-foreground">No trading days loaded.</p>;
	return <TradingRangeFilter range={range} bounds={bounds} onChange={setRange} zone={zone} />;
}
