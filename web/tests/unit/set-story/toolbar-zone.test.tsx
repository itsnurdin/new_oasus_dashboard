// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SstToolbar } from '@/app/(dashboard)/set-story/_components/toolbar';

afterEach(cleanup);

function toolbar(datasetZone?: string) {
	const noop = vi.fn();
	render(
		<SstToolbar
			q=""
			datasetZone={datasetZone}
			zone={null}
			withStatus={false}
			mode="chart"
			layout="table"
			dir="asc"
			compact={false}
			allOpen
			onSearch={noop}
			onZone={noop}
			onWithStatus={noop}
			onMode={noop}
			onLayout={noop}
			onDir={noop}
			onCompact={noop}
			onToggleAll={noop}
		/>,
	);
}

describe('toolbar detection-zone pills follow the dataset zone', () => {
	it('names the pills "Detection zone" / "All zones" (told apart from the global Zone dropdown)', () => {
		toolbar();
		expect(screen.getByText('Detection zone')).toBeTruthy();
		expect(screen.getByRole('button', { name: 'All zones' })).toBeTruthy();
	});

	it('Zone 1 (default): pill titles carry the Zone 1 ranges', () => {
		toolbar();
		expect(screen.getByRole('button', { name: 'Prezone' }).getAttribute('title')).toBe(
			// D-56: the texts name the three phases of the zone.
			'Prezone 17:00-00:59, Postzone 01:00-16:59 (real execute 01:00-11:00, extra time 11:01-16:59)',
		);
	});

	it('Zone 2: pill titles carry the Zone 2 ranges', () => {
		toolbar('Zone 2');
		for (const name of ['All zones', 'Prezone', 'Postzone']) {
			expect(screen.getByRole('button', { name }).getAttribute('title')).toBe(
				'Prezone 23:00-06:59, Postzone 07:00-22:59 (real execute 07:00-17:00, extra time 17:01-22:59)',
			);
		}
	});

	it('an unconfigured zone: pill titles say the window is not configured (never the Zone 1 ranges)', () => {
		toolbar('Zone 5');
		for (const name of ['All zones', 'Prezone', 'Postzone']) {
			const title = screen.getByRole('button', { name }).getAttribute('title') ?? '';
			expect(title).toContain('window for this zone is not configured');
			expect(title).not.toContain('17:00-00:59');
		}
	});
});
