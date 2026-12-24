// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TspKpiStrip } from '@/app/(dashboard)/tsp-log/_components/tsp-kpis';
import type { TspLogKpis } from '@/app/(dashboard)/tsp-log/_lib/tsp-log-view';

afterEach(cleanup);

const KPIS: TspLogKpis = {
	filtered: false,
	shown: 33,
	total: 33,
	windows: 2,
	openAtDayEnd: 1,
	ispWindows: 0,
	hasIspWindows: false,
	ispOpenAtDayEnd: 0,
	totalPipsCentis: 3320,
	ispPipsCentis: null,
	brokerPipsCentis: null,
	invertedActions: 0,
	overlapAnomalies: 0,
	unjoinedOrders: 0,
	orderAnomalies: 0,
	days: 1,
	transactionCount: 455,
	outsideWindows: 422,
	unparsedClockRows: 0,
	last: { time: '04:48', chart: 'pbtc', ref: 'pbtc · ref' },
};

describe('TspKpiStrip', () => {
	it('keeps the outside-windows count readable: the sub-line wraps instead of being cut', () => {
		const { container } = render(<TspKpiStrip kpis={KPIS} />);
		const sub = screen.getByText(/422 of 455 transactions outside tSP windows/);
		expect(sub.className).not.toContain('truncate');
		expect(sub.className).toContain('whitespace-normal');
		// D22: the tiles stay left aligned.
		for (const tile of container.querySelectorAll('[data-slot="kpi-tile"]')) {
			expect(tile.className).toContain('items-start');
			expect(tile.className).toContain('text-left');
		}
	});

	it('names the transactions with an unparseable clock when there are some', () => {
		render(<TspKpiStrip kpis={{ ...KPIS, unparsedClockRows: 3 }} />);
		expect(screen.getByText(/3 with an unparseable clock/)).toBeTruthy();
	});

	it('does not mention them when there are none', () => {
		render(<TspKpiStrip kpis={KPIS} />);
		expect(screen.queryByText(/unparseable/)).toBeNull();
	});
});

describe('TspKpiStrip with iSP windows', () => {
	const ISP: TspLogKpis = {
		...KPIS,
		ispWindows: 1,
		hasIspWindows: true,
		ispPipsCentis: 730,
		brokerPipsCentis: 530,
		invertedActions: 4,
		overlapAnomalies: 2,
		unjoinedOrders: 1,
		orderAnomalies: 0,
	};

	it('adds an iSP windows tile with the inverted actions, the inverted pips (D75) and the flags', () => {
		render(<TspKpiStrip kpis={ISP} />);
		expect(screen.getByText('iSP windows')).toBeTruthy();
		expect(
			screen.getByText(
				/4 inverted actions, iSP pips 7\.30, 2 overlap anomalies, 1 order records not joined/,
			),
		).toBeTruthy();
		expect(screen.getByText(/422 of 455 transactions outside tSP\/iSP windows/)).toBeTruthy();
	});

	it('keeps the iSP pips out of the Total pips tile (tSP rows only)', () => {
		render(<TspKpiStrip kpis={ISP} />);
		expect(screen.getByText('33.20')).toBeTruthy();
		expect(screen.queryByText('7.30')).toBeNull();
	});
});
