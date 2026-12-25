'use client';

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';

const COUNT_FORMAT = new Intl.NumberFormat('en-US');

interface ZoneEntry {
	readonly zone: string;
	readonly count: number | null;
}

interface ZoneSelectProps {
	/** The zone shown in the closed trigger (the URL zone verbatim, or the default). */
	value: string;
	/** The zones to offer with their row counts; a count of null = the data holds no row of it. */
	options: readonly ZoneEntry[];
	/** True once the zone list has answered; only then can a zone be called "no data". */
	loaded: boolean;
	onChange: (zone: string) => void;
}

/**
 * The global zone dropdown (presentational): every offered zone with its muted global row count. The current zone is
 * always an item, so the closed trigger shows its label even before the list loads; a name the data does not hold (a
 * hand-typed `?zone=`) is its own item marked "no data". Nothing is hardcoded here: the caller decides what is offered.
 */
export function ZoneSelect({ value, options, loaded, onChange }: ZoneSelectProps) {
	const listed = options.some((option) => option.zone === value);
	const entries: readonly ZoneEntry[] = listed
		? options
		: [...options, { zone: value, count: null }];
	return (
		<Select
			value={value}
			onValueChange={(next) => {
				if (typeof next === 'string') onChange(next);
			}}
			items={entries.map((entry) => ({ value: entry.zone, label: entry.zone }))}
		>
			<SelectTrigger
				size="sm"
				aria-label="Dataset zone"
				className="rounded-full border-border bg-card px-3 font-semibold shadow-xs hover:bg-raised pointer-coarse:h-11"
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent align="end" alignItemWithTrigger={false} className="min-w-44">
				{entries.map((entry) => (
					<SelectItem
						key={entry.zone}
						value={entry.zone}
						className="pointer-coarse:min-h-11"
					>
						<span>{entry.zone}</span>
						{entry.count !== null ? (
							<span className="ml-auto font-mono text-muted-foreground tabular-nums">
								{COUNT_FORMAT.format(entry.count)}
								<span className="sr-only"> rows</span>
							</span>
						) : loaded ? (
							<span className="ml-auto text-muted-foreground">no data</span>
						) : null}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
