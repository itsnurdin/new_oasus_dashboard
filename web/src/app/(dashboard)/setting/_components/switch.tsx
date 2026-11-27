import { cn } from '@/lib/utils';

/** Accessible on/off switch (role=switch). */
export function Switch({
	id,
	checked,
	onChange,
	label,
}: {
	id: string;
	checked: boolean;
	onChange: (next: boolean) => void;
	label: string;
}) {
	return (
		<span className="inline-flex items-center gap-2">
			<button
				id={id}
				type="button"
				role="switch"
				aria-checked={checked}
				aria-label={label}
				onClick={() => onChange(!checked)}
				className={cn(
					'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
					checked ? 'bg-primary' : 'border-foreground/50 bg-muted-foreground/40',
				)}
			>
				<span
					aria-hidden
					className={cn(
						'inline-block size-4 rounded-full bg-background shadow-2xs transition-transform',
						checked ? 'translate-x-6' : 'translate-x-1',
					)}
				/>
			</button>
			<span aria-hidden className="w-6 text-xs text-muted-foreground">
				{checked ? 'On' : 'Off'}
			</span>
		</span>
	);
}
