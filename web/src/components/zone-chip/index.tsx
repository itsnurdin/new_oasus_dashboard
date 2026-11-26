import type { DayZone } from '@/lib/trading-day';
import { cn } from '@/lib/utils';

/** PreZone (17:00-00:59 UTC) / PostZone (01:00-16:59 UTC) chip; the zone comes from lib/trading-day. */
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
