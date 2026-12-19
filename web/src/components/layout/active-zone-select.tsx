'use client';

import { ZoneSelect } from '@/components/layout/zone-select';
import { useActiveZone } from '@/hooks/use-active-zone';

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
			options={options}
			loaded={isHydrated && !isPending && !isError}
			onChange={setZone}
		/>
	);
}
