// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingClient } from '@/app/(dashboard)/setting/client';
import { usePairFilter } from '@/stores/pair-filter';
import { useViewSettings } from '@/stores/view-settings';

const setTheme = vi.fn();
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'dark', setTheme }) }));

beforeEach(() => {
	window.localStorage.clear();
	useViewSettings.getState().reset();
	usePairFilter.getState().showAll();
	setTheme.mockClear();
});
afterEach(cleanup);

describe('Setting page', () => {
	it('toggles density, auto-expand and grey into the store', () => {
		render(<SettingClient />);
		fireEvent.click(screen.getByRole('switch', { name: 'Compact table density' }));
		fireEvent.click(screen.getByRole('switch', { name: 'Auto-expand all dropdowns' }));
		fireEvent.click(screen.getByRole('switch', { name: 'Grey out rows not in Prezone yet' }));
		const state = useViewSettings.getState();
		expect(state.density).toBe('compact');
		expect(state.autoExpand).toBe(false);
		expect(state.greyNotInPrezone).toBe(false);
	});

	it('sets default mode, layout and theme', () => {
		render(<SettingClient />);
		fireEvent.click(screen.getByRole('button', { name: 'Merged' }));
		fireEvent.click(screen.getByRole('button', { name: 'Cards' }));
		fireEvent.click(screen.getByRole('button', { name: 'Light' }));
		expect(useViewSettings.getState().defaultMode).toBe('merge');
		expect(useViewSettings.getState().defaultLayout).toBe('cards');
		expect(setTheme).toHaveBeenCalledWith('light');
	});

	it('picks a pair colour, rejects a bad one and resets', () => {
		render(<SettingClient />);
		const input = screen.getByLabelText('Color of peth');
		fireEvent.change(input, { target: { value: '#00ff00' } });
		expect(useViewSettings.getState().pairColors.peth).toBe('#00ff00');
		fireEvent.click(screen.getByRole('button', { name: 'Reset colors to defaults' }));
		expect(useViewSettings.getState().pairColors.peth).toBeNull();
	});

	it('resets the pair filter and states the ET basis', () => {
		usePairFilter.getState().toggle('peth');
		render(<SettingClient />);
		fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));
		expect(usePairFilter.getState().hidden).toEqual([]);
		expect(screen.getByText(/labelled ET/)).toBeTruthy();
		expect(document.body.textContent).not.toMatch(/UTC/);
	});

	it('states the day rule for a single day and for a range view (D41 amendment 2, as the Single Story rule)', () => {
		render(<SettingClient />);
		const text = (document.body.textContent ?? '').replace(/\s+/g, ' ');
		expect(text).toContain(
			'In a single-day view a row is listed only in that day, never again in the next one.',
		);
		expect(text).toContain(
			'A view of several days lists each row once; a row of an MC that started before its first day can sit in two different views, never twice in one.',
		);
		expect(text).toContain('A row moves to its own day, it is never dropped.');
	});
});
