import { AqNum } from '@/components/aq-num';
import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { OwnerDayPill } from '@/components/display-pill/owner-day-pill';
import { GlossaryLine } from '@/components/glossary-line';
import { StoryAction } from '@/components/token-pill';
import { Badge } from '@/components/ui/badge';
import { TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { maxCapOf } from '@/lib/max-cap';
import type { SstRecord } from '@/schemas/sst';
import type { ShownRecord } from '../_lib/rt-scan';
import { ShownStatus } from './shown-status';

/**
 * Column order of the Set Story tables (by-chart, merged and the Single Story recap), left to right:
 * Detection zone, Time (ET), [Chart in the merged table], then these tail columns. `AQ #` = aq_num,
 * `Max CAP` = `max_cap` (V) and `max_cap_cum` (Σ toward 25p / 17.5p) of system C, see `maxCapOf` (D25, D26).
 */
export const SST_TAIL_COLUMNS = ['Story action', 'AQ #', 'Glossary', 'Status', 'Max CAP'] as const;

/** Columns of the by-chart table (zone, time, tail) and of the merged table (plus Chart). */
export const SST_COLUMN_COUNT = 2 + SST_TAIL_COLUMNS.length;

/** Header row shared by the by-chart and the merged table; `showChart` adds the Chart column after Time. */
export function SstHeadRow({
	showChart,
	tone = 'detail',
}: {
	showChart: boolean;
	/** `recap` = the darker Single Story summary table. */
	tone?: 'detail' | 'recap';
}) {
	return (
		<TableHeader className={tone === 'recap' ? 'bg-recap-head' : undefined}>
			<TableRow>
				<TableHead scope="col">Detection zone</TableHead>
				<TableHead scope="col">Time (ET)</TableHead>
				{showChart ? <TableHead scope="col">Chart</TableHead> : null}
				{SST_TAIL_COLUMNS.map((column) => (
					<TableHead
						key={column}
						scope="col"
						title={column === 'Max CAP' ? MAX_CAP_HINT : undefined}
					>
						{column}
					</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}

export const MAX_CAP_HINT =
	'Max CAP: V = the pips of this event, as printed in {MaxCap +V} / {InV MaxCap +Vp} (max_cap). Σ = the running sum of the trading day right after it toward the goal 25p, or 17.5p on an InV row (max_cap_cum). An event the CAP-01 gate does not accept prints V but adds 0, so Σ can be below V; Σ is rounded once and can differ by 0.1 from the sum of the shown V values. A dash = the row prints no Max CAP token.';

const DASH = <span className="text-muted-foreground">—</span>;

/** V (mono tabular, like AQ #) and `Σ x / 25p` (17.5p on an InV row); a dash when not stored, never 0. */
export function MaxCapValue({ record }: { record: SstRecord }) {
	const cap = maxCapOf(record);
	if (cap === null) return DASH;
	return (
		<span className="inline-flex flex-wrap items-baseline gap-x-1.5">
			{cap.value === null ? (
				DASH
			) : (
				<span data-slot="max-cap-value" className="font-mono tabular-nums">
					{cap.value}
				</span>
			)}
			{cap.cumulative === null ? null : (
				<span
					data-slot="max-cap-cum"
					className="font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums"
				>
					Σ {cap.cumulative} / {cap.goal}p
				</span>
			)}
		</span>
	);
}

/** D10: a record stored with zone '' is shown, never dropped; this marks it as legacy. */
function LegacyZoneMarker() {
	return (
		<Badge
			data-slot="legacy-zone"
			variant="outline"
			title="Legacy record: its stored zone is empty (v1 id 55), so it belongs to no zone tab. Shown, not dropped."
			className="ml-1 border-dashed font-mono"
		>
			zone —
		</Badge>
	);
}

/** First cell of a sub-row: the detection zone, with the legacy marker for a record stored with zone ''. */
export function ZoneCell({ record }: { record: SstRecord }) {
	return (
		<TableCell className="whitespace-nowrap">
			{record.detection_zone === null ? (
				<span className="text-muted-foreground">—</span>
			) : (
				record.detection_zone
			)}
			{record.zone === '' ? <LegacyZoneMarker /> : null}
		</TableCell>
	);
}

/** The five cells after Time (and Chart): Story action, AQ #, Glossary, Status, Max CAP. `context` = the row ref text (D42 pills). */
export function SstTailCells({ record, context }: { record: ShownRecord; context?: string }) {
	return (
		<>
			<TableCell className="whitespace-normal">
				<StoryAction value={record.story_action} />
				{record.displayGap ? <DataGapPill note={record.displayGap.note} /> : null}
				{record.displayOwner ? (
					<OwnerDayPill timestamp={record.timestamp} mark={record.displayOwner} />
				) : null}
			</TableCell>
			<TableCell className="text-right">
				<AqNum value={record.aq_num} />
			</TableCell>
			<TableCell className="min-w-64 whitespace-normal">
				<GlossaryLine
					entries={record.glossary}
					addedAt={record.displayAdded}
					copiedAt={record.displayCopied}
					copiedFrom={record.displayFrom}
					moved={record.displayMoved}
				/>
			</TableCell>
			<TableCell className="whitespace-normal">
				<ShownStatus record={record} context={context} />
			</TableCell>
			<TableCell className="text-right">
				<MaxCapValue record={record} />
			</TableCell>
		</>
	);
}
