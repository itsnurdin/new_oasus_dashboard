// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { CHART_IDS } from '@/config/charts';
import {
	applyPairColors,
	DEFAULT_PAIR_HEX,
	isHexColor,
	pairColorVars,
	sanitizeViewSettings,
	VIEW_SETTINGS_DEFAULTS,
} from '@/lib/view-settings-schema';
import { useViewSettings, VIEW_SETTINGS_STORAGE_KEY } from '@/stores/view-settings';

describe('isHexColor', () => {
	it('accepts #rrggbb only', () => {
		expect(isHexColor('#a1B2c3')).toBe(true);
		expect(isHexColor('#abc')).toBe(false);
		expect(isHexColor('red')).toBe(false);
		expect(isHexColor('#12345g')).toBe(false);
		expect(isHexColor('#123456; background:url(x)')).toBe(false);
		expect(isHexColor(42)).toBe(false);
		expect(isHexColor(null)).toBe(false);
	});
});

describe('sanitizeViewSettings', () => {
	it('returns defaults for non-objects', () => {
		for (const raw of [null, undefined, 'x', 7, [], true]) {
			expect(sanitizeViewSettings(raw)).toEqual(VIEW_SETTINGS_DEFAULTS);
		}
	});

	it('keeps valid fields and falls back per field', () => {
		const out = sanitizeViewSettings({
			density: 'compact',
			autoExpand: 'yes',
			greyNotInPrezone: false,
			defaultMode: 'merge',
			defaultLayout: 'grid',
			unknown: 1,
		});
		expect(out.density).toBe('compact');
		expect(out.autoExpand).toBe(VIEW_SETTINGS_DEFAULTS.autoExpand);
		expect(out.greyNotInPrezone).toBe(false);
		expect(out.defaultMode).toBe('merge');
		expect(out.defaultLayout).toBe(VIEW_SETTINGS_DEFAULTS.defaultLayout);
		expect('unknown' in out).toBe(false);
	});

	it('normalises pair colours, drops invalid and unknown ones', () => {
		const out = sanitizeViewSettings({
			pairColors: { peth: '#AABBCC', pbtc: 'javascript:1', fxeth: '#abc', nope: '#112233' },
		});
		expect(out.pairColors.peth).toBe('#aabbcc');
		expect(out.pairColors.pbtc).toBeNull();
		expect(out.pairColors.fxeth).toBeNull();
		expect(Object.keys(out.pairColors).sort()).toEqual([...CHART_IDS].sort());
	});

	it('does not mutate its input', () => {
		const raw = Object.freeze({
			density: 'compact',
			pairColors: Object.freeze({ peth: '#ffffff' }),
		});
		expect(() => sanitizeViewSettings(raw)).not.toThrow();
	});
});

describe('pairColorVars', () => {
	it('emits only custom colours as CSS variables', () => {
		const vars = pairColorVars({
			...VIEW_SETTINGS_DEFAULTS.pairColors,
			peth: '#112233',
			abtc: '#445566',
		});
		expect(vars).toEqual({ '--pair-peth': '#112233', '--pair-abtc': '#445566' });
	});

	it('has a default hex per chart for the picker', () => {
		for (const id of CHART_IDS) expect(isHexColor(DEFAULT_PAIR_HEX[id])).toBe(true);
	});
});

describe('view settings store', () => {
	beforeEach(() => {
		window.localStorage.clear();
		useViewSettings.getState().reset();
	});

	it('starts with the defaults', () => {
		const { density, autoExpand, greyNotInPrezone, defaultMode, defaultLayout, pairColors } =
			useViewSettings.getState();
		expect({
			density,
			autoExpand,
			greyNotInPrezone,
			defaultMode,
			defaultLayout,
			pairColors,
		}).toEqual(VIEW_SETTINGS_DEFAULTS);
	});

	it('sets a pair colour only when valid and resets it', () => {
		const { setPairColor, resetPairColors } = useViewSettings.getState();
		setPairColor('peth', '#00ff00');
		expect(useViewSettings.getState().pairColors.peth).toBe('#00ff00');
		setPairColor('peth', 'not-a-colour');
		expect(useViewSettings.getState().pairColors.peth).toBe('#00ff00');
		resetPairColors();
		expect(useViewSettings.getState().pairColors.peth).toBeNull();
	});

	it('persists and rehydrates through validation', async () => {
		useViewSettings.getState().set({ density: 'compact', greyNotInPrezone: false });
		const stored = window.localStorage.getItem(VIEW_SETTINGS_STORAGE_KEY);
		expect(stored).toContain('compact');
		useViewSettings.getState().reset();
		await useViewSettings.persist.rehydrate();
		// reset() wrote the defaults back, so storage holds the defaults again.
		expect(useViewSettings.getState().density).toBe('comfortable');
	});

	it('survives hostile stored JSON', async () => {
		window.localStorage.setItem(
			VIEW_SETTINGS_STORAGE_KEY,
			JSON.stringify({
				state: {
					density: 'huge',
					pairColors: { peth: '<script>' },
					greyNotInPrezone: false,
				},
				version: 1,
			}),
		);
		await useViewSettings.persist.rehydrate();
		const state = useViewSettings.getState();
		expect(state.density).toBe('comfortable');
		expect(state.greyNotInPrezone).toBe(false);
		expect(state.pairColors.peth).toBeNull();
	});

	it('survives unparseable stored JSON', async () => {
		window.localStorage.setItem(VIEW_SETTINGS_STORAGE_KEY, '{not json');
		await useViewSettings.persist.rehydrate();
		expect(useViewSettings.getState().defaultMode).toBe('chart');
	});
});

describe('applyPairColors', () => {
	it('sets custom variables and removes the ones back on default', () => {
		const root = document.createElement('div');
		applyPairColors(root, { ...VIEW_SETTINGS_DEFAULTS.pairColors, peth: '#123456' });
		expect(root.style.getPropertyValue('--pair-peth')).toBe('#123456');
		expect(root.style.getPropertyValue('--pair-pbtc')).toBe('');
		applyPairColors(root, VIEW_SETTINGS_DEFAULTS.pairColors);
		expect(root.style.getPropertyValue('--pair-peth')).toBe('');
	});
});
