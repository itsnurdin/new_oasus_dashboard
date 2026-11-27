import type { ReactNode } from 'react';

/** One settings card: a heading, an optional description and rows. */
export function SettingCard({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: ReactNode;
}) {
	return (
		<section className="flex flex-col gap-1 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
			<h2 className="text-sm font-semibold text-foreground">{title}</h2>
			{description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
			<div className="mt-2 flex flex-col divide-y divide-border/60">{children}</div>
		</section>
	);
}

/** A label + hint on the left and one control on the right. */
export function SettingRow({
	label,
	hint,
	htmlFor,
	children,
}: {
	label: string;
	hint?: string;
	htmlFor?: string;
	children: ReactNode;
}) {
	return (
		<div className="flex min-h-12 flex-wrap items-center justify-between gap-3 py-2">
			<div className="flex min-w-0 flex-col gap-0.5">
				<label htmlFor={htmlFor} className="text-xs font-semibold text-foreground">
					{label}
				</label>
				{hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
			</div>
			<div className="flex shrink-0 items-center gap-2">{children}</div>
		</div>
	);
}
