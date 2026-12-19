// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PairCard } from '@/components/layout/desk/pair-card';

const state = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', () => ({
	useSearchParams: () => new URLSearchParams(state.search),
}));

afterEach(cleanup);

const summary = { id: 'fxeth', count: 3, lastStatus: 'None', lastTime: '02:55' } as never;

function chartHref(search: string): string | null {
	state.search = search;
	render(
		<ul>
			<PairCard summary={summary} visible onToggle={() => {}} />
		</ul>,
	);
	return screen.getByRole('link', { name: 'Chart fxeth' }).getAttribute('href');
}

describe('PairCard Chart link carries the global zone', () => {
	it('carries a non-default zone next to the range', () => {
		const href = chartHref('zone=Zone%202&start=2026-09-10&end=2026-09-10');
		expect(href).toContain('zone=Zone+2');
		expect(href).toContain('start=2026-09-10');
	});
	it('leaves a Zone 1 URL unchanged (no zone param)', () => {
		const href = chartHref('start=2026-09-10&end=2026-09-10');
		expect(href).not.toContain('zone=');
	});
	it('drops an explicit default zone', () => {
		expect(chartHref('zone=Zone%201')).not.toContain('zone=');
	});
});
