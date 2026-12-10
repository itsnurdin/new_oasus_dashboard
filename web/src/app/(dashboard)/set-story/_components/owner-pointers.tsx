import Link from 'next/link';
import { ownerPointerParts, ownerPointerTitle } from '@/lib/owner-day-text';
import type { TradingDay } from '@/lib/trading-day';
import { routes } from '@/routes';
import type { OwnerPointer } from '@/types/sst';

/** Default target of a pointer line: the Set Story page of the owner day. */
export function setStoryDayHref(day: TradingDay): string {
	return `${routes.web.setStory.index}?start=${day}&end=${day}`;
}

/**
 * D44: one muted line per MC for the records of THIS clock window that an earlier owner day lists (same family as the D41
 * pointer line of the Single Story list). Nothing is hidden: the line names chart, both trading days, the MC start and
 * where to find the records. It is always shown, also above "No data" (which then does not appear) and on a collapsed card.
 */
export function OwnerPointerLines({
	pointers,
	href = setStoryDayHref,
	showChart = false,
}: {
	pointers: readonly OwnerPointer[];
	href?: (day: TradingDay) => string;
	/** Name the chart in the visible text (the merged view has no chart card header). */
	showChart?: boolean;
}) {
	if (pointers.length === 0) return null;
	return (
		<ul data-slot="owner-pointers" className="m-0 flex list-none flex-col gap-1 p-0">
			{pointers.map((pointer) => {
				const { lead, label, day, tail } = ownerPointerParts(pointer);
				return (
					<li
						key={`${pointer.ownerDay}|${pointer.mcId}`}
						data-slot="owner-pointer"
						data-mc={pointer.mcId}
						data-owner-day={pointer.ownerDay}
						title={ownerPointerTitle(pointer)}
						className="font-mono text-xs text-muted-foreground"
					>
						{showChart ? (
							<span className="text-foreground">{pointer.chartLabel} · </span>
						) : null}
						{lead}
						<Link
							href={href(day)}
							className="text-foreground underline underline-offset-2"
						>
							{label}
						</Link>
						{tail}
					</li>
				);
			})}
		</ul>
	);
}
