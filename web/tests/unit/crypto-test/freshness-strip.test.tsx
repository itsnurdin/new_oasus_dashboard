// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FreshnessStrip } from '@/components/data-freshness';
import { CHARTS, type ChartId } from '@/config/charts';
import { LIVE_ENGINE_PAUSED_NOTICE } from '@/config/live-engine';
import { freshnessOfCharts } from '@/lib/data-freshness';

afterEach(cleanup);

/** D52: freshness strip of the live page (/crypto-test). */
const NOW = Date.parse('2026-12-13T12:00:00Z'); // 2026-12-13 07:00 ET

function rowsFor(times: Partial<Record<ChartId, string>>) {
	return Object.fromEntries(
		CHARTS.map((chart) => [
			chart.id,
			times[chart.id] ? [{ time: times[chart.id] ?? null }] : [],
		]),
	) as Record<ChartId, { time: string | null }[]>;
}

function entries(times: Partial<Record<ChartId, string>>, now: number | null = NOW) {
	return freshnessOfCharts(rowsFor(times), 'newyork', now);
}

describe('FreshnessStrip', () => {
	it('lists one item per chart in the fixed chart order', () => {
		render(<FreshnessStrip entries={entries({})} paused />);
		const items = screen.getAllByRole('listitem');
		expect(items).toHaveLength(6);
		expect(items.map((item) => item.getAttribute('data-chart'))).toEqual(
			CHARTS.map((chart) => chart.id),
		);
	});

	it('shows the newest row on the ET clock, its age and a warning badge when stale', () => {
		render(<FreshnessStrip entries={entries({ fxeth: '2026-12-12 16:55:00' })} paused />);
		const item = screen.getByRole('listitem', {
			name: 'chart · fxeth · 2026-12-12 16:55 ET · stale · 14 h 5 min old',
		});
		expect(within(item).getByText('2026-12-12 16:55 ET')).toBeTruthy();
		expect(within(item).getByText('14 h 5 min ago')).toBeTruthy();
		const badge = within(item).getByText('stale');
		expect(badge.className).toContain('text-warning');
		expect(badge.className).toContain('bg-warning');
	});

	it('shows the engine-paused text once, as a status, when any chart is stale and the engine is paused', () => {
		render(<FreshnessStrip entries={entries({ fxeth: '2026-12-12 16:55:00' })} paused />);
		const notice = screen.getByRole('status');
		expect(notice.textContent).toContain(LIVE_ENGINE_PAUSED_NOTICE);
		expect(screen.getAllByText(LIVE_ENGINE_PAUSED_NOTICE, { exact: false })).toHaveLength(1);
	});

	it('uses a neutral text when stale but the engine is not paused', () => {
		render(
			<FreshnessStrip entries={entries({ fxeth: '2026-12-12 16:55:00' })} paused={false} />,
		);
		const notice = screen.getByRole('status');
		expect(notice.textContent).not.toContain('paused');
		expect(notice.textContent).toContain('No new row');
	});

	it('shows no notice and a success badge when every chart is fresh', () => {
		const fresh = Object.fromEntries(
			CHARTS.map((chart) => [chart.id, '2026-12-13 06:50:00']),
		) as Record<ChartId, string>;
		render(<FreshnessStrip entries={entries(fresh)} paused />);
		expect(screen.queryByRole('status')).toBeNull();
		expect(screen.getAllByText('fresh')).toHaveLength(6);
		expect(screen.getAllByText('fresh')[0]?.className).toContain('text-success');
	});

	it('shows the time but no age or badge before the clock is known (server render)', () => {
		render(<FreshnessStrip entries={entries({ peth: '2026-12-12 16:55:00' }, null)} paused />);
		const item = screen.getByRole('listitem', { name: 'chart · peth · 2026-12-12 16:55 ET' });
		expect(within(item).queryByText('stale')).toBeNull();
		expect(within(item).queryByText(/ago/)).toBeNull();
		expect(screen.queryByRole('status')).toBeNull();
	});

	it('says "no live row" for an empty chart and never hides the item', () => {
		render(<FreshnessStrip entries={entries({})} paused />);
		const item = screen.getByRole('listitem', { name: 'chart · abtc · no live row' });
		expect(within(item).getByText('no live row')).toBeTruthy();
	});

	it('marks an unreadable newest time instead of dropping it', () => {
		render(<FreshnessStrip entries={entries({ aeth: 'garbage' })} paused />);
		expect(
			screen.getByRole('listitem', { name: 'chart · aeth · newest row time unreadable' }),
		).toBeTruthy();
	});
});
