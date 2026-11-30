import { AqNum } from '@/components/aq-num';
import { GlossaryLine } from '@/components/glossary-line';
import { PAIR_HEAD_CLASS, PAIR_RECAP_HEAD_CLASS } from '@/components/pair-filter/pair-style';
import { StatusBadge } from '@/components/status-badge';
import { StoryAction } from '@/components/token-pill';
import { Badge } from '@/components/ui/badge';
import { TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ChartId } from '@/config/charts';
import type { SstRecord } from '@/schemas/sst';

/**
 * Column order of the Set Story tables (by-chart, merged and the Single Story recap), left to right:
 * Detection zone, Time (ET), [Chart in the merged table], then these tail columns. `AQ #` = aq_num,
 * `Max CAP` = the max capacity of the story (awaiting the `max_cap` field of system C, see `maxCapOf`).
 */
export const SST_TAIL_COLUMNS = ['Story action', 'AQ #', 'Glossary', 'Status', 'Max CAP'] as const;

/** Columns of the by-chart table (zone, time, tail) and of the merged table (plus Chart). */
export const SST_COLUMN_COUNT = 2 + SST_TAIL_COLUMNS.length;

/** Header row shared by the by-chart and the merged table; `showChart` adds the Chart column after Time. */
export function SstHeadRow({
	showChart,
	chart,
	tone = 'detail',
}: {
	showChart: boolean;
	/** By-chart table: the chart whose colour code tints the header. */
	chart?: ChartId | null;
	/** `recap` = the darker Single Story summary table. */
	tone?: 'detail' | 'recap';
}) {
	const head = chart
		? (tone === 'recap' ? PAIR_RECAP_HEAD_CLASS : PAIR_HEAD_CLASS)[chart]
		: tone === 'recap'
			? 'bg-recap-head'
			: undefined;
	return (
		<TableHeader data-chart={chart ?? undefined} className={head}>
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
	'Max capacity of the story. Not served yet: it arrives with the max_cap field of system C.';

/**
 * Max CAP of a record. The sst record carries no such field yet (contract v1 is unchanged), so this
 * is the one place to read it once system C stores `max_cap`; until then the cell shows a dash.
 */
export function maxCapOf(_record: SstRecord): string | null {
	return null;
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

/** The five cells after Time (and Chart): Story action, AQ #, Glossary, Status, Max CAP. */
export function SstTailCells({ record }: { record: SstRecord }) {
	return (
		<>
			<TableCell className="whitespace-normal">
				<StoryAction value={record.story_action} />
			</TableCell>
			<TableCell className="text-right">
				<AqNum value={record.aq_num} />
			</TableCell>
			<TableCell className="min-w-64 whitespace-normal">
				<GlossaryLine entries={record.glossary} />
			</TableCell>
			<TableCell className="whitespace-normal">
				<StatusBadge status={record.status} />
			</TableCell>
			<TextCell value={maxCapOf(record)} mono />
		</>
	);
}
