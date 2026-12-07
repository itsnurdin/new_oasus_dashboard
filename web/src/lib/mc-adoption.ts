/**
 * Same-minute adoption of a pipeline row without an MC_id (D35). Clock values are ET, as-is (D19).
 *
 * The engine writes a bare same-minute duplicate of the cross snapshot just before the MCEND close
 * row of an MC and leaves its MC_id empty. Rule R1: an id-less row takes the MC id of the NEXT row
 * when that row has the same ET minute, a non-empty MC_id and a non-empty ExitType. The adoption is
 * skipped when the minute holds two distinct MC ids (a close and a start in one minute): the owner
 * would be a guess. The result is a display input only (ownership and grouping); no cell is copied.
 */
export interface AdoptionInput {
	/** Clock minute "YYYY-MM-DD HH:MM", null when the time does not parse. */
	readonly minute: string | null;
	readonly mcId: string;
	readonly exitType: string;
}

/** Distinct non-empty MC ids per clock minute. */
function idsByMinute(rows: readonly AdoptionInput[]): ReadonlyMap<string, ReadonlySet<string>> {
	const byMinute = new Map<string, Set<string>>();
	for (const { minute, mcId } of rows) {
		if (minute === null || mcId === '') continue;
		const ids = byMinute.get(minute) ?? new Set<string>();
		byMinute.set(minute, ids.add(mcId));
	}
	return byMinute;
}

/**
 * Effective MC id of every input, one per input and in the same order. `rows` must be in display
 * order (time order, stable): "next row" is the next element. '' means no MC id and no owner.
 */
export function adoptSameMinuteIds(rows: readonly AdoptionInput[]): string[] {
	const byMinute = idsByMinute(rows);
	return rows.map((row, index) => {
		if (row.mcId !== '' || row.minute === null) return row.mcId;
		const next = rows[index + 1];
		if (!next || next.minute !== row.minute || next.mcId === '' || next.exitType === '')
			return '';
		return byMinute.get(row.minute)?.size === 1 ? next.mcId : '';
	});
}
