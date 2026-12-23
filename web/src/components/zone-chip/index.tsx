import type { DayZone } from '@/lib/trading-day';
import { cn } from '@/lib/utils';

/** PreZone / PostZone chip (Zone 1: 17:00-00:59 / 01:00-16:59 ET; Zone 2: 23:00-06:59 / 07:00-22:59 ET; Zone 3: 05:00-12:59 / 13:00-04:59 ET); the zone comes from `zoneOf` in lib/trading-day. */
const ZONE_CLASS: Record<DayZone, string> = {
	PreZone: 'bg-violet/15 text-violet',
	PostZone: 'bg-info/15 text-info',
};

export function ZoneChip({ zone, className }: { zone: DayZone; className?: string }) {
	return (
		<span
			data-slot="zone-chip"
			className={cn(
				'inline-flex h-5 w-fit items-center rounded-full px-2 text-[10px] font-semibold',
				ZONE_CLASS[zone],
				className,
			)}
		>
			{zone}
		</span>
	);
}
