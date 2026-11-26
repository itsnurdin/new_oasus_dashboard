import { AqNum } from '@/components/aq-num';
import { GlossaryLine } from '@/components/glossary-line';
import { StatusBadge } from '@/components/status-badge';
import { StoryAction } from '@/components/token-pill';
import { TableCell } from '@/components/ui/table';
import type { SstRecord } from '@/schemas/sst';

/** Text cell: the stored value verbatim, an em dash for null (never an invented value). */
function TextCell({ value, mono = false }: { value: string | null; mono?: boolean }) {
	return (
		<TableCell className={mono ? 'font-mono' : undefined}>
			{value === null ? <span className="text-muted-foreground">—</span> : value}
		</TableCell>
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
			<TextCell value={record.detection_zone} />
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
