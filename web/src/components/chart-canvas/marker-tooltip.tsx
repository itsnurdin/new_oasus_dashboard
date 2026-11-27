import type { MarkerCluster } from '@/lib/chart-view/markers';
import { cn } from '@/lib/utils';

const stamp = (ms: number | null) =>
	ms === null ? '' : new Date(ms).toISOString().slice(5, 16).replace('T', ' ');

/**
 * Tooltip of one marker cluster. It lists EVERY record of the cluster, token text exactly as stored
 * (never sliced, never rewritten). Pinned (by click) it can scroll; while hovering it does not take
 * the pointer.
 */
export function MarkerTooltip({
	cluster,
	x,
	y,
	pinned,
	boundsW,
}: {
	cluster: MarkerCluster;
	x: number;
	y: number;
	pinned: boolean;
	boundsW: number;
}) {
	const left = Math.max(8, Math.min(x + 14, boundsW - 300));
	const first = cluster.markers[0];
	return (
		<div
			role="tooltip"
			data-slot="marker-tooltip"
			data-pinned={pinned}
			style={{ left, top: Math.max(8, y + 14) }}
			className={cn(
				'absolute z-30 max-h-[60vh] w-72 max-w-[calc(100%-16px)] overflow-y-auto rounded-lg border border-border bg-popover p-2.5 text-xs text-popover-foreground shadow-md',
				pinned ? 'pointer-events-auto' : 'pointer-events-none',
			)}
		>
			<p className="font-semibold">
				{first.chart} · {cluster.kind === 'sst' ? 'SST' : 'PIPE'} ·{' '}
				<span className="font-mono tabular-nums">
					{cluster.count} {cluster.count === 1 ? 'record' : 'records'}
				</span>
			</p>
			<p className="font-mono text-muted-foreground tabular-nums">
				{stamp(cluster.fromMs)}
				{cluster.toMs !== cluster.fromMs ? ` to ${stamp(cluster.toMs)}` : ''} ET
			</p>
			<ul className="m-0 mt-1.5 flex list-none flex-col gap-1 p-0">
				{cluster.markers.map((marker) => (
					<li
						key={marker.id}
						title={marker.ref}
						data-ref={marker.ref}
						className="font-mono leading-snug break-words"
					>
						<span className="text-muted-foreground tabular-nums">
							{stamp(marker.ms)}{' '}
						</span>
						{marker.text}
						{marker.detail ? ` · ${marker.detail}` : ''}
						{marker.grey ? ' · not in Prezone yet' : ''}
					</li>
				))}
			</ul>
		</div>
	);
}
