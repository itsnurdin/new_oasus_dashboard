// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusHeader } from '@/app/(dashboard)/single-story/_components/status-header';
import { dayStatusesOf } from '@/app/(dashboard)/single-story/_lib/status-header';
import { TOKEN_ROLE_CLASS } from '@/components/token-pill';

/** D57: the status header replaces the "Trading day result" title; the pill is the TokenPill of `#Set=N`. */
afterEach(cleanup);

const row = (time: string, action = '') => ({
	id: time,
	cells: { time, action, crossnum: '', EntryType: '', ExitType: '', AQGTAtype: '' },
});

const statuses = (days: string[]) =>
	dayStatusesOf({
		chart: 'peth',
		days,
		rows: [row('2026-09-08 10:15:00', 'RMS'), row('2026-09-08 16:40:00')],
		live: undefined,
	});

describe('StatusHeader', () => {
	it('shows the newest day: pill, latest detection, latest HLOC, with chart + day context', () => {
		const { container } = render(
			<StatusHeader chart="peth" statuses={statuses(['2026-09-08'])} />,
		);
		const section = container.querySelector('[data-slot="single-story-status"]') as HTMLElement;
		expect(section.getAttribute('aria-label')).toBe('Single Story status of peth, times ET');
		const line = container.querySelector('[data-slot="status-day"]') as HTMLElement;
		// The line is no live region: only a hidden span announces chart, day and state (no changing data age).
		expect(line.getAttribute('role')).toBeNull();
		expect(line.getAttribute('aria-label')).toBeNull();
		const region = line.querySelector('[data-slot="status-live"]') as HTMLElement;
		expect(region.getAttribute('role')).toBe('status');
		expect(region.textContent).toBe('peth 7-8 Sep historical');
		expect(region.className).toContain('sr-only');
		expect(line.getAttribute('data-state')).toBe('historical');
		expect(line.getAttribute('title')).toContain('peth · 7-8 Sep (2026-09-08) · historical');
		expect(line.textContent).toContain('7-8 Sep');
		expect(line.querySelector('[data-slot="status-detection"]')?.textContent).toBe(
			'Latest detection 10:15 ET',
		);
		expect(line.querySelector('[data-slot="status-hloc"]')?.textContent).toBe(
			'Latest row 16:40 ET',
		);
		expect(screen.queryByText('Trading day result')).toBeNull();
	});

	it('the state pill is the #Set=N TokenPill shape, tinted by the state tone, text verbatim', () => {
		const { container } = render(
			<StatusHeader chart="peth" statuses={statuses(['2026-09-08'])} />,
		);
		const pill = container.querySelector('[data-slot="token-pill"]') as HTMLElement;
		expect(pill.textContent).toBe('historical');
		expect(pill.getAttribute('data-tone')).toBe('muted');
		expect(pill.className).toContain('rounded-control');
		expect(pill.className).toContain('font-mono');
		expect(pill.className).toContain('bg-muted');
		expect(pill.className).not.toContain(TOKEN_ROLE_CLASS.set);
		expect(pill.className).not.toMatch(/uppercase|capitalize|dark:/);
	});

	it('several days: the newest is the status line, the older ones sit in a closed list', () => {
		const { container } = render(
			<StatusHeader chart="peth" statuses={statuses(['2026-09-07', '2026-09-08'])} />,
		);
		const lines = container.querySelectorAll('[data-slot="status-day"]');
		expect(lines).toHaveLength(2);
		expect(lines[0]?.getAttribute('data-day')).toBe('2026-09-08');
		const older = container.querySelector('[data-slot="status-older"]') as HTMLDetailsElement;
		expect(older.hasAttribute('open')).toBe(false);
		expect(older.querySelector('summary')?.textContent).toBe('1 earlier trading day');
		expect(older.querySelector('[data-day="2026-09-07"]')?.getAttribute('role')).toBeNull();
		expect(older.querySelector('[data-slot="status-live"]')).toBeNull();
		expect(older.querySelector('[data-day="2026-09-07"]')?.textContent).toContain(
			'Latest detection none',
		);
	});

	it('an open live day: the live region holds no data age, the visible reason does', () => {
		const [status] = dayStatusesOf({
			chart: 'peth',
			days: ['2026-12-15'],
			rows: [],
			live: {
				servingEnabled: true,
				horizonTd: '2026-11-30',
				asOfEt: '2026-12-14T21:06:00-05:00',
				days: [
					{
						tradingDay: '2026-12-15',
						runStatus: 'loading',
						isFinal: false,
						rowsServed: 0,
						rowsProvisional: 0,
						rowsWithdrawn: 0,
						lastCycleAtEt: '2026-12-14T21:05:31-05:00',
						lastClosedMinuteEt: '2026-12-14T21:04:00-05:00',
						coverageComplete: null,
						coverage: [],
						dataAgeSeconds: 29,
						outcome: null,
						charts: [
							{
								chart: 'peth',
								pair: 'poly-ethusd',
								state: 'ok',
								reason: null,
								lastBarEt: '2026-12-14T21:04:00-05:00',
								srAddedBelow: 0,
								srAddedAbove: 0,
							},
						],
						alerts: [],
					},
				],
			},
		});
		if (!status) throw new Error('no status');
		const { container } = render(<StatusHeader chart="peth" statuses={[status]} />);
		const line = container.querySelector('[data-slot="status-day"]') as HTMLElement;
		expect(line.textContent).toContain('data age');
		expect(line.querySelector('[data-slot="status-live"]')?.textContent).toBe(
			'peth 14-15 Dec running',
		);
		expect(line.querySelector('[data-slot="status-hloc"]')?.textContent).toBe(
			'Latest HLOC 21:04 ET',
		);
	});

	it('renders its children (the 17:00 ET rule) below the status', () => {
		const { container } = render(
			<StatusHeader chart="peth" statuses={statuses(['2026-09-08'])}>
				<p data-slot="child">rule</p>
			</StatusHeader>,
		);
		expect(container.querySelector('[data-slot="child"]')).not.toBeNull();
	});
});
