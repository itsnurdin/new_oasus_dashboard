import { DisplayPill } from '@/components/display-pill';
import { ownerPillLabel, ownerPillNote, ownerPillSrNote } from '@/lib/owner-day-text';
import type { OwnerMark } from '@/types/sst';

/**
 * D44: the pill on a record that the page lists on its OWNER day (the trading day its MC started) although System C
 * stored it on the clock day after 17:00. `title` and the screen-reader text carry chart, both days, the ET minute and
 * the note that the counters stay as stored.
 */
export function OwnerDayPill({ timestamp, mark }: { timestamp: string; mark: OwnerMark }) {
	return (
		<DisplayPill
			slot="owner-day-pill"
			note={ownerPillNote(timestamp, mark)}
			srNote={ownerPillSrNote(mark)}
			label={ownerPillLabel(mark)}
		/>
	);
}
