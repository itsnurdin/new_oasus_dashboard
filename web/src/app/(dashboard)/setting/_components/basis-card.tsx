import { SettingCard } from './setting-card';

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
					A trading day starts at 17:00 ET and ends at 16:59 ET the next day, unless a
					Magnetic Cycle (MC) is still running (no cMCE yet): an MC keeps every row that
					carries its MC_id in the day it started, also the rows that follow its first
					MCEND row. In a single-day view a row is listed only in that day, never again in
					the next one. A view of several days lists each row once; a row of an MC that
					started before its first day can sit in two different views, never twice in one.
					A row moves to its own day, it is never dropped.
				</li>
				<li>
					Zone 1: Prezone is the clock window 17:00 to 00:59 ET. Postzone is 01:00 to
					16:59 ET.
				</li>
				<li>
					Zone 2 (Set Story only): the day starts at 23:00 ET and ends at 17:00 ET.
					Prezone is 23:00 to 06:59 ET. Postzone is 07:00 to 16:59 ET. The hours 17:00 to
					22:59 hold no Zone 2 record. The trading day carries the same name in both
					zones.
				</li>
				<li>
					A pipeline row in the Prezone window is grey while the chart has not entered
					Prezone yet, or while its MC is still running. A Postzone row is never grey. A
					Set Story record is never grey.
				</li>
			</ul>
		</SettingCard>
	);
}
