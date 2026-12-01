// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { type ColorProbe, readChartColors, toRgb, withAlpha } from '@/lib/chart-view/theme-colors';

/**
 * lightweight-charts parses hex / rgb / hsl / hwb only, while the tokens are oklch. Each token is
 * painted on a 1x1 canvas and read back as rgb (the browser does the colour-space conversion).
 */
function fakeProbe(table: Record<string, [number, number, number, number]>): ColorProbe {
	let current = '';
	return {
		get fillStyle() {
			return current;
		},
		set fillStyle(value: string) {
			current = value;
		},
		clearRect: () => {},
		fillRect: () => {},
		getImageData: () => ({ data: Uint8ClampedArray.from(table[current] ?? [0, 0, 0, 0]) }),
	};
}

afterEach(() => {
	document.documentElement.removeAttribute('style');
});

describe('toRgb', () => {
	it('converts a token value through the canvas probe to rgb()', () => {
		const probe = fakeProbe({ 'oklch(0.46 0.125 218)': [0, 110, 150, 255] });
		expect(toRgb('oklch(0.46 0.125 218)', probe)).toBe('rgb(0, 110, 150)');
	});

	it('keeps a translucent token as rgba()', () => {
		const probe = fakeProbe({ 'oklch(1 0 0 / 50%)': [255, 255, 255, 128] });
		expect(toRgb('oklch(1 0 0 / 50%)', probe)).toBe('rgba(255, 255, 255, 0.502)');
	});

	it('passes the value through when no canvas is available (tests, old browsers)', () => {
		expect(toRgb('oklch(0.5 0 0)', null)).toBe('oklch(0.5 0 0)');
	});
});

describe('withAlpha', () => {
	it('adds an alpha to an rgb() colour and leaves other text alone', () => {
		expect(withAlpha('rgb(0, 110, 150)', 0.4)).toBe('rgba(0, 110, 150, 0.4)');
		expect(withAlpha('oklch(0.5 0 0)', 0.4)).toBe('oklch(0.5 0 0)');
	});
});

describe('readChartColors', () => {
	it('reads the design tokens of the root element and converts each to rgb', () => {
		const root = document.documentElement;
		root.style.setProperty('--card', 'oklch(1 0 0)');
		root.style.setProperty('--foreground', 'oklch(0.12 0 0)');
		root.style.setProperty('--success', 'oklch(0.435 0.105 165.612)');
		root.style.setProperty('--destructive', 'oklch(0.47 0.2 27.518)');
		root.style.setProperty('--pair-peth', 'oklch(0.46 0.125 218)');
		root.style.setProperty('--not-in-prezone', 'oklch(0.55 0 0)');
		const probe = fakeProbe({
			'oklch(1 0 0)': [255, 255, 255, 255],
			'oklch(0.12 0 0)': [10, 10, 10, 255],
			'oklch(0.435 0.105 165.612)': [0, 110, 80, 255],
			'oklch(0.47 0.2 27.518)': [180, 20, 20, 255],
			'oklch(0.46 0.125 218)': [0, 110, 150, 255],
			'oklch(0.55 0 0)': [120, 120, 120, 255],
		});
		const colors = readChartColors(probe);
		expect(colors.surface).toBe('rgb(255, 255, 255)');
		expect(colors.ink).toBe('rgb(10, 10, 10)');
		expect(colors.up).toBe('rgb(0, 110, 80)');
		expect(colors.down).toBe('rgb(180, 20, 20)');
		expect(colors.pair.peth).toBe('rgb(0, 110, 150)');
		expect(colors.notInPrezone).toBe('rgb(120, 120, 120)');
	});
});
