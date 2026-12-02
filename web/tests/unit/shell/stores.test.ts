import { beforeEach, describe, expect, it } from 'vitest';
import { CHART_IDS, type ChartId } from '@/config/charts';
import { CHART_LEGEND_STORAGE_KEY, useChartLegendStore } from '@/stores/chart-legend';
import { useDeskStore } from '@/stores/desk';
import { hiddenAfterToggle, usePairFilter, visibleCount } from '@/stores/pair-filter';

beforeEach(() => {
	usePairFilter.getState().showAll();
	useDeskStore.setState({ open: true });
});

describe('pair filter store', () => {
	it('toggles one chart without mutating the previous list', () => {
		const before: readonly ChartId[] = [];
		const after = hiddenAfterToggle(before, 'peth');
		expect(after).toEqual(['peth']);
		expect(before).toEqual([]);
		expect(hiddenAfterToggle(after, 'peth')).toEqual([]);
	});

	it('mirrors hidden state for chips and desk, counts N of 6, shows all', () => {
		const state = usePairFilter.getState();
		expect(visibleCount(state.hidden)).toBe(CHART_IDS.length);
		state.toggle('peth');
		state.toggle('abtc');
		expect(usePairFilter.getState().hidden).toEqual(['peth', 'abtc']);
		expect(visibleCount(usePairFilter.getState().hidden)).toBe(4);
		usePairFilter.getState().showAll();
		expect(usePairFilter.getState().hidden).toEqual([]);
	});
});

describe('desk store', () => {
	it('opens, hides and toggles', () => {
		expect(useDeskStore.getState().open).toBe(true);
		useDeskStore.getState().hide();
		expect(useDeskStore.getState().open).toBe(false);
		useDeskStore.getState().toggle();
		expect(useDeskStore.getState().open).toBe(true);
	});
});

describe('chart legend store', () => {
	it('is hidden by default (user 2026-12-02), shows, hides, toggles and persists under its own key', () => {
		expect(useChartLegendStore.getInitialState().open).toBe(false);
		expect(CHART_LEGEND_STORAGE_KEY).toBe('oasus-chart-legend');
		useChartLegendStore.getState().show();
		expect(useChartLegendStore.getState().open).toBe(true);
		useChartLegendStore.getState().hide();
		expect(useChartLegendStore.getState().open).toBe(false);
		useChartLegendStore.getState().toggle();
		expect(useChartLegendStore.getState().open).toBe(true);
	});
});
