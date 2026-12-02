// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	ChartCredit,
	ChartLegend,
	LegendToggle,
} from '@/app/(dashboard)/chart/_components/chart-legend';
import { useChartLegendStore } from '@/stores/chart-legend';

afterEach(cleanup);
beforeEach(() => {
	useChartLegendStore.setState({ open: true });
});

describe('ChartLegend', () => {
	it('explains the lanes, every shape, colour, grey, the number, the pin and the origin line', () => {
		render(<ChartLegend chart="fxeth" />);
		const legend = screen.getByRole('list', { name: 'Marker legend' });
		const text = legend.textContent ?? '';
		expect(text).toContain('SST = Set Story record (System C)');
		expect(text).toContain('PIPE = Single Story pipeline row (System B)');
		expect(text).toContain('Candles stay clean; every record sits in the lanes below them');
		expect(text).toContain(
			'Cycle lane = TpPdL / MRnE / MRn+0 / MCEND / cMCE (dashed = TpPdL anchor, bold = MC end)',
		);
		expect(text).toContain('colour = chart identity (fxeth)');
		expect(text).toContain('grey = not in Prezone yet');
		expect(text).toContain('number = records on that bar');
		expect(text).toContain('pinned bar');
		expect(text).toContain('TpPdL origin of the active bar');
		expect(text).not.toContain('UTC');
	});

	it('explains the spread (D29)', () => {
		render(<ChartLegend chart="aeth" />);
		const text = screen.getByRole('list', { name: 'Marker legend' }).textContent ?? '';
		expect(text).toContain(
			"Spread = MT5 points of the bar's last minute (fx, amarkets); Polygon has none",
		);
	});

	it('renders nothing while hidden (the default) and the toggle says Show legend', () => {
		useChartLegendStore.setState({ open: false });
		render(
			<>
				<LegendToggle />
				<ChartLegend chart="peth" />
			</>,
		);
		expect(screen.queryByRole('region', { name: 'Chart legend' })).toBeNull();
		const toggle = screen.getByRole('button', { name: 'Legend' });
		expect(toggle.getAttribute('aria-pressed')).toBe('false');
		expect(toggle.getAttribute('title')).toBe('Show legend');
	});

	it('hides like the TelemetryDesk: X hides the panel, the toolbar toggle shows it again', () => {
		render(
			<>
				<LegendToggle />
				<ChartLegend chart="peth" />
			</>,
		);
		const toggle = screen.getByRole('button', { name: 'Legend' });
		expect(toggle.getAttribute('aria-pressed')).toBe('true');
		expect(screen.getByRole('region', { name: 'Chart legend' })).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Hide legend' }));
		expect(screen.queryByRole('region', { name: 'Chart legend' })).toBeNull();
		expect(screen.queryByRole('list', { name: 'Marker legend' })).toBeNull();
		expect(toggle.getAttribute('aria-pressed')).toBe('false');
		expect(toggle.getAttribute('title')).toBe('Show legend');
		fireEvent.click(toggle);
		expect(screen.getByRole('list', { name: 'Marker legend' })).toBeTruthy();
		expect(useChartLegendStore.getState().open).toBe(true);
	});
});

describe('ChartCredit', () => {
	it('credits TradingView with a link, also while the legend is hidden (Apache-2.0 attribution)', () => {
		useChartLegendStore.setState({ open: false });
		render(<ChartCredit />);
		expect(screen.getByText(/Charts by/).textContent).toBe(
			'Charts by TradingView Lightweight Charts',
		);
		const credit = screen.getByRole('link', { name: 'TradingView Lightweight Charts' });
		expect(credit.getAttribute('href')).toBe('https://www.tradingview.com/lightweight-charts/');
		expect(credit.getAttribute('rel')).toBe('noopener noreferrer');
	});
});
