import type { ChartId } from '@/config/charts';

/** Canvas colours, read from the design tokens (CSS custom properties) so light and dark follow the theme. */
export interface ChartTheme {
	readonly surface: string;
	readonly ink: string;
	readonly muted: string;
	readonly line: string;
	readonly up: string;
	readonly down: string;
	readonly pair: string;
	readonly notInPrezone: string;
	readonly font: string;
}

const FALLBACK = 'currentColor';

function token(style: CSSStyleDeclaration, name: string): string {
	const value = style.getPropertyValue(name).trim();
	return value === '' ? FALLBACK : value;
}

export function readChartTheme(chart: ChartId): ChartTheme {
	const style = getComputedStyle(document.documentElement);
	return {
		surface: token(style, '--card'),
		ink: token(style, '--foreground'),
		muted: token(style, '--muted-foreground'),
		line: token(style, '--border'),
		up: token(style, '--success'),
		down: token(style, '--destructive'),
		pair: token(style, `--pair-${chart}`),
		notInPrezone: token(style, '--not-in-prezone'),
		font: style.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace',
	};
}
