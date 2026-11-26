export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_ORDER: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export function toThemeChoice(theme: string | undefined): ThemeChoice {
	return THEME_ORDER.find((choice) => choice === theme) ?? 'system';
}

export function nextThemeChoice(current: ThemeChoice): ThemeChoice {
	const index = THEME_ORDER.indexOf(current);
	return THEME_ORDER[(index + 1) % THEME_ORDER.length];
}
