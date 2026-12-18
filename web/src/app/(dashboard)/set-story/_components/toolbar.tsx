'use client';

import { ChevronsDownUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import { DataTableSearchInput } from '@/components/data-table/search-input';
import { Segmented } from '@/components/segmented/segmented';
import { Button } from '@/components/ui/button';
import { zoneRangesText } from '@/lib/trading-day';
import { cn } from '@/lib/utils';
import type { ZoneFilter } from '../_lib/filters';
import type { SortDir, ViewLayout, ViewMode } from '../_lib/view-model';

/**
 * Toolbar split by role. Row 1 = data filters (zone pills, With status, search). Row 2 = view
 * (By chart / Merge all charts, Audit Table / Story Cards, Time asc / desc, Expand / Collapse,
 * Compact). The filters live in the URL, the view too; Compact is a Setting preference.
 */
interface SstToolbarProps {
	q: string;
	/** The dataset zone on show: the detection-zone pills (Prezone / Postzone) follow its clock boundaries. */
	datasetZone?: string;
	zone: ZoneFilter | null;
	withStatus: boolean;
	mode: ViewMode;
	layout: ViewLayout;
	dir: SortDir;
	compact: boolean;
	allOpen: boolean;
	onSearch: (q: string) => void;
	onZone: (zone: ZoneFilter | null) => void;
	onWithStatus: (on: boolean) => void;
	onMode: (mode: ViewMode) => void;
	onLayout: (layout: ViewLayout) => void;
	onDir: (dir: SortDir) => void;
	onCompact: (on: boolean) => void;
	onToggleAll: () => void;
}

const PILL =
	'inline-flex h-8 items-center rounded-full border px-3 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

function Pill({
	pressed,
	onClick,
	title,
	children,
}: {
	pressed: boolean;
	onClick: () => void;
	title?: string;
	children: React.ReactNode;
}) {
	return (
		<button
			type="button"
			aria-pressed={pressed}
			title={title}
			onClick={onClick}
			className={cn(
				PILL,
				pressed
					? 'border-primary bg-primary/15 font-semibold text-foreground'
					: 'border-border bg-card text-muted-foreground hover:bg-raised',
			)}
		>
			{children}
		</button>
	);
}

export function SstToolbar(props: SstToolbarProps) {
	const { zone, mode } = props;
	const ranges = zoneRangesText(props.datasetZone);
	return (
		<div data-slot="set-story-toolbar" className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-[11px] text-muted-foreground" title={ranges}>
					Detection zone
				</span>
				<Pill pressed={zone === null} onClick={() => props.onZone(null)} title={ranges}>
					All zones
				</Pill>
				<Pill pressed={zone === 'pre'} onClick={() => props.onZone('pre')} title={ranges}>
					Prezone
				</Pill>
				<Pill pressed={zone === 'post'} onClick={() => props.onZone('post')} title={ranges}>
					Postzone
				</Pill>
				<Pill
					pressed={props.withStatus}
					onClick={() => props.onWithStatus(!props.withStatus)}
				>
					With status
				</Pill>
				<div className="min-w-56 flex-1">
					<DataTableSearchInput
						value={props.q}
						onChange={props.onSearch}
						label="Search story action, status or glossary"
						placeholder="Search action, status, glossary"
					/>
				</div>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<Segmented
					label="Grouping"
					value={mode}
					onChange={props.onMode}
					options={[
						{ value: 'chart', label: 'By chart' },
						{ value: 'merge', label: 'Merge all charts' },
					]}
				/>
				<Segmented
					label="Layout"
					value={props.layout}
					onChange={props.onLayout}
					options={[
						{ value: 'table', label: 'Audit Table' },
						{ value: 'cards', label: 'Story Cards' },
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
				{mode === 'chart' ? (
					<Button variant="outline" size="sm" onClick={props.onToggleAll}>
						{props.allOpen ? (
							<ChevronsDownUpIcon data-icon="inline-start" />
						) : (
							<ChevronsUpDownIcon data-icon="inline-start" />
						)}
						{props.allOpen ? 'Collapse all' : 'Expand all'}
					</Button>
				) : null}
				<Pill pressed={props.compact} onClick={() => props.onCompact(!props.compact)}>
					Compact
				</Pill>
			</div>
		</div>
	);
}
