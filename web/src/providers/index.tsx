'use client';

import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryProvider } from './query-provider';
import { ThemeProvider } from './theme-provider';
import { ToasterProvider } from './toaster-provider';

export function Providers({
	children,
	nonce,
	devtools = false,
}: {
	children: React.ReactNode;
	nonce?: string;
	devtools?: boolean;
}) {
	return (
		<NuqsAdapter>
			<ThemeProvider nonce={nonce}>
				<QueryProvider devtools={devtools}>
					<TooltipProvider>
						{children}
						<ToasterProvider />
					</TooltipProvider>
				</QueryProvider>
			</ThemeProvider>
		</NuqsAdapter>
	);
}
