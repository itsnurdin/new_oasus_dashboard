import { CHART_IDS, type ChartId } from '@/config/charts';

/**
 * Chart colours read from the design tokens (CSS custom properties on the root element) at
 * runtime, so light and dark follow the theme and no colour literal lives in the chart code.
 * lightweight-charts parses hex / rgb / hsl / hwb only, while the tokens are oklch: each value is
 * painted on a 1x1 canvas and read back as rgb (the browser converts the colour space).
 */
export interface ColorProbe {
	fillStyle: string | CanvasGradient | CanvasPattern;
	clearRect(x: number, y: number, w: number, h: number): void;
	fillRect(x: number, y: number, w: number, h: number): void;
	getImageData(x: number, y: number, w: number, h: number): { data: ArrayLike<number> };
}

export interface ChartColors {
	readonly surface: string;
	readonly ink: string;
	readonly muted: string;
	readonly line: string;
	/** Rising candle (`--success`) and falling candle (`--destructive`). */
	readonly up: string;
	readonly down: string;
	/** Pair identity colours (D21): markers only, never pass / fail. */
	readonly pair: Readonly<Record<ChartId, string>>;
	readonly notInPrezone: string;
	readonly font: string;
}

const ALPHA_DIGITS = 3;

/** A 2D context to convert colours with; null where no canvas exists (server, some test DOMs). */
export function createColorProbe(): ColorProbe | null {
	if (typeof document === 'undefined') return null;
	try {
		return document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	} catch {
		return null;
	}
}

/** `value` as `rgb(r, g, b)` / `rgba(r, g, b, a)`; the value itself when it cannot be converted. */
export function toRgb(value: string, probe: ColorProbe | null): string {
	if (probe === null || value === '') return value;
	probe.clearRect(0, 0, 1, 1);
	// An unparsable value leaves fillStyle unchanged: start transparent so it reads back as alpha 0.
	probe.fillStyle = 'transparent';
	probe.fillStyle = value;
	probe.fillRect(0, 0, 1, 1);
	const [r, g, b, a] = Array.from(probe.getImageData(0, 0, 1, 1).data);
	if (a === 0) return value;
	if (a === 255) return `rgb(${r}, ${g}, ${b})`;
	return `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(ALPHA_DIGITS))})`;
}

const RGB = /^rgb\((\d+), (\d+), (\d+)\)$/;

/** An `rgb()` colour with an alpha (volume bars); any other text is returned unchanged. */
export function withAlpha(color: string, alpha: number): string {
	const match = RGB.exec(color);
	return match ? `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})` : color;
}

export function readChartColors(probe: ColorProbe | null = createColorProbe()): ChartColors {
	const style = getComputedStyle(document.documentElement);
	const token = (name: string) => toRgb(style.getPropertyValue(name).trim(), probe);
	return {
		surface: token('--card'),
		ink: token('--foreground'),
		muted: token('--muted-foreground'),
		line: token('--border'),
		up: token('--success'),
		down: token('--destructive'),
		pair: Object.fromEntries(CHART_IDS.map((id) => [id, token(`--pair-${id}`)])) as Record<
			ChartId,
			string
		>,
		notInPrezone: token('--not-in-prezone'),
		font: style.getPropertyValue('--font-mono').trim() || 'monospace',
	};
}
