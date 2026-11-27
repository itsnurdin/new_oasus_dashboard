import { type GlossaryEntry, parseGlossaryList } from '@/lib/glossary-tokens';
import { cn } from '@/lib/utils';

/**
 * The glossary array of one sst record, one line per entry. Parsing styles the parts of
 * `<pass|fail|valid|invalid> <ACTION> - {tag}` only: the concatenated visible text equals the stored
 * string. An entry outside the grammar is shown raw with a "raw" marker (nothing hidden).
 */
const VERDICT_CLASS = {
	success: 'text-success',
	destructive: 'text-destructive',
	neutral: 'text-foreground',
} as const;

function Entry({ entry }: { entry: GlossaryEntry }) {
	if (entry.kind === 'raw') {
		return (
			<span data-kind="raw" className="inline-flex items-center gap-1.5">
				<span className="font-mono text-foreground">{entry.raw}</span>
				<span className="rounded-full border border-border px-1.5 text-[10px] leading-4 text-muted-foreground">
					raw
				</span>
			</span>
		);
	}
	if (entry.kind === 'plain') {
		return (
			<span data-kind="plain" className="font-mono whitespace-pre-wrap">
				<span className="rounded-control border border-border px-1 text-muted-foreground">
					{entry.raw}
				</span>
			</span>
		);
	}
	const { raw, verdictText, action, tag, tone } = entry;
	const verdictAt = raw.indexOf(verdictText);
	const lead = verdictAt > 0 ? raw.slice(0, verdictAt) : '';
	const tagText = `{${tag}}`;
	const tagAt = raw.lastIndexOf(tagText);
	const middle = raw.slice(lead.length + verdictText.length, tagAt);
	const actionAt = middle.indexOf(action);
	const tail = raw.slice(tagAt + tagText.length);
	return (
		<span
			data-kind="parsed"
			data-verdict={entry.verdict}
			className="font-mono whitespace-pre-wrap"
		>
			{lead}
			<span className={cn('font-semibold', VERDICT_CLASS[tone])}>{verdictText}</span>
			{middle.slice(0, actionAt)}
			<span className="text-foreground">{action}</span>
			<span className="text-muted-foreground">{middle.slice(actionAt + action.length)}</span>
			<span className="rounded-control border border-border px-1 text-muted-foreground">
				{tagText}
			</span>
			{tail}
		</span>
	);
}

interface GlossaryLineProps {
	entries: readonly string[];
	className?: string;
}

export function GlossaryLine({ entries, className }: GlossaryLineProps) {
	if (entries.length === 0) {
		return <span className="text-muted-foreground">—</span>;
	}
	const parsed = parseGlossaryList(entries);
	return (
		<ul
			data-slot="glossary-line"
			className={cn('flex flex-col gap-0.5 text-[11px]', className)}
		>
			{parsed.map((entry, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: entries can repeat; order is the identity
				<li key={`${index}-${entry.raw}`}>
					<Entry entry={entry} />
				</li>
			))}
		</ul>
	);
}
