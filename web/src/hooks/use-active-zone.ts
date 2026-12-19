'use client';

import { usePathname } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';
import { type ZoneScope, zoneScopeOf } from '@/components/layout/nav-config';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { zoneSearchParams, zoneUrlOptions } from '@/lib/nuqs/zone-params';
import { DEFAULT_ZONE_NAME, isDefaultZone, type ZoneSpec, zoneSpecOf } from '@/lib/trading-day';
import { useSstZones } from '@/services/sst/get-sst-zones';
import type { ZoneOption } from '@/types/sst';

const NO_OPTIONS: readonly ZoneOption[] = [];

export interface ActiveZone {
	/** `select` on the zone pages (the dropdown is shown), `hidden` elsewhere (the zone is then the default). */
	readonly scope: ZoneScope;
	/**
	 * The zone shown by the control: the URL value verbatim, else the default. Known on the very first render (URL only), so
	 * server and client agree; never waits for the zone list.
	 */
	readonly value: string;
	/**
	 * The zone pages read data for. Undefined until the page is hydrated and, on a `select` page, until the zone list has
	 * answered (or failed), so no request starts for a zone that has not settled. A hidden page gets the default at once.
	 */
	readonly zone: string | undefined;
	/** `zoneSpecOf(zone)`; undefined while `zone` is. An unconfigured zone has `configured: false`. */
	readonly spec: ZoneSpec | undefined;
	/** The zones of the data (`GET /sst/zones`, numeric order) with their row counts; empty until hydrated and loaded. */
	readonly options: readonly ZoneOption[];
	/** Choose a zone. The default zone REMOVES the URL param. */
	readonly setZone: (zone: string) => void;
	/** True when the zone is the default Zone 1 (the URL then carries no `zone`). */
	readonly isDefault: boolean;
	/** True when the zone list is loaded and does not hold the URL zone (a hand-typed name): the pages show "no data". */
	readonly isUnknown: boolean;
	readonly isHydrated: boolean;
	/** The zone list is loading (select pages only). */
	readonly isPending: boolean;
	/** The zone list failed. The URL zone still resolves, so the data pages work; the dropdown lists no options. */
	readonly isError: boolean;
}

/**
 * The ONE global zone of the dashboard (`?zone=`, verbatim; absent = Zone 1). Shared by Set Story (+ Winners), Single Story,
 * TSP Log and Chart and by the TelemetryDesk; the top-bar dropdown writes it. The URL value is used as typed, also a zone
 * the data does not hold. Zone 1 is the default (never the first listed zone) and choosing it removes the param.
 */
export function useActiveZone(): ActiveZone {
	const pathname = usePathname();
	const scope = zoneScopeOf(pathname);
	const [url, setUrl] = useQueryStates(zoneSearchParams, zoneUrlOptions);
	const hydrated = useIsHydrated();
	const zones = useSstZones({ enabled: scope === 'select' });

	const value =
		scope === 'select' && !isDefaultZone(url.zone) ? (url.zone as string) : DEFAULT_ZONE_NAME;
	// The list can already sit in the client cache while the server HTML was built without it: ignore it until hydrated.
	const options = hydrated && scope === 'select' && zones.data ? zones.data : NO_OPTIONS;
	const settled = scope === 'hidden' || (hydrated && (zones.isSuccess || zones.isError));
	const zone = settled ? value : undefined;
	const spec = useMemo(() => (zone === undefined ? undefined : zoneSpecOf(zone)), [zone]);
	const isUnknown =
		scope === 'select' &&
		!isDefaultZone(value) &&
		hydrated &&
		zones.isSuccess &&
		!options.some((entry) => entry.zone === value);
	const setZone = useCallback(
		(next: string) => void setUrl({ zone: isDefaultZone(next) ? null : next }),
		[setUrl],
	);
	return {
		scope,
		value,
		zone,
		spec,
		options,
		setZone,
		isDefault: isDefaultZone(value),
		isUnknown,
		isHydrated: hydrated,
		isPending: scope === 'select' && (!hydrated || zones.isPending),
		isError: scope === 'select' && hydrated && zones.isError,
	};
}
