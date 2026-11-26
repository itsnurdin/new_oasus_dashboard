import { Geom } from 'next/font/google';
import localFont from 'next/font/local';

/**
 * Geom (sans + display, variable 300-900) comes through next/font/google: Next downloads it at
 * build time and self-hosts it, so the browser never calls Google (CSP font-src 'self' holds).
 * JetBrains Mono is vendored (OFL, LICENSE-JetBrainsMono.txt), as in the reference repo.
 */
export const geom = Geom({
	subsets: ['latin'],
	variable: '--font-geom',
	display: 'swap',
});

export const jetbrainsMono = localFont({
	src: [
		{
			path: './JetBrainsMono-Variable.woff2',
			weight: '100 800',
			style: 'normal',
		},
	],
	variable: '--font-jetbrains-mono',
	display: 'swap',
});
