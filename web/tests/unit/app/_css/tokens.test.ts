import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAIR_TINT_CLASS } from '@/components/pair-filter/pair-style';

/**
 * WCAG AA contrast floors for the design tokens (adapted from the reference tokens test).
 * Text pairs must reach 4.5:1. Status pills use `bg-<tone>/15 text-<tone>` on a card, so every
 * tone must reach 4.5:1 on its own /15 tint over --card and --background.
 */
const TOKENS_PATH = path.join(process.cwd(), 'src/app/_css/tokens.css');
const AA_FLOOR = 4.5;
const PILL_TINT_ALPHA = 0.15;
const TONES = ['success', 'warning', 'info', 'violet', 'destructive'] as const;
const PAIRS = ['peth', 'pbtc', 'fxeth', 'fxbtc', 'aeth', 'abtc'] as const;
/** Row tints: the 10 % and 15 % ends of the range used for pair-tinted and grey rows. */
const ROW_TINT_ALPHAS = [0.1, 0.15] as const;
/** Pair identity colours must stay apart: OKLab distance (x100) and hue gap (degrees). */
const MIN_DELTA_E = 8;
const MIN_HUE_GAP = 30;
const SEMANTIC_REFS = ['primary', 'success', 'destructive'] as const;
const TEXT_PAIRS = [
	['foreground', 'background'],
	['card-foreground', 'card'],
	['popover-foreground', 'popover'],
	['muted-foreground', 'background'],
	['muted-foreground', 'card'],
	['muted-foreground', 'muted'],
	['secondary-foreground', 'secondary'],
	// #shadowVoid badge = secondary-foreground on secondary (pair above); the marker pill is text-foreground on bg-card
	['foreground', 'card'],
	['primary-foreground', 'primary'],
	['sidebar-foreground', 'sidebar'],
	['sidebar-primary-foreground', 'sidebar-primary'],
	['foreground', 'recap'],
	['muted-foreground', 'recap'],
	['foreground', 'recap-head'],
	['muted-foreground', 'recap-head'],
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
		for (const surface of ['card', 'background', 'recap'] as const) {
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

const GLOBALS_PATH = path.join(process.cwd(), 'src/app/globals.css');

function deltaE(a: Oklch, b: Oklch): number {
	const lab = ({ l, c, h }: Oklch) => [
		l,
		c * Math.cos((h * Math.PI) / 180),
		c * Math.sin((h * Math.PI) / 180),
	];
	const [x, y] = [lab(a), lab(b)];
	return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

function hueGap(a: number, b: number): number {
	const d = Math.abs(a - b) % 360;
	return Math.min(d, 360 - d);
}

const oklchOf = (theme: Theme, name: string) => parseOklch(readToken(themeBlock(theme), name));

describe.each(['light', 'dark'] as const)('pair identity tokens (%s)', (theme) => {
	for (const alpha of ROW_TINT_ALPHAS) {
		it.each(PAIRS)(`ink on --pair-%s /${alpha * 100} row tint clears AA`, (pair) => {
			for (const surface of ['card', 'background'] as const) {
				const tint = composite(
					colour(theme, `pair-${pair}`),
					alpha,
					colour(theme, surface),
				);
				for (const ink of ['foreground', 'muted-foreground'] as const) {
					const ratio = contrast(colour(theme, ink), tint);
					expect(
						ratio,
						`--${ink} on pair-${pair}/${alpha * 100} over --${surface} (${theme}) is ${ratio.toFixed(2)}:1`,
					).toBeGreaterThanOrEqual(AA_FLOOR);
				}
			}
		});
	}

	it.each(PAIRS)('text-pair-%s on its /15 tint clears AA over card and background', (pair) => {
		const pairRgb = colour(theme, `pair-${pair}`);
		for (const surface of ['card', 'background'] as const) {
			const tint = composite(pairRgb, PILL_TINT_ALPHA, colour(theme, surface));
			const ratio = contrast(pairRgb, tint);
			expect(
				ratio,
				`pair-${pair} text on its /15 tint over --${surface} (${theme}) is ${ratio.toFixed(2)}:1`,
			).toBeGreaterThanOrEqual(AA_FLOOR);
		}
	});

	it('keeps the six pair colours apart from each other (delta-E)', () => {
		for (let i = 0; i < PAIRS.length; i += 1) {
			for (let j = i + 1; j < PAIRS.length; j += 1) {
				const dE = deltaE(
					oklchOf(theme, `pair-${PAIRS[i]}`),
					oklchOf(theme, `pair-${PAIRS[j]}`),
				);
				expect(
					dE,
					`${PAIRS[i]} vs ${PAIRS[j]} (${theme}) delta-E ${dE.toFixed(1)}`,
				).toBeGreaterThanOrEqual(MIN_DELTA_E);
			}
		}
	});

	it.each(SEMANTIC_REFS)(
		'keeps every pair colour apart from --%s (delta-E and hue gap)',
		(ref) => {
			const refColour = oklchOf(theme, ref);
			for (const pair of PAIRS) {
				const pairColour = oklchOf(theme, `pair-${pair}`);
				expect(
					deltaE(pairColour, refColour),
					`pair-${pair} vs ${ref} (${theme}) delta-E`,
				).toBeGreaterThanOrEqual(MIN_DELTA_E);
				expect(
					hueGap(pairColour.h, refColour.h),
					`pair-${pair} vs ${ref} (${theme}) hue gap`,
				).toBeGreaterThanOrEqual(MIN_HUE_GAP);
			}
		},
	);
});

describe.each(['light', 'dark'] as const)('not-in-prezone grey (%s)', (theme) => {
	it('is neutral (chroma 0)', () => {
		expect(oklchOf(theme, 'not-in-prezone').c).toBe(0);
	});

	for (const alpha of ROW_TINT_ALPHAS) {
		it(`ink on the /${alpha * 100} grey row clears AA over card and background`, () => {
			for (const surface of ['card', 'background'] as const) {
				const tint = composite(
					colour(theme, 'not-in-prezone'),
					alpha,
					colour(theme, surface),
				);
				for (const ink of ['foreground', 'muted-foreground'] as const) {
					const ratio = contrast(colour(theme, ink), tint);
					expect(
						ratio,
						`--${ink} on grey/${alpha * 100} over --${surface} (${theme}) is ${ratio.toFixed(2)}:1`,
					).toBeGreaterThanOrEqual(AA_FLOOR);
				}
			}
		});
	}
});

/** The alpha the app really paints (`bg-pair-x/NN`, `bg-not-in-prezone/NN`), read from the class strings. */
const tintAlphaOf = (className: string) => Number(className.split('/')[1]) / 100;
const PAINTED_PAIR_ALPHA = tintAlphaOf(PAIR_TINT_CLASS.peth);
const PAINTED_GREY_ALPHA = 0.06;

describe.each(['light', 'dark'] as const)('tone pills on tinted rows (%s)', (theme) => {
	it.each(TONES)(
		'text-%s pill (/15) on every painted pair and grey row tint clears AA',
		(tone) => {
			const toneRgb = colour(theme, tone);
			const rows = [
				...PAIRS.map((pair) => ({
					name: `pair-${pair}`,
					rgb: colour(theme, `pair-${pair}`),
					alpha: PAINTED_PAIR_ALPHA,
				})),
				{
					name: 'not-in-prezone',
					rgb: colour(theme, 'not-in-prezone'),
					alpha: PAINTED_GREY_ALPHA,
				},
			];
			for (const row of rows) {
				for (const surface of ['card', 'background'] as const) {
					const rowBg = composite(row.rgb, row.alpha, colour(theme, surface));
					const pillBg = composite(toneRgb, PILL_TINT_ALPHA, rowBg);
					const ratio = contrast(toneRgb, pillBg);
					expect(
						ratio,
						`text-${tone} pill on ${row.name}/${row.alpha * 100} over --${surface} (${theme}) is ${ratio.toFixed(2)}:1`,
					).toBeGreaterThanOrEqual(AA_FLOOR);
				}
			}
		},
	);
});

describe('Tailwind @theme map', () => {
	it('maps every pair token and the grey token to a color utility', () => {
		const globals = readFileSync(GLOBALS_PATH, 'utf8');
		for (const name of [...PAIRS.map((pair) => `pair-${pair}`), 'not-in-prezone']) {
			expect(globals).toContain(`--color-${name}: var(--${name});`);
		}
	});
});
