'use client';

import { ZoneSelect } from '@/components/layout/zone-select';
import { useActiveZone } from '@/hooks/use-active-zone';
import { ZONE_RANGES } from '@/lib/trading-day';
import type { ZoneOption } from '@/types/sst';

/** The zones of the table in clock order, then every other zone of the data; a table zone without rows has no count. */
function zoneEntriesOf(options: readonly ZoneOption[]) {
	const counts = new Map<string, number | null>(Object.keys(ZONE_RANGES).map((z) => [z, null]));
	for (const option of options) counts.set(option.zone, option.count);
	return Array.from(counts, ([zone, count]) => ({ zone, count })).sort((a, b) =>
		a.zone.localeCompare(b.zone, 'en', { numeric: true }),
	);
}

/**
 * Top-bar mount of the global zone dropdown, wired to `useActiveZone`. Renders nothing on a page without a zone (Setting,
 * Crypto Test, Status). Until hydration the label comes from the URL (or the default) only, so the server HTML and the
 * first client render agree; the options and counts appear after hydration.
 */
export function ActiveZoneSelect() {
	const { scope, value, options, setZone, isHydrated, isPending, isError } = useActiveZone();
	if (scope === 'hidden') return null;
	return (
		<ZoneSelect
			value={value}
			options={zoneEntriesOf(options)}
			loaded={isHydrated && !isPending && !isError}
			onChange={setZone}
		/>
	);
}
