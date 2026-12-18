/** Text of the note that every Zone 1 page shows (no data of Zone 2 is read there). */
export const ZONE_ONE_NOTE =
	'Zone 1 only: this page does not show Zone 2 records. Set Story shows both zones.';

/**
 * Visible note of a page that stays on Zone 1 (Single Story, TSP Log, Chart): the zone of Set Story is not global, and a
 * Zone 2 record is never shown or joined here (the armed trade connector only ever sees Zone 1).
 */
export function ZoneOneNote() {
	return (
		<p role="note" data-slot="zone-one-note" className="m-0 text-xs text-muted-foreground">
			{ZONE_ONE_NOTE}
		</p>
	);
}
