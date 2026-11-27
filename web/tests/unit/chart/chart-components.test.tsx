// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChartControls, DrawBar } from '@/app/(dashboard)/chart/_components/chart-controls';
import { MarkerTooltip } from '@/components/chart-canvas/marker-tooltip';
import { PairCard } from '@/components/layout/desk/pair-card';
import { bucketMarkers, type ChartMarker, clusterBuckets } from '@/lib/chart-view/markers';
import { clockMs } from '@/lib/chart-view/time-axis';

afterEach(cleanup);

const many: ChartMarker[] = Array.from({ length: 23 }, (_, i) => ({
	id: `pipe#peth#${i}`,
	kind: 'pipe',
	ms: clockMs(`2026-09-08 03:${String(i).padStart(2, '0')}:00`),
	chart: 'peth',
	tradingDay: '2026-09-08',
	ref: `peth · 7-8 Sep · 2026-09-08 03:${String(i).padStart(2, '0')} ET`,
	text: `{tag-${i}} #tSP-${i}`,
	grey: i === 0,
}));

describe('MarkerTooltip', () => {
	const cluster = clusterBuckets(bucketMarkers(many, 15 * 60_000), 'pipe', () => 0, 14)[0];
	it('lists every record of the cluster (no slice) with verbatim tokens and context', () => {
		render(<MarkerTooltip cluster={cluster} x={10} y={10} pinned={false} boundsW={800} />);
		expect(screen.getAllByRole('listitem')).toHaveLength(23);
		expect(screen.getByText(/\{tag-22\} #tSP-22/)).toBeTruthy();
		expect(screen.getByText(/23 records/)).toBeTruthy();
		const first = screen.getAllByRole('listitem')[0];
		expect(first.getAttribute('title')).toBe(many[0].ref);
		expect(first.getAttribute('data-ref')).toBe(many[0].ref);
		expect(first.textContent).toContain('not in Prezone yet');
	});
	it('takes the pointer only while pinned', () => {
		const { rerender } = render(
			<MarkerTooltip cluster={cluster} x={0} y={0} pinned={false} boundsW={800} />,
		);
		expect(screen.getByRole('tooltip').className).toContain('pointer-events-none');
		rerender(<MarkerTooltip cluster={cluster} x={0} y={0} pinned boundsW={800} />);
		expect(screen.getByRole('tooltip').className).toContain('pointer-events-auto');
	});
});

describe('ChartControls / DrawBar', () => {
	const indicators = { ma: false, ema: false, volume: false, sst: true, pipe: true };
	it('disables the price toggles and the line tools while there is no price series', () => {
		const onTool = vi.fn();
		render(
			<>
				<ChartControls
					timeframe="M15"
					onTimeframe={() => {}}
					indicators={indicators}
					onIndicator={() => {}}
					hasPrice={false}
					onFit={() => {}}
				/>
				<DrawBar tool="cursor" onTool={onTool} onClear={() => {}} enabled={false} />
			</>,
		);
		expect((screen.getByRole('button', { name: /MA 20/ }) as HTMLButtonElement).disabled).toBe(
			true,
		);
		expect((screen.getByRole('button', { name: /Volume/ }) as HTMLButtonElement).disabled).toBe(
			true,
		);
		expect(
			(screen.getByRole('button', { name: 'Trend line' }) as HTMLButtonElement).disabled,
		).toBe(true);
		expect(
			(screen.getByRole('button', { name: /PIPE markers/ }) as HTMLButtonElement).disabled,
		).toBe(false);
	});
	it('keeps the marker toggles pressed state and reports clicks', () => {
		const onIndicator = vi.fn();
		render(
			<ChartControls
				timeframe="H1"
				onTimeframe={() => {}}
				indicators={indicators}
				onIndicator={onIndicator}
				hasPrice={false}
				onFit={() => {}}
			/>,
		);
		const pipe = screen.getByRole('button', { name: /PIPE markers/ });
		expect(pipe.getAttribute('aria-pressed')).toBe('true');
		fireEvent.click(pipe);
		expect(onIndicator).toHaveBeenCalledWith('pipe');
		expect(screen.getByRole('button', { name: 'H1' }).getAttribute('aria-pressed')).toBe(
			'true',
		);
	});
});

describe('PairCard selection (Chart page)', () => {
	const summary = { id: 'fxeth', count: 3, lastStatus: 'None', lastTime: '02:55' } as never;
	it('replaces the Single Story link with a Select button', () => {
		const onSelect = vi.fn();
		render(
			<ul>
				<PairCard
					summary={summary}
					visible
					onToggle={() => {}}
					selection={{ selected: false, onSelect }}
				/>
			</ul>,
		);
		fireEvent.click(screen.getByRole('button', { name: 'Select chart fxeth' }));
		expect(onSelect).toHaveBeenCalled();
		expect(screen.queryByRole('link')).toBeNull();
	});
});
