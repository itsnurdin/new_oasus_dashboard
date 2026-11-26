'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';

const SCRIPT_PROPS = {
	type: typeof window === 'undefined' ? undefined : 'application/json',
} as const;

/** OS-following theme (ciora): `.dark` on <html>, default = system, user can override. */
export function ThemeProvider({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
	return (
		<NextThemesProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			disableTransitionOnChange
			nonce={nonce}
			scriptProps={SCRIPT_PROPS}
		>
			{children}
		</NextThemesProvider>
	);
}
