import { DisplayPill } from '@/components/display-pill';
import { StatusBadge } from '@/components/status-badge';
import type { ShownRecord } from '../_lib/rt-scan';

/** Tooltip + screen-reader text of the status badge D37 shows on an AQH row. */
export function displayStatusNote(status: string, from: string | undefined): string {
	const source = from ? `the ${from} row of this minute` : 'the normal xPip row of this minute';
	return `display rule D37: the status of this pair is stored on ${source}; this row does not store it. Stored text: ${status}`;
}

/**
 * The status of a Set Story row: the stored badge(s), plus (D37) the status of the pink row of a split pair as a marked
 * display badge on its AQH row. The stored `status` is never replaced (a stored `None` stays visible).
 */
export function ShownStatus({ record }: { record: ShownRecord }) {
	if (!record.displayStatus) return <StatusBadge status={record.status} />;
	return (
		<span data-slot="status-group" className="inline-flex flex-col items-start gap-1">
			<StatusBadge status={record.status} />
			<span data-slot="status-display" className="inline-flex flex-wrap items-center">
				<StatusBadge status={record.displayStatus} />
				<DisplayPill
					slot="status-display-pill"
					note={displayStatusNote(record.displayStatus, record.displayFrom)}
				/>
			</span>
		</span>
	);
}
