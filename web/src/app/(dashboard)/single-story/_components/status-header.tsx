import type { ReactNode } from 'react';
import { TokenPill } from '@/components/token-pill';
import { cn } from '@/lib/utils';
import type { SingleStoryDayStatus } from '../_lib/status-header';

/** One status line: day, state pill (+ reason), latest detection and latest HLOC in ET. */
function StatusLine({
	chart,
	status,
	live,
}: {
	chart: string;
	status: SingleStoryDayStatus;
	live: boolean;
}) {
	return (
		<div
			data-slot="status-day"
			data-day={status.day}
			data-state={status.state}
			title={status.title}
			className="flex flex-wrap items-center gap-x-3 gap-y-1"
		>
			{live ? (
				// Polite live region of the newest day: chart, day and state only, so the 30 s poll (data age) never
				// re-announces an unchanged state. The visible line and its title carry the full context (rule 10).
				<span data-slot="status-live" role="status" className="sr-only">
					{`${chart} ${status.label} ${status.text}`}
				</span>
			) : null}
			<span className="font-mono text-sm font-semibold text-foreground">{status.label}</span>
			<TokenPill token={status.text} tone={status.tone} />
			{status.reason ? (
				<span className="max-w-full truncate font-mono text-xs text-muted-foreground">
					{status.reason}
				</span>
			) : null}
			<span
				data-slot="status-detection"
				className="font-mono text-xs text-foreground tabular-nums"
			>
				Latest detection {status.detection?.text ?? 'none'}
			</span>
			<span
				data-slot="status-hloc"
				className="font-mono text-xs text-foreground tabular-nums"
			>
				{status.hlocLabel} {status.hloc?.text ?? 'none'}
			</span>
		</div>
	);
}

/**
 * D57 (v0.1.31): status header of the Single Story page, in place of the former "Trading day result" title. The newest
 * shown trading day holds a hidden polite `role="status"` span (chart, day, state only); older days of the range sit in a
 * closed list. The pill is the `#Set=N` TokenPill shape tinted by its state tone; its text names the state, so colour
 * is never the only cue. `children` (the 17:00 ET rule) render below.
 */
export function StatusHeader({
	chart,
	statuses,
	children,
}: {
	chart: string;
	/** Newest day first (`dayStatusesOf`). */
	statuses: readonly SingleStoryDayStatus[];
	children?: ReactNode;
}) {
	const [newest, ...older] = statuses;
	return (
		<section
			data-slot="single-story-status"
			aria-label={`Single Story status of ${chart}, times ET`}
			className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card px-4 py-3"
		>
			{newest ? <StatusLine chart={chart} status={newest} live /> : null}
			{older.length > 0 ? (
				<details data-slot="status-older">
					<summary
						className={cn(
							'cursor-pointer rounded-md text-xs text-muted-foreground outline-none',
							'focus-visible:ring-2 focus-visible:ring-ring',
						)}
					>
						{older.length} earlier trading {older.length === 1 ? 'day' : 'days'}
					</summary>
					<ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
						{older.map((status) => (
							<li key={status.day}>
								<StatusLine chart={chart} status={status} live={false} />
							</li>
						))}
					</ul>
				</details>
			) : null}
			{children}
		</section>
	);
}
