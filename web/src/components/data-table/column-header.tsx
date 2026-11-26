'use client';

import type { Column, HeaderContext, RowData } from '@tanstack/react-table';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DataTableFeatures } from './features';

interface DataTableColumnHeaderProps<TData extends RowData, TValue> {
	column: Column<DataTableFeatures, TData, TValue>;
	title: string;
	className?: string;
}

export function DataTableColumnHeader<TData extends RowData, TValue>({
	column,
	title,
	className,
}: DataTableColumnHeaderProps<TData, TValue>) {
	'use no memo';
	const isEnd = column.columnDef.meta?.align === 'end';

	if (!column.getCanSort()) {
		return <div className={cn(isEnd && 'text-right', className)}>{title}</div>;
	}

	const sorted = column.getIsSorted();
	const Icon =
		sorted === 'asc' ? ArrowUpIcon : sorted === 'desc' ? ArrowDownIcon : ChevronsUpDownIcon;

	return (
		<div className={cn('flex', isEnd && 'justify-end', className)}>
			<Button
				variant="ghost"
				size="sm"
				onClick={column.getToggleSortingHandler()}
				className={cn(
					'h-6 px-1.5 text-xs font-normal text-muted-foreground hover:text-foreground',
					isEnd ? '-mr-1.5 flex-row-reverse' : '-ml-1.5',
					sorted && 'text-foreground',
				)}
			>
				{title}
				<Icon
					data-icon={isEnd ? 'inline-start' : 'inline-end'}
					className={cn(!sorted && 'opacity-60')}
				/>
			</Button>
		</div>
	);
}

export function sortableHeader<TData extends RowData>(title: string) {
	return <TValue,>({ column }: HeaderContext<DataTableFeatures, TData, TValue>) => (
		<DataTableColumnHeader column={column} title={title} />
	);
}
