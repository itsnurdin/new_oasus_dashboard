import { DisplayPill } from '@/components/display-pill';
import { StatusBadge } from '@/components/status-badge';
import { hasStatus } from '../_lib/filters';
import type { ShownRecord } from '../_lib/rt-scan';

/**
 * Tooltip + screen-reader text of the status badge an AQH row shows for its pair (D37, amended by D42): the stored
 * status of this record stays readable here even when the badge stands in place of it.
 */
export function displayStatusNote(
	status: string,
	from: string | undefined,
	stored: string | null,
): string {
	const source = from ? `the ${from} row of this minute` : 'the normal xPip row of this minute';
	return `display rule D37 (amended by D42): the status of this pair is stored on ${source}; this row does not store it. Stored text of this record: ${stored ?? 'None'}. Status shown: ${status}`;
}

/** Tooltip + screen-reader text of the `moved` pill of a normal xPip row (D42): the stored text and the row context. */
export function movedStatusNote(stored: string | null, context: string | undefined): string {
	const where = context ? ` ${context}` : '';
	return `display rule D42: the status of this pair is displayed on the nP-0SP AQH row of this minute. Stored text: ${stored ?? 'None'}.${where}`;
}

/**
 * The status of a Set Story row. Stored values are never replaced in the record; only the display moves (D42):
 * - a normal xPip row whose status is shown on its AQH row: one `moved` pill, no badge;
 * - the AQH row: the status badge(s) of the pair as a marked display badge, in place of its stored `None` (a stored
 *   status of its own stays next to it);
 * - every other row: its stored badge(s).
 * `context` = `chart · trading day · date time ET` of the row (title and screen-reader text of the pills).
 */
export function ShownStatus({ record, context }: { record: ShownRecord; context?: string }) {
	if (record.displayStatusMoved)
		return (
			<DisplayPill
				slot="status-moved-pill"
				label="moved"
				note={movedStatusNote(record.status, context)}
			/>
		);
	if (!record.displayStatus) return <StatusBadge status={record.status} />;
	const shown = (
		<span data-slot="status-display" className="inline-flex flex-wrap items-center">
			<StatusBadge status={record.displayStatus} />
			<DisplayPill
				slot="status-display-pill"
				note={displayStatusNote(record.displayStatus, record.displayFrom, record.status)}
			/>
		</span>
	);
	if (!hasStatus(record.status)) return shown;
	return (
		<span data-slot="status-group" className="inline-flex flex-col items-start gap-1">
			<StatusBadge status={record.status} />
			{shown}
		</span>
	);
}
