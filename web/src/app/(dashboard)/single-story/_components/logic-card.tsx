import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { ZONE_NOT_CONFIGURED_TEXT, zoneRangesText, zoneSpecOf } from '@/lib/trading-day';
import { cn } from '@/lib/utils';
import {
	type McGroup,
	mcGroupTitle,
	mcSpanText,
	mcSpanTitle,
	mcStartNote,
	type TradingDayVerdict,
} from '../_lib/pipeline-view';

/**
 * The 17:00 ET rule of the range, a closed `<details>` at the foot of the status header (D57: the former "Trading day
 * result" title and its always-visible verdict gave way to the status header). Inside: the one-line verdict, the rule
 * text and the list of the MCs that cross 17:00 ET (D40, D41, D45 read it there).
 */
export const LOGIC_SUMMARY = '17:00 ET rule and the MCs that cross it';

/** The rule from the MC start on: the same for every zone except the Postzone hour of the tail label. */
const ruleRestOf = (postStart: string | null): string =>
	`A Magnetic Cycle (MC) starts at its TpPdL (TpPdLtime; its first row when it has none) and keeps every row that carries its MC_id in the day it started, also the rows that follow its first MCEND row; the next MC of that chart starts its own day. Rows of such an MC at or after the 17:00 that ends the day of its TpPdL are tagged tail (tail · noPZ in the Prezone clock, tail · Postzone${postStart === null ? '' : ` from ${postStart}`}). A row is listed only in the day it belongs to, so the next day does not list the rows of the MC from the day before again: a row moves to its own day, it is never dropped; a day whose clock window holds rows of the MC from the day before says so in one line above the list. Each row appears once per range. A view of several days lists a row of an MC that started before its first day on its own clock day (tail) when that view cannot see the MC start; the same row can then appear in two different views, never twice in one. A row whose MC_id is empty in the data is listed with the MC of the row right after it when that row shares its minute and is a close row (marked ~); otherwise it stays in the No MC id card.`;

/**
 * The trading-day rule text of a zone (default Zone 1). The day end (17:00) and the MC rules are shared; the start, the
 * Prezone / Postzone clock and a dead window (Zone 2: 17:00-22:59) come from the zone registry. A zone the registry does
 * not know says its window is not configured and assumes no hours.
 */
export function tradingDayRuleOf(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	if (!spec.configured) {
		return `${spec.name}: ${ZONE_NOT_CONFIGURED_TEXT}, so no start hour and no Prezone / Postzone clock are assumed and the rows are shown as served. ${ruleRestOf(null)}`;
	}
	const hh = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
	const dead =
		spec.dayStartHour === spec.dayEndHour
			? ''
			: ` No row lies in ${hh(spec.dayEndHour)}-${String(spec.dayStartHour - 1).padStart(2, '0')}:59.`;
	const head = `A trading day starts at ${hh(spec.dayStartHour)} ET (${zoneRangesText(zone)}).${dead} `;
	return head + ruleRestOf(hh(spec.postStartHour));
}

/** The Zone 1 rule (the default). */
export const TRADING_DAY_RULE = tradingDayRuleOf();

export function LogicCard({
	chart,
	verdict,
	crossing,
	zone,
}: {
	/** The zone of the page (default Zone 1): the rule text names its clock. */
	zone?: string | null;
	/** Chart label of the page (`peth`..`abtc`): the title of a list item names it. */
	chart: string;
	verdict: TradingDayVerdict;
	crossing: readonly McGroup<unknown>[];
}) {
	return (
		<details data-slot="trading-day-logic" className="group border-t border-border/60 pt-2">
			<summary
				className={cn(
					'cursor-pointer rounded-md text-xs text-muted-foreground outline-none',
					'focus-visible:ring-2 focus-visible:ring-ring',
				)}
			>
				{LOGIC_SUMMARY}
			</summary>
			<div className="mt-2 flex flex-col gap-3">
				<p data-slot="logic-verdict" className="m-0 font-mono text-xs text-foreground">
					{verdict.text}
				</p>
				<p className="m-0 text-xs text-muted-foreground">{tradingDayRuleOf(zone)}</p>
				{crossing.length > 0 ? (
					<ul className="m-0 flex list-none flex-col gap-1 p-0">
						{crossing.map((group) => {
							const startNote = group.mcId === '' ? null : mcStartNote(chart, group);
							return (
								<li
									key={group.key}
									title={mcSpanTitle(chart, group)}
									className="font-mono text-xs text-foreground"
								>
									{mcGroupTitle(group)} · {group.mcId} · {mcSpanText(group)} ·
									tail {group.tail}
									{group.carry > 0 ? ` · carry ${group.carry}` : ''}
									{startNote ? (
										<span data-slot="mc-start-note" className="sr-only">
											{startNote}
										</span>
									) : null}
									{group.gapNote ? <DataGapPill note={group.gapNote} /> : null}
								</li>
							);
						})}
					</ul>
				) : null}
			</div>
		</details>
	);
}
