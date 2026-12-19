import { zoneRangesText, zoneSpecOf, zoneWindowText } from '@/lib/trading-day';

/** Text of the visible notice of an unconfigured zone: the page shows the data as served and nothing derived from a window. */
export const ZONE_NOT_CONFIGURED_NOTE =
	'window for this zone is not configured: its records are shown as served, with no owner-day join, no live strip and no orders.';

/** The line of a zone page's context note: the zone, its window and its Prezone / Postzone ranges (ET, as stored). */
export function zoneContextText(zone: string | null | undefined): string {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) return `${spec.name} · ${ZONE_NOT_CONFIGURED_NOTE}`;
	return `${spec.name} · ${zoneWindowText(zone)} · ${zoneRangesText(zone)}`;
}

/**
 * Visible note of a zone page (Set Story, Single Story, TSP Log, Chart): the zone, its window text and ranges. For a zone
 * whose clock is not in the registry it is the visible "window for this zone is not configured" notice instead. Times are
 * ET as stored, never UTC.
 */
export function ZoneContextNote({ zone }: { zone: string | null | undefined }) {
	const configured = zoneSpecOf(zone).configured;
	return (
		<p
			role="note"
			data-slot="zone-context-note"
			data-zone-configured={configured}
			className="m-0 text-xs text-muted-foreground"
		>
			{zoneContextText(zone)}
		</p>
	);
}
