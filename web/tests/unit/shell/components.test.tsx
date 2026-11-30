// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TelemetryDesk } from '@/components/layout/desk/telemetry-desk';
import { TradingRangeFilter } from '@/components/layout/range-filter';
import { TopBar } from '@/components/layout/top-bar';
import { LegendChips } from '@/components/pair-filter/legend-chips';
import { summarizePairs } from '@/lib/desk-summary';
import { useDeskStore } from '@/stores/desk';
import { usePairFilter } from '@/stores/pair-filter';

let pathname = '/set-story';
let search = '';
vi.mock('next/navigation', () => ({
	usePathname: () => pathname,
	useSearchParams: () => new URLSearchParams(search),
}));
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'system', setTheme: () => {} }) }));
vi.mock('@/components/layout/header/account-menu', () => ({ AccountMenu: () => null }));

beforeEach(() => {
	pathname = '/set-story';
	search = '';
	usePairFilter.getState().showAll();
	useDeskStore.setState({ open: true });
});
afterEach(cleanup);

const FEATURES = { winners: true } as const;

describe('TopBar', () => {
	it('carries the trading-day range of the URL to the pages that share it', () => {
		search = 'start=2026-09-24&end=2026-09-25&zone=Zone+1';
		render(<TopBar features={FEATURES} appName="OASUS" showAccount={false} />);
		const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
		const range = '?start=2026-09-24&end=2026-09-25';
		expect(nav.getByRole('link', { name: 'Set Story' }).getAttribute('href')).toBe(
			`/set-story${range}`,
		);
		expect(nav.getByRole('link', { name: 'Single Story' }).getAttribute('href')).toBe(
			`/single-story/peth${range}`,
		);
		expect(nav.getByRole('link', { name: 'TSP Log' }).getAttribute('href')).toBe(
			`/tsp-log${range}`,
		);
		expect(nav.getByRole('link', { name: 'Setting' }).getAttribute('href')).toBe('/setting');
	});

	it('leaves the links plain when the URL holds no valid range', () => {
		search = 'start=nope&end=2026-13-99';
		render(<TopBar features={FEATURES} appName="OASUS" showAccount={false} />);
		const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
		expect(nav.getByRole('link', { name: 'Set Story' }).getAttribute('href')).toBe(
			'/set-story',
		);
	});

	it('is one banner with a semantic nav of five links, no tablist', () => {
		const { container } = render(
			<TopBar features={FEATURES} appName="OASUS" showAccount={false} />,
		);
		expect(container.querySelectorAll('header')).toHaveLength(1);
		const nav = screen.getByRole('navigation', { name: 'Primary' });
		expect(
			within(nav)
				.getAllByRole('link')
				.map((link) => link.textContent),
		).toEqual(['Set Story', 'Single Story', 'TSP Log', 'Chart', 'Setting']);
		expect(screen.queryByRole('tablist')).toBeNull();
		expect(
			within(nav).getByRole('link', { name: 'Set Story' }).getAttribute('aria-current'),
		).toBe('page');
		expect(
			within(nav).getByRole('link', { name: 'Chart' }).getAttribute('aria-current'),
		).toBeNull();
	});

	it('publishes its height as --app-header-h so sticky column headers sit below it', () => {
		const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
		Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
			configurable: true,
			get: () => 88,
		});
		try {
			render(<TopBar features={FEATURES} appName="OASUS" showAccount={false} />);
			expect(document.documentElement.style.getPropertyValue('--app-header-h')).toBe('88px');
		} finally {
			if (original) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', original);
		}
	});

	it('has no live badge, no UTC clock and no sidebar toggle', () => {
		render(<TopBar features={FEATURES} appName="OASUS" showAccount={false} />);
		expect(screen.queryByText('UTC')).toBeNull();
		expect(screen.queryByText(/live/i)).toBeNull();
		expect(screen.queryByRole('button', { name: /sidebar/i })).toBeNull();
	});

	it('toggles the TelemetryDesk from the top bar', () => {
		render(<TopBar features={FEATURES} appName="OASUS" showAccount={false} />);
		const toggle = screen.getByRole('button', { name: /TelemetryDesk/ });
		expect(toggle.getAttribute('aria-pressed')).toBe('true');
		fireEvent.click(toggle);
		expect(useDeskStore.getState().open).toBe(false);
		expect(toggle.getAttribute('aria-pressed')).toBe('false');
	});
});

describe('LegendChips', () => {
	it('renders six toggle buttons with aria-pressed and an N of 6 indicator', () => {
		render(<LegendChips />);
		const chips = screen.getAllByRole('button', { pressed: true });
		expect(chips.map((chip) => chip.textContent)).toEqual([
			'peth',
			'pbtc',
			'fxeth',
			'fxbtc',
			'aeth',
			'abtc',
		]);
		expect(screen.getByText('6 of 6 charts')).toBeTruthy();
		expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
	});

	it('hides a chart, then Show all restores every chart', () => {
		render(<LegendChips />);
		fireEvent.click(screen.getByRole('button', { name: /peth/ }));
		expect(usePairFilter.getState().hidden).toEqual(['peth']);
		expect(screen.getByText('5 of 6 charts')).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
		expect(usePairFilter.getState().hidden).toEqual([]);
	});
});

describe('TelemetryDesk', () => {
	const summaries = summarizePairs([]);

	it('shows six pair cards that mirror the shared filter and have no nested interactive elements', () => {
		render(<TelemetryDesk summaries={summaries} activity={[]} loading={false} />);
		const aside = screen.getByRole('complementary', { name: 'TelemetryDesk' });
		const toggles = within(aside).getAllByRole('button', { pressed: true });
		expect(toggles).toHaveLength(6);
		for (const toggle of toggles) {
			expect(toggle.querySelector('a, button, input, select, textarea')).toBeNull();
		}
		fireEvent.click(toggles[0]);
		expect(usePairFilter.getState().hidden).toEqual(['peth']);
		expect(within(aside).getAllByRole('button', { pressed: false })).toHaveLength(1);
		expect(
			within(aside)
				.getAllByRole('link', { name: /Chart/ })
				.map((link) => link.getAttribute('href')),
		).toEqual([
			'/single-story/peth',
			'/single-story/pbtc',
			'/single-story/fxeth',
			'/single-story/fxbtc',
			'/single-story/aeth',
			'/single-story/abtc',
		]);
	});

	it('filters the cards by text and hides itself from the panel button', () => {
		render(<TelemetryDesk summaries={summaries} activity={[]} loading={false} />);
		fireEvent.change(screen.getByRole('searchbox', { name: /Filter pairs/ }), {
			target: { value: 'btc' },
		});
		expect(screen.getAllByRole('link', { name: /Chart/ })).toHaveLength(3);
		fireEvent.click(screen.getByRole('button', { name: 'Hide TelemetryDesk' }));
		expect(useDeskStore.getState().open).toBe(false);
	});

	it('renders one latest-activity row per pair with its context', () => {
		render(
			<TelemetryDesk
				summaries={summaries}
				activity={[
					{
						id: 'peth',
						status: '#tSP-1',
						storyAction: '#Set=1',
						context: 'peth · 7-8 Sep · 2026-09-08 02:55 ET',
					},
				]}
				loading={false}
			/>,
		);
		const row = screen.getByText('#Set=1').closest('li');
		expect(row?.getAttribute('title')).toBe('peth · 7-8 Sep · 2026-09-08 02:55 ET');
		expect(row?.textContent).toContain('#tSP-1');
	});
});

describe('TradingRangeFilter', () => {
	const bounds = { min: '2026-09-01', max: '2026-09-30' };

	it('labels both dates, shows the range label and edge-disables Prev', () => {
		const onChange = vi.fn();
		render(
			<TradingRangeFilter
				range={{ start: '2026-09-01', end: '2026-09-01' }}
				bounds={bounds}
				onChange={onChange}
			/>,
		);
		expect(screen.getByLabelText('Start day')).toBeTruthy();
		expect(screen.getByLabelText('End day')).toBeTruthy();
		expect(screen.getByText('31 Aug-1 Sep')).toBeTruthy();
		expect(
			screen.getByRole('button', { name: 'Previous range' }).hasAttribute('disabled'),
		).toBe(true);
		fireEvent.click(screen.getByRole('button', { name: 'Next range' }));
		expect(onChange).toHaveBeenCalledWith({ start: '2026-09-02', end: '2026-09-02' });
		fireEvent.click(screen.getByRole('button', { name: 'Full Month' }));
		expect(onChange).toHaveBeenLastCalledWith({ start: '2026-09-01', end: '2026-09-30' });
	});

	it('server-renders the controls disabled even when bounds are already cached (no hydration mismatch)', () => {
		const html = renderToString(
			<TradingRangeFilter
				range={{ start: '2026-09-05', end: '2026-09-05' }}
				bounds={bounds}
				onChange={() => {}}
			/>,
		);
		const disabled = html.match(/ disabled=""/g) ?? [];
		// Prev, Next, both date inputs and Full Month are disabled in the server HTML.
		expect(disabled.length).toBe(5);
	});
});
