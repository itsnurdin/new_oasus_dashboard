import type React from 'react';
import { cn } from '@/lib/utils';

const SURFACE =
	'[--dt-bg:var(--color-card)] in-data-[slot=dialog-content]:[--dt-bg:var(--color-popover)] in-data-[slot=sheet-content]:[--dt-bg:var(--color-popover)]';

export function DataTableFrame({
	framed,
	children,
}: {
	framed: boolean;
	children: React.ReactNode;
}) {
	return (
		<div
			data-slot="data-table"
			data-framed={framed || undefined}
			className={cn(
				'flex min-w-0 flex-col',
				SURFACE,
				framed &&
					'overflow-hidden rounded-2xl border border-border/80 bg-(--dt-bg) shadow-2xs in-data-[slot=dialog-content]:rounded-none in-data-[slot=dialog-content]:border-0 in-data-[slot=sheet-content]:rounded-none in-data-[slot=sheet-content]:border-0',
			)}
		>
			{children}
		</div>
	);
}
