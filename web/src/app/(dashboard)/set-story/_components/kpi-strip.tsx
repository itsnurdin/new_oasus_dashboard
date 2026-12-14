import type { SetStoryKpis } from '../_lib/stats';

/**
 * Four left-aligned stat tiles (D22): no corner icon badges, no centred tiles, no filler tile.
 * Label small on top, value large mono, one mono sub-line.
 */
export function Tile({
	label,
	value,
	sub,
	title,
	wrap = false,
}: {
	label: string;
	value: string;
	sub: string;
	title?: string;
	/** The sub-line wraps instead of being cut with an ellipsis (a sentence the reader must see in full). */
	wrap?: boolean;
}) {
	return (
		<div
			data-slot="kpi-tile"
			title={title}
			className="flex min-w-0 flex-col items-start gap-0.5 rounded-xl border border-border/80 bg-card px-3.5 py-2.5 text-left"
		>
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className="m-0 max-w-full font-mono text-xl font-semibold text-foreground tabular-nums">
				{value}
			</dd>
			<dd
				className={`m-0 max-w-full font-mono text-[11.5px] text-muted-foreground ${
					wrap ? 'whitespace-normal break-words' : 'truncate'
				}`}
			>
				{sub}
			</dd>
		</div>
	);
}

export function KpiStrip({ kpis, filtered }: { kpis: SetStoryKpis; filtered: boolean }) {
	return (
		<dl
			data-slot="kpi-strip"
			aria-label="Set Story summary"
			className="m-0 grid grid-cols-2 gap-2 lg:grid-cols-4"
		>
			<Tile
				label="Total records"
				value={filtered ? `${kpis.shown} of ${kpis.total}` : String(kpis.total)}
				sub={filtered ? 'N of M records' : 'on this trading day'}
			/>
			<Tile
				label="Active status"
				value={String(kpis.active)}
				sub={`of ${kpis.total} with a status`}
			/>
			<Tile
				label="Prezone / Postzone"
				value={`${kpis.pre} / ${kpis.post}`}
				sub={`${kpis.pre + kpis.post} of ${kpis.total} classified`}
			/>
			<Tile
				label="Last record"
				value={kpis.last ? `${kpis.last.time} ET` : '—'}
				sub={kpis.last ? kpis.last.chart : 'no records'}
				title={kpis.last?.ref}
			/>
		</dl>
	);
}
