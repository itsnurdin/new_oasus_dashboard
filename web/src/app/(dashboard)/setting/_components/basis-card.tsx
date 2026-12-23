import { labelOf, ZONE_RANGES, zonePhasesOf } from '@/lib/trading-day';
import { SettingCard } from './setting-card';

const ZONES = Object.keys(ZONE_RANGES);
/** Example day of the texts. */
const EXAMPLE_DAY = '2026-12-23';

/** One zone: its three phases, where the day starts and ends, and how the day is named. All from the zone table. */
export function zoneBasisText(zone: string): string {
	const spec = ZONE_RANGES[zone];
	const phases = zonePhasesOf(zone);
	if (!spec || !phases) return zone;
	const starts = spec.startDateShift === 0 ? 'on the day itself' : 'the evening before';
	return `${zone}: Prezone ${phases.prezone} ET (starts ${starts}), Postzone (real execute) ${phases.execute} ET, extra time ${phases.extra} ET (still Postzone). Trading day ${EXAMPLE_DAY} is named ${labelOf(EXAMPLE_DAY, zone)}.`;
}

/** The written time basis (D19). Plain text, no control. */
export function BasisCard() {
	return (
		<SettingCard title="Time basis">
			<ul className="flex list-disc flex-col gap-1.5 py-2 pl-4 text-xs text-muted-foreground">
				<li>
					Every sst and pipeline clock value is shown as stored and labelled ET (New York
					time). Nothing is converted.
				</li>
				<li>
					A trading day has 24 hours and starts at the hour of its zone. A Magnetic Cycle
					(MC) that is still running then (no cMCE yet) keeps every row that carries its
					MC_id in the day it started, also the rows that follow its first MCEND row. In a
					single-day view a row is listed only in that day, never again in the next one. A
					view of several days lists each row once; a row of an MC that started before its
					first day can sit in two different views, never twice in one. A row moves to its
					own day, it is never dropped.
				</li>
				{ZONES.map((zone) => (
					<li key={zone} data-slot="basis-zone">
						{zoneBasisText(zone)}
					</li>
				))}
				<li>
					A pipeline row in the Prezone window is grey while the chart has not entered
					Prezone yet, or while its MC is still running. A Postzone row is never grey. A
					Set Story record is never grey.
				</li>
			</ul>
		</SettingCard>
	);
}
