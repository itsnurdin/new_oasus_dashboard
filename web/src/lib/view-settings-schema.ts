import { z } from 'zod';
import { CHART_IDS, type ChartId } from '@/config/charts';

/**
 * Schema of the view preferences kept in localStorage. Stored JSON is never trusted: every field
 * is validated on its own and falls back to its default, so one bad field never resets the rest.
 */
export type Density = 'comfortable' | 'compact';
export type DefaultMode = 'chart' | 'merge';
export type DefaultLayout = 'table' | 'cards';
/** `null` = the fixed token colour of tokens.css. */
export type PairColors = Readonly<Record<ChartId, string | null>>;

export interface ViewSettingsValues {
	readonly density: Density;
	/** Open every chart group by default (and again when the date range changes). */
	readonly autoExpand: boolean;
	/** Tint pipeline rows of a chart that is not in Prezone yet grey. Rows stay listed and tagged either way. */
	readonly greyNotInPrezone: boolean;
	readonly defaultMode: DefaultMode;
	readonly defaultLayout: DefaultLayout;
	readonly pairColors: PairColors;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value: unknown): value is string {
	return typeof value === 'string' && HEX.test(value);
}

/** Picker start value for each pair (sRGB approximation of the light-theme token). */
export const DEFAULT_PAIR_HEX: Readonly<Record<ChartId, string>> = {
	peth: '#006686',
	pbtc: '#8e1c5d',
	fxeth: '#2447a3',
	fxbtc: '#76308f',
	aeth: '#4c5f00',
	abtc: '#6c5100',
};

export const NO_PAIR_COLORS: PairColors = {
	peth: null,
	pbtc: null,
	fxeth: null,
	fxbtc: null,
	aeth: null,
	abtc: null,
};

export const VIEW_SETTINGS_DEFAULTS: ViewSettingsValues = {
	density: 'comfortable',
	autoExpand: true,
	greyNotInPrezone: true,
	defaultMode: 'chart',
	defaultLayout: 'table',
	pairColors: NO_PAIR_COLORS,
};

const densitySchema = z.enum(['comfortable', 'compact']);
const modeSchema = z.enum(['chart', 'merge']);
const layoutSchema = z.enum(['table', 'cards']);
const flagSchema = z.boolean();

function pick<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
	const parsed = schema.safeParse(value);
	return parsed.success ? parsed.data : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizePairColors(raw: unknown): PairColors {
	const source = isRecord(raw) ? raw : {};
	const entries = CHART_IDS.map((id) => {
		const value = source[id];
		return [id, isHexColor(value) ? value.toLowerCase() : null] as const;
	});
	return Object.fromEntries(entries) as PairColors;
}

/** Validates unknown stored data into a complete, safe settings object (never throws). */
export function sanitizeViewSettings(raw: unknown): ViewSettingsValues {
	const source = isRecord(raw) ? raw : {};
	const d = VIEW_SETTINGS_DEFAULTS;
	return {
		density: pick(densitySchema, source.density, d.density),
		autoExpand: pick(flagSchema, source.autoExpand, d.autoExpand),
		greyNotInPrezone: pick(flagSchema, source.greyNotInPrezone, d.greyNotInPrezone),
		defaultMode: pick(modeSchema, source.defaultMode, d.defaultMode),
		defaultLayout: pick(layoutSchema, source.defaultLayout, d.defaultLayout),
		pairColors: sanitizePairColors(source.pairColors),
	};
}

/** CSS variables for the custom pair colours only (`--pair-<chart>: #rrggbb`). */
export function pairColorVars(colors: PairColors): Readonly<Record<string, string>> {
	const entries = CHART_IDS.flatMap((id) => {
		const value = colors[id];
		return isHexColor(value) ? [[`--pair-${id}`, value] as const] : [];
	});
	return Object.fromEntries(entries);
}

/** Applies custom pair colours to `root` and removes the variables of pairs back on the token default. */
export function applyPairColors(root: HTMLElement, colors: PairColors): void {
	const vars = pairColorVars(colors);
	for (const id of CHART_IDS) {
		const name = `--pair-${id}`;
		const value = vars[name];
		if (value === undefined) root.style.removeProperty(name);
		else root.style.setProperty(name, value);
	}
}
