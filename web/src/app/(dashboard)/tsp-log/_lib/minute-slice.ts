/**
 * Binary-search slice of a list that is sorted ascending by a minute key (`YYYY-MM-DD HH:MM`): the members whose
 * minute lies in [open, close], both ends inclusive, in list order. O(log n + k) per window instead of a scan of
 * the whole chart (D58). The list must be sorted by `minuteOf`; ties keep their order.
 */
export function sliceByMinute<T>(
	sorted: readonly T[],
	minuteOf: (item: T) => string,
	open: string,
	close: string,
): T[] {
	const first = firstIndexWhere(sorted, (item) => minuteOf(item) >= open);
	const end = firstIndexWhere(sorted, (item) => minuteOf(item) > close);
	return first < end ? sorted.slice(first, end) : [];
}

/** Index of the first member for which `test` holds (`test` must be false then true along the list), or the length. */
function firstIndexWhere<T>(sorted: readonly T[], test: (item: T) => boolean): number {
	let low = 0;
	let high = sorted.length;
	while (low < high) {
		const mid = (low + high) >>> 1;
		if (test(sorted[mid] as T)) high = mid;
		else low = mid + 1;
	}
	return low;
}
