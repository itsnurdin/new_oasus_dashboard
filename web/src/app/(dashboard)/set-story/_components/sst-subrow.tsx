import { AqNum } from '@/components/aq-num';
import { GlossaryLine } from '@/components/glossary-line';
import { StatusBadge } from '@/components/status-badge';
import { StoryAction } from '@/components/token-pill';
import { Badge } from '@/components/ui/badge';
import { TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { SstRecord } from '@/schemas/sst';

/** Column headers after the leading time (and chart) columns. `AQ #` = aq_num, `Detection zone` = detection_zone. */
export const SST_COLUMNS = [
	'Story action',
	'Type',
	'Detection zone',
	'Status',
	'Pips',
	'AQ #',
	'AQ type',
	'Action',
	'Glossary',
] as const;

/** Header row shared by the by-chart and the merged table; `showChart` adds the Chart column. */
export function SstHeadRow({ showChart }: { showChart: boolean }) {
	return (
		<TableHeader>
			<TableRow>
				<TableHead scope="col">Time (ET)</TableHead>
				{showChart ? <TableHead scope="col">Chart</TableHead> : null}
				{SST_COLUMNS.map((column) => (
					<TableHead key={column} scope="col">
						{column}
					</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}

/** Text cell: the stored value verbatim, an em dash for null (never an invented value). */
function TextCell({ value, mono = false }: { value: string | null; mono?: boolean }) {
	return (
		<TableCell className={mono ? 'font-mono' : undefined}>
			{value === null ? <span className="text-muted-foreground">—</span> : value}
		</TableCell>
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

/** The nine data cells of ONE sst record (one sub-row; the minute header cell is rendered by SstRow). */
export function SstSubRowCells({ record }: { record: SstRecord }) {
	return (
		<>
			<TableCell className="whitespace-normal">
				<StoryAction value={record.story_action} />
			</TableCell>
			<TextCell value={record.type} mono />
			<TableCell>
				{record.detection_zone === null ? (
					<span className="text-muted-foreground">—</span>
				) : (
					record.detection_zone
				)}
				{record.zone === '' ? <LegacyZoneMarker /> : null}
			</TableCell>
			<TableCell className="whitespace-normal">
				<StatusBadge status={record.status} />
			</TableCell>
			<TableCell className="text-right">
				<AqNum value={record.pips} signed={false} />
			</TableCell>
			<TableCell className="text-right">
				<AqNum value={record.aq_num} />
			</TableCell>
			<TextCell value={record.aq_type} mono />
			<TextCell value={record.action} />
			<TableCell className="min-w-64 whitespace-normal">
				<GlossaryLine entries={record.glossary} />
			</TableCell>
		</>
	);
}
