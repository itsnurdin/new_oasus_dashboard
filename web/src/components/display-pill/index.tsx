/**
 * The small `display` pill after a value that a display rule shows but the stored record does not hold (D34, D37, D38).
 * The shown text itself stays verbatim; the pill carries the rule in its `title` and a short screen-reader text.
 */
export function DisplayPill({
	note,
	slot,
	srNote = note,
	label = 'display',
}: {
	note: string;
	slot: string;
	/** Shorter screen-reader text; the full `note` stays in the `title`. */
	srNote?: string;
	/** Visible word of the pill (default `display`; D38 uses `moved`). */
	label?: string;
}) {
	return (
		<span
			data-slot={slot}
			title={note}
			className="ml-1.5 rounded-full border border-border px-1.5 text-[10px] leading-4 text-muted-foreground"
		>
			{label}
			<span className="sr-only"> ({srNote})</span>
		</span>
	);
}
