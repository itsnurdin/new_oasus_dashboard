import { cn } from '@/lib/utils';

/** Quiet segmented strip (6 px radius, not pills) for view switches; each option is a pressed-state button. */
export interface SegmentOption<T extends string> {
	readonly value: T;
	readonly label: string;
}

export function Segmented<T extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: T;
	options: readonly SegmentOption<T>[];
	onChange: (value: T) => void;
}) {
	return (
		<fieldset className="m-0 inline-flex min-w-0 overflow-hidden rounded-md border border-border bg-card p-0">
			<legend className="sr-only">{label}</legend>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					aria-pressed={option.value === value}
					onClick={() => onChange(option.value)}
					className={cn(
						'h-8 border-r border-border px-3 text-xs pointer-coarse:h-11 outline-none last:border-r-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
						option.value === value
							? 'bg-primary/15 font-semibold text-foreground'
							: 'text-muted-foreground hover:bg-raised',
					)}
				>
					{option.label}
				</button>
			))}
		</fieldset>
	);
}
