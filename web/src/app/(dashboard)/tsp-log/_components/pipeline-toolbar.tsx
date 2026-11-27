'use client';

import { DownloadIcon } from 'lucide-react';
import { DataTableSearchInput } from '@/components/data-table';
import { Button } from '@/components/ui/button';

interface PipelineToolbarProps {
	q: string;
	onSearchChange: (q: string) => void;
	onExport: () => void;
	exportDisabled: boolean;
}

/** Search across every column and CSV export; the day range lives in the page head. */
export function PipelineToolbar({
	q,
	onSearchChange,
	onExport,
	exportDisabled,
}: PipelineToolbarProps) {
	return (
		<div className="flex flex-wrap items-center gap-3">
			<DataTableSearchInput
				value={q}
				onChange={onSearchChange}
				label="Search pipeline rows"
				placeholder="Search every column..."
			/>
			<Button variant="outline" onClick={onExport} disabled={exportDisabled}>
				<DownloadIcon data-icon="inline-start" />
				Export CSV
			</Button>
		</div>
	);
}
