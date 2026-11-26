'use client';

import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { useIsHydrated } from '@/hooks/use-is-hydrated';
import { cn } from '@/lib/utils';
import { nextThemeChoice, type ThemeChoice, toThemeChoice } from './theme-choice';

const META: Record<ThemeChoice, { label: string; icon: typeof SunIcon }> = {
	system: { label: 'System', icon: MonitorIcon },
	light: { label: 'Light', icon: SunIcon },
	dark: { label: 'Dark', icon: MoonIcon },
};

/** Cycles system -> light -> dark (OS-following by default, ciora behaviour). */
export function ThemeCycle({ className }: { className?: string }) {
	const { theme, setTheme } = useTheme();
	const isHydrated = useIsHydrated();
	const current = isHydrated ? toThemeChoice(theme) : 'system';
	const next = nextThemeChoice(current);
	const name = `Theme: ${META[current].label}. Switch to ${META[next].label.toLowerCase()}.`;
	const Icon = META[current].icon;

	return (
		<Button
			variant="ghost"
			size="icon"
			aria-label={name}
			title={name}
			onClick={() => setTheme(next)}
			className={cn('text-muted-foreground', className)}
		>
			<Icon aria-hidden className="size-4" />
		</Button>
	);
}
