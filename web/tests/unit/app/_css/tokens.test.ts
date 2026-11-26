import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * WCAG AA contrast floors for the design tokens (adapted from the reference tokens test).
 * Text pairs must reach 4.5:1. Status pills use `bg-<tone>/15 text-<tone>` on a card, so every
 * tone must reach 4.5:1 on its own /15 tint over --card and --background.
 */
const TOKENS_PATH = path.join(process.cwd(), 'src/app/_css/tokens.css');
const AA_FLOOR = 4.5;
const PILL_TINT_ALPHA = 0.15;
const TONES = ['success', 'warning', 'info', 'violet', 'destructive'] as const;
const TEXT_PAIRS = [
	['foreground', 'background'],
	['card-foreground', 'card'],
	['popover-foreground', 'popover'],
	['muted-foreground', 'background'],
	['muted-foreground', 'card'],
	['muted-foreground', 'muted'],
	['secondary-foreground', 'secondary'],
	['primary-foreground', 'primary'],
	['sidebar-foreground', 'sidebar'],
	['sidebar-primary-foreground', 'sidebar-primary'],
] as const;

type Rgb = { r: number; g: number; b: number };
type Oklch = { l: number; c: number; h: number };
type Theme = 'light' | 'dark';

const css = readFileSync(TOKENS_PATH, 'utf8');

function themeBlock(theme: Theme): string {
	const start = theme === 'light' ? css.indexOf(':root {') : css.indexOf('.dark {');
	return css.slice(start, css.indexOf('}', start));
}

function readToken(block: string, name: string): string {
	const prefix = `--${name}:`;
	const line = block
		.split('\n')
		.map((entry) => entry.trim())
		.find((entry) => entry.startsWith(prefix));
	if (!line) throw new Error(`token ${prefix} not found`);
	return line.slice(prefix.length).split(';')[0].trim();
}

function parseOklch(value: string): Oklch {
	const match = value.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/);
	if (!match) throw new Error(`token value is not a plain oklch() triple: ${value}`);
	return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) };
}

function toRgb({ l, c, h }: Oklch): Rgb {
	const rad = (h * Math.PI) / 180;
	const a = c * Math.cos(rad);
	const b = c * Math.sin(rad);
	const lc = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const mc = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const sc = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const linear = [
		4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
		-1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
		-0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
	];
	const [r, g, bl] = linear.map((v) => {
		const encoded = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
		return Math.min(1, Math.max(0, encoded)) * 255;
	});
	return { r, g, b: bl };
}

const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function luminance({ r, g, b }: Rgb): number {
	return 0.2126 * decode(r / 255) + 0.7152 * decode(g / 255) + 0.0722 * decode(b / 255);
}

function contrast(a: Rgb, b: Rgb): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

function composite(fg: Rgb, alpha: number, bg: Rgb): Rgb {
	return {
		r: fg.r * alpha + bg.r * (1 - alpha),
		g: fg.g * alpha + bg.g * (1 - alpha),
		b: fg.b * alpha + bg.b * (1 - alpha),
	};
}

const colour = (theme: Theme, name: string) =>
	toRgb(parseOklch(readToken(themeBlock(theme), name)));

describe.each(['light', 'dark'] as const)('text contrast (%s)', (theme) => {
	it.each(TEXT_PAIRS)('--%s on --%s clears AA', (fg, bg) => {
		const ratio = contrast(colour(theme, fg), colour(theme, bg));
		expect(
			ratio,
			`--${fg} on --${bg} (${theme}) is ${ratio.toFixed(2)}:1, below ${AA_FLOOR}:1. Adjust tokens.css.`,
		).toBeGreaterThanOrEqual(AA_FLOOR);
	});
});

describe.each(['light', 'dark'] as const)('status pill tones (%s)', (theme) => {
	it.each(TONES)('text-%s on its /15 tint clears AA over card and background', (tone) => {
		const toneRgb = colour(theme, tone);
		for (const surface of ['card', 'background'] as const) {
			const tint = composite(toneRgb, PILL_TINT_ALPHA, colour(theme, surface));
			const ratio = contrast(toneRgb, tint);
			expect(
				ratio,
				`text-${tone} on bg-${tone}/15 over --${surface} (${theme}) is ${ratio.toFixed(2)}:1. Adjust --${tone}.`,
			).toBeGreaterThanOrEqual(AA_FLOOR);
		}
	});
});

describe('token sheet', () => {
	it('defines the same token names in both themes', () => {
		const names = (theme: Theme) =>
			themeBlock(theme)
				.split('\n')
				.map((line) => line.trim().match(/^(--[\w-]+):/)?.[1])
				.filter((name): name is string => Boolean(name))
				.filter((name) => name !== '--radius')
				.sort();
		expect(names('dark')).toEqual(names('light'));
	});
});
