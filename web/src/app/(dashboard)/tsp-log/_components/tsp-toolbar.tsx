'use client';

import { ChevronsDownUpIcon, ChevronsUpDownIcon, DownloadIcon } from 'lucide-react';
import { DataTableSearchInput } from '@/components/data-table/search-input';
import { Segmented } from '@/components/segmented/segmented';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { KindFilter, SortDir } from '../_lib/tsp-view';
import type { WindowKind } from '../_lib/tsp-windows';

/**
 * Toolbar split by role. Row 1 = data filters (Type: All / Entry / Exit / Action pills, Kind: All / tSP / iSP pills, search). Row 2 =
 * view (Flat Chronological / Grouped by MC, Time asc / desc, Expand / Collapse, Export CSV).
 */
export type TspMode = 'flat' | 'mc';

const KINDS: readonly { value: KindFilter; label: string }[] = [
	{ value: 'all', label: 'All' },
	{ value: 'entry', label: 'Entry' },
	{ value: 'exit', label: 'Exit' },
	{ value: 'action', label: 'Action' },
];

const WINDOW_KINDS: readonly { value: WindowKind | 'all'; label: string }[] = [
	{ value: 'all', label: 'All' },
	{ value: 'tSP', label: 'tSP' },
	{ value: 'iSP', label: 'iSP' },
];

const PILL =
	'inline-flex h-8 items-center rounded-full border px-3 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

interface TspToolbarProps {
	q: string;
	kind: KindFilter;
	windowKind: WindowKind | 'all';
	mode: TspMode;
	dir: SortDir;
	allOpen: boolean;
	exportDisabled: boolean;
	onSearch: (q: string) => void;
	onKind: (kind: KindFilter) => void;
	onWindowKind: (windowKind: WindowKind | 'all') => void;
	onMode: (mode: TspMode) => void;
	onDir: (dir: SortDir) => void;
	onToggleAll: () => void;
	onExport: () => void;
}

export function TspToolbar(props: TspToolbarProps) {
	return (
		<div data-slot="tsp-toolbar" className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-[11px] text-muted-foreground">Type</span>
				{KINDS.map((entry) => (
					<button
						key={entry.value}
						type="button"
						aria-pressed={props.kind === entry.value}
						onClick={() => props.onKind(entry.value)}
						className={cn(
							PILL,
							props.kind === entry.value
								? 'border-primary bg-primary/15 font-semibold text-foreground'
								: 'border-border bg-card text-muted-foreground hover:bg-raised',
						)}
					>
						{entry.label}
					</button>
				))}
				<span className="ml-2 text-[11px] text-muted-foreground">Kind</span>
				{WINDOW_KINDS.map((entry) => (
					<button
						key={entry.value}
						type="button"
						data-slot="tsp-window-kind"
						aria-pressed={props.windowKind === entry.value}
						onClick={() => props.onWindowKind(entry.value)}
						className={cn(
							PILL,
							props.windowKind === entry.value
								? 'border-primary bg-primary/15 font-semibold text-foreground'
								: 'border-border bg-card text-muted-foreground hover:bg-raised',
						)}
					>
						{entry.label}
					</button>
				))}
				<div className="min-w-56 flex-1">
					<DataTableSearchInput
						value={props.q}
						onChange={props.onSearch}
						label="Search transactions"
						placeholder="Search MC, entry, exit, AQ, action, status, pips"
					/>
				</div>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<Segmented
					label="Grouping"
					value={props.mode}
					onChange={props.onMode}
					options={[
						{ value: 'flat', label: 'Flat Chronological' },
						{ value: 'mc', label: 'Grouped by MC' },
					]}
				/>
				<Segmented
					label="Time order"
					value={props.dir}
					onChange={props.onDir}
					options={[
						{ value: 'asc', label: 'Time asc' },
						{ value: 'desc', label: 'Time desc' },
					]}
				/>
				{props.mode === 'mc' ? (
					<Button variant="outline" size="sm" onClick={props.onToggleAll}>
						{props.allOpen ? (
							<ChevronsDownUpIcon data-icon="inline-start" />
						) : (
							<ChevronsUpDownIcon data-icon="inline-start" />
						)}
						{props.allOpen ? 'Collapse all' : 'Expand all'}
					</Button>
				) : null}
				<Button
					variant="outline"
					size="sm"
					onClick={props.onExport}
					disabled={props.exportDisabled}
				>
					<DownloadIcon data-icon="inline-start" />
					Export CSV
				</Button>
			</div>
		</div>
	);
}
