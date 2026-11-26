'use client';

import {
	CircleAlertIcon,
	CircleCheckIcon,
	InfoIcon,
	Loader2Icon,
	TriangleAlertIcon,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Toaster styled with semantic tokens (adapted from the reference: same unstyled + classNames
 * approach, without its instrument/file-type tiles).
 */
const CLASS_NAMES: NonNullable<ToasterProps['toastOptions']>['classNames'] = {
	toast: cn(
		'group/toast flex w-(--width) items-start gap-3 rounded-2xl border border-border/80 bg-popover p-3 text-popover-foreground shadow-lg',
	),
	content: 'flex min-w-0 flex-1 flex-col gap-0.5',
	title: 'text-xs leading-5 font-semibold text-foreground',
	description: 'text-xs leading-4 text-muted-foreground',
	icon: 'mt-0.5 shrink-0',
	actionButton:
		'inline-flex h-7 shrink-0 items-center rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground',
	cancelButton:
		'inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-muted',
	closeButton:
		'absolute top-2 right-2 size-6 rounded-full border-0 bg-transparent text-muted-foreground hover:bg-muted',
};

function Toaster({ toastOptions, ...props }: ToasterProps) {
	const { theme = 'system' } = useTheme();

	return (
		<Sonner
			theme={theme as ToasterProps['theme']}
			className="toaster group"
			position="bottom-right"
			gap={8}
			offset={24}
			visibleToasts={4}
			icons={{
				success: <CircleCheckIcon className="size-4 text-success" />,
				info: <InfoIcon className="size-4 text-info" />,
				warning: <TriangleAlertIcon className="size-4 text-warning" />,
				error: <CircleAlertIcon className="size-4 text-destructive" />,
				loading: <Loader2Icon className="size-4 animate-spin text-muted-foreground" />,
			}}
			toastOptions={{
				unstyled: true,
				...toastOptions,
				classNames: { ...CLASS_NAMES, ...toastOptions?.classNames },
			}}
			{...props}
		/>
	);
}

export { Toaster };
