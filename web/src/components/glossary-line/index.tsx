import { Fragment } from 'react';
import { DisplayPill } from '@/components/display-pill';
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

/** Tooltip + screen-reader text of an entry that a display rule added (no stored record carries it). */
export const ADDED_ENTRY_NOTE =
	'display rule D34: the RT Scan verdict of this pair is shown on the nP-0SP AQH row; this normal xPip row reads fail RT. No stored record carries this entry';

/** Tooltip + screen-reader text of an entry D37 copied onto an AQH row: the stored text and the row it is stored on. */
export function copiedEntryNote(entry: string, from: string | undefined): string {
	const source = from ? `the ${from} row of this minute` : 'the normal xPip row of this minute';
	return `display rule D37: copy of an entry stored on ${source}; this row does not store it. Stored text: ${entry}`;
}

/**
 * Tooltip + screen-reader text of the D38 marker: the entries stored on the normal xPip row that the page shows on the
 * nP-0SP AQH row, with their stored text verbatim (nothing is hidden from hover or assistive technology).
 */
export function movedEntriesNote(entries: readonly string[]): string {
	const count = entries.length === 1 ? '1 entry' : `${entries.length} entries`;
	const verb = entries.length === 1 ? 'is' : 'are';
	return `display rule D38: ${count} stored on this row ${verb} displayed on the nP-0SP AQH row of this minute. Stored text: ${entries.join('; ')}`;
}

/** The D38 `moved` marker: one list item, the pill carries the stored entries in its title and sr-only text. */
function MovedMarker({ moved }: { moved: { readonly entries: readonly string[] } }) {
	return (
		<li>
			<DisplayPill
				slot="glossary-moved"
				label="moved"
				note={movedEntriesNote(moved.entries)}
			/>
		</li>
	);
}

interface GlossaryLineProps {
	entries: readonly string[];
	/** Indexes of the entries a display rule added (`ShownRecord.displayAdded`); each gets the marker. */
	addedAt?: readonly number[];
	/** Indexes of the entries D37 copied from the pink row (`ShownRecord.displayCopied`); each gets its own marker. */
	copiedAt?: readonly number[];
	/** `story_action` of the pink row the copies come from (`ShownRecord.displayFrom`), named in the marker title. */
	copiedFrom?: string;
	/** D38 (`ShownRecord.displayMoved`): the stored entries shown on the AQH row; one `moved` marker stands at index `at`. */
	moved?: { readonly at: number; readonly entries: readonly string[] };
	className?: string;
}

export function GlossaryLine({
	entries,
	addedAt,
	copiedAt,
	copiedFrom,
	moved,
	className,
}: GlossaryLineProps) {
	if (entries.length === 0 && !moved) {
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
				<Fragment key={`${index}-${entry.raw}`}>
					{moved?.at === index ? <MovedMarker moved={moved} /> : null}
					<li>
						<Entry entry={entry} />
						{addedAt?.includes(index) ? (
							<DisplayPill slot="glossary-added" note={ADDED_ENTRY_NOTE} />
						) : null}
						{copiedAt?.includes(index) ? (
							<DisplayPill
								slot="glossary-copied"
								note={copiedEntryNote(entry.raw, copiedFrom)}
								srNote={`display copy of the ${copiedFrom ?? 'normal xPip'} row`}
							/>
						) : null}
					</li>
				</Fragment>
			))}
			{moved && moved.at >= parsed.length ? <MovedMarker moved={moved} /> : null}
		</ul>
	);
}
