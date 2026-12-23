import { DataGapPill } from '@/components/display-pill/data-gap-pill';
import { dayCutText, ZONE_NOT_CONFIGURED_TEXT, zonePhasesOf, zoneSpecOf } from '@/lib/trading-day';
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
 * The day-cut rule of the range (17:00 ET in Zone 1), a closed `<details>` at the foot of the status header (D57: the former "Trading day
 * result" title and its always-visible verdict gave way to the status header). Inside: the one-line verdict, the rule
 * text and the list of the MCs that cross it (D40, D41, D45 read it there).
 */
export const logicSummaryOf = (zone?: string | null): string =>
	`${dayCutText(zone)} rule and the MCs that cross it`;

/** The rule from the MC start on: the same for every zone except the hour that ends the day and the Postzone hour. */
const ruleRestOf = (cut: string, postStart: string | null): string =>
	`A Magnetic Cycle (MC) starts at its TpPdL (TpPdLtime; its first row when it has none) and keeps every row that carries its MC_id in the day it started, also the rows that follow its first MCEND row; the next MC of that chart starts its own day. Rows of such an MC at or after the ${cut} that ends the day of its TpPdL are tagged tail (tail · noPZ in the Prezone clock, tail · Postzone${postStart === null ? '' : ` from ${postStart}`}). A row is listed only in the day it belongs to, so the next day does not list the rows of the MC from the day before again: a row moves to its own day, it is never dropped; a day whose clock window holds rows of the MC from the day before says so in one line above the list. Each row appears once per range. A view of several days lists a row of an MC that started before its first day on its own clock day (tail) when that view cannot see the MC start; the same row can then appear in two different views, never twice in one. A row whose MC_id is empty in the data is listed with the MC of the row right after it when that row shares its minute and is a close row (marked ~); otherwise it stays in the No MC id card.`;

/**
 * The trading-day rule text of a zone (default Zone 1). The MC rules are shared; the hours and the three phases come from the
 * zone table. A zone it does not hold says its window is not configured and assumes no hours.
 */
export function tradingDayRuleOf(zone?: string | null): string {
	const spec = zoneSpecOf(zone);
	const phases = zonePhasesOf(zone);
	if (!spec.configured || phases === null) {
		return `${spec.name}: ${ZONE_NOT_CONFIGURED_TEXT}, so no start hour and no Prezone / Postzone clock are assumed and the rows are shown as served. ${ruleRestOf('clock', null)}`;
	}
	const hh = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
	const head = `A trading day starts at ${hh(spec.dayStartHour)} ET (Prezone ${phases.prezone}, Postzone ${phases.postzone}). The Postzone is the real execute time ${phases.execute}, then the extra time ${phases.extra}. `;
	return head + ruleRestOf(hh(spec.dayEndHour), hh(spec.postStartHour));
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
				{logicSummaryOf(zone)}
			</summary>
			<div className="mt-2 flex flex-col gap-3">
				<p data-slot="logic-verdict" className="m-0 font-mono text-xs text-foreground">
					{verdict.text}
				</p>
				<p className="m-0 text-xs text-muted-foreground">{tradingDayRuleOf(zone)}</p>
				{crossing.length > 0 ? (
					<ul className="m-0 flex list-none flex-col gap-1 p-0">
						{crossing.map((group) => {
							const startNote =
								group.mcId === '' ? null : mcStartNote(chart, group, zone);
							return (
								<li
									key={group.key}
									title={mcSpanTitle(chart, group, zone)}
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
