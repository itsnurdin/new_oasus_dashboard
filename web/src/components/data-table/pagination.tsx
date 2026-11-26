'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const DEFAULT_PAGE_SIZES = [10, 20, 50];
const MAX_PAGE_BUTTONS = 7;

interface DataTablePaginationProps {
	pageIndex: number;
	pageSize: number;
	pageCount: number;
	totalRows: number;
	totalIsEstimate?: boolean;
	selectedCount?: number;
	showPageSize?: boolean;
	loading?: boolean;
	emptyLabel?: string;
	pageSizeOptions?: number[];
	onPageChange: (pageIndex: number) => void;
	onPageSizeChange: (pageSize: number) => void;
}

const formatCount = (value: number) => value.toLocaleString('en-US');

function pageWindow(pageIndex: number, pageCount: number): (number | 'gap-start' | 'gap-end')[] {
	if (pageCount <= MAX_PAGE_BUTTONS) return Array.from({ length: pageCount }, (_, i) => i);
	const start = Math.max(1, Math.min(pageIndex - 1, pageCount - 4));
	const end = Math.min(pageCount - 2, Math.max(pageIndex + 1, 3));
	const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i);
	return [
		0,
		...(start > 1 ? (['gap-start'] as const) : []),
		...middle,
		...(end < pageCount - 2 ? (['gap-end'] as const) : []),
		pageCount - 1,
	];
}

export function DataTablePagination({
	pageIndex,
	pageSize,
	pageCount,
	totalRows,
	totalIsEstimate = false,
	selectedCount = 0,
	showPageSize = true,
	loading = false,
	emptyLabel = 'No data',
	pageSizeOptions = DEFAULT_PAGE_SIZES,
	onPageChange,
	onPageSizeChange,
}: DataTablePaginationProps) {
	const from = totalRows === 0 ? 0 : pageIndex * pageSize + 1;
	const to = Math.min((pageIndex + 1) * pageSize, totalRows);
	const hasMore = totalIsEstimate && pageIndex < pageCount - 1;
	const pages = pageWindow(pageIndex, loading ? 1 : Math.max(pageCount, 1));

	return (
		<div
			data-slot="data-table-pagination"
			className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3"
		>
			<div className="flex items-center gap-2 text-sm text-muted-foreground">
				{selectedCount > 0 ? (
					<span className="text-foreground">
						<span className="font-mono tabular-nums">{formatCount(selectedCount)}</span>{' '}
						selected
					</span>
				) : null}
				{loading ? (
					<Skeleton className="h-4 w-24" />
				) : totalRows === 0 ? (
					<span>{emptyLabel}</span>
				) : (
					<span className="font-mono tabular-nums">
						{formatCount(from)}–{formatCount(to)} of{' '}
						{formatCount(hasMore ? to : totalRows)}
						{hasMore ? '+' : null}
					</span>
				)}
			</div>
			<nav aria-label="Pagination" className="flex items-center gap-4">
				{showPageSize ? (
					<div className="flex items-center gap-2">
						<span className="hidden text-sm text-muted-foreground sm:inline">
							Rows per page
						</span>
						<Select
							value={String(pageSize)}
							onValueChange={(next) => onPageSizeChange(Number(next))}
							items={pageSizeOptions.map((size) => ({
								value: String(size),
								label: String(size),
							}))}
						>
							<SelectTrigger
								aria-label="Rows per page"
								className="w-16 font-mono tabular-nums"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent align="end" alignItemWithTrigger={false}>
								{pageSizeOptions.map((size) => (
									<SelectItem
										key={size}
										value={String(size)}
										className="font-mono"
									>
										{size}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				) : null}
				<div className="flex items-center gap-1">
					<Button
						variant="outline"
						size="icon"
						aria-label="Previous page"
						disabled={loading || pageIndex === 0}
						onClick={() => onPageChange(pageIndex - 1)}
					>
						<ChevronLeftIcon />
					</Button>
					{pages.map((page) =>
						typeof page === 'string' ? (
							<span
								key={page}
								aria-hidden
								className="w-8 text-center text-sm text-muted-foreground"
							>
								…
							</span>
						) : (
							<Button
								key={page}
								variant="outline"
								size="icon"
								aria-label={`Page ${page + 1}`}
								aria-current={page === pageIndex ? 'page' : undefined}
								onClick={() => onPageChange(page)}
								className={cn(
									'w-auto min-w-8 px-2 font-mono text-sm tabular-nums text-muted-foreground',
									page === pageIndex &&
										'border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
								)}
							>
								{page + 1}
							</Button>
						),
					)}
					<Button
						variant="outline"
						size="icon"
						aria-label="Next page"
						disabled={loading || pageIndex >= pageCount - 1}
						onClick={() => onPageChange(pageIndex + 1)}
					>
						<ChevronRightIcon />
					</Button>
				</div>
			</nav>
		</div>
	);
}
