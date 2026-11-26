'use client';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ZoneOption } from '@/services/sst/types';

/** Zone tabs with row counts from `/sst/zones` (the empty zone is not a tab, D10). */
interface ZoneTabsProps {
	zones: readonly ZoneOption[];
	value: string | undefined;
	onChange: (zone: string) => void;
}

export function ZoneTabs({ zones, value, onChange }: ZoneTabsProps) {
	if (zones.length === 0) return null;
	return (
		<Tabs value={value ?? null} onValueChange={(next) => onChange(String(next))}>
			<TabsList aria-label="Zone">
				{zones.map((zone) => (
					<TabsTrigger key={zone.zone} value={zone.zone} count={zone.count}>
						{zone.zone}
					</TabsTrigger>
				))}
			</TabsList>
		</Tabs>
	);
}
