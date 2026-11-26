'use client';

import { RefreshCwIcon } from 'lucide-react';
import { useEffect } from 'react';
import { ErrorState } from '@/components/error-state';
import { Button } from '@/components/ui/button';
import { geom } from '@/fonts';
import { cn } from '@/lib/utils';
import './globals.css';

type Props = {
	error: Error & { digest?: string };
};

/** Last-resort boundary: replaces the root layout, so it renders its own <html>. */
export default function GlobalError({ error }: Props) {
	useEffect(() => {
		console.error(error);
	}, [error]);

	return (
		<html lang="en" className={cn('h-full font-sans antialiased', geom.variable)}>
			<body className="bg-background text-foreground">
				<main className="flex min-h-svh items-center justify-center p-4 sm:p-6">
					<ErrorState
						title="The application has an error"
						description="Reload the application. If the error stays, report the reference below."
						reference={error.digest}
						action={
							<Button onClick={() => window.location.reload()}>
								<RefreshCwIcon data-icon="inline-start" />
								Reload application
							</Button>
						}
					/>
				</main>
			</body>
		</html>
	);
}
