// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PairCard } from '@/components/layout/desk/pair-card';

afterEach(cleanup);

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
	it('names the selected chart with its visible text (axe label-content-name-mismatch)', () => {
		render(
			<ul>
				<PairCard
					summary={summary}
					visible
					onToggle={() => {}}
					selection={{ selected: true, onSelect: () => {} }}
				/>
			</ul>,
		);
		const button = screen.getByRole('button', { name: 'Selected chart fxeth' });
		expect(button.getAttribute('aria-label')).toContain(button.textContent ?? '');
	});
});
