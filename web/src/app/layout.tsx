import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
import { behaviour } from '@/config/behaviour';
import { env } from '@/config/env';
import { geom, jetbrainsMono } from '@/fonts';
import { cn } from '@/lib/utils';
import { Providers } from '@/providers';

export const metadata: Metadata = {
	title: { default: env.NEXT_PUBLIC_APP_NAME, template: `%s · ${env.NEXT_PUBLIC_APP_NAME}` },
	description:
		'Crypto trading-analytics dashboard: Set Story, Single Story, Crypto Test and Pipeline.',
	robots: { index: false, follow: false },
};

export default async function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	const nonce = (await headers()).get('x-nonce') ?? undefined;

	return (
		<html
			lang="en"
			suppressHydrationWarning
			className={cn('h-full antialiased', geom.variable, jetbrainsMono.variable, 'font-sans')}
		>
			<body className="flex min-h-full flex-col">
				<Providers nonce={nonce} devtools={behaviour.devtools}>
					{children}
				</Providers>
			</body>
		</html>
	);
}
