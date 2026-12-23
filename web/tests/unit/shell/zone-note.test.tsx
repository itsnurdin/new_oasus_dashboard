// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ZONE_NOT_CONFIGURED_NOTE, ZoneContextNote, zoneContextText } from '@/components/zone-note';

afterEach(cleanup);

describe('ZoneContextNote', () => {
	it('Zone 1: names the zone, the day start and both ranges, in ET, never UTC', () => {
		render(<ZoneContextNote zone="Zone 1" />);
		const note = screen.getByRole('note');
		expect(note.textContent).toBe(
			// D-56: the note names the three phases.
			'Zone 1 · trading day starts 17:00 ET · Prezone 17:00-00:59, Postzone 01:00-16:59 (real execute 01:00-11:00, extra time 11:01-16:59)',
		);
		expect(note.getAttribute('data-zone-configured')).toBe('true');
		expect(note.textContent).not.toMatch(/utc/i);
	});

	it('no zone is Zone 1', () => {
		expect(zoneContextText(undefined)).toBe(zoneContextText('Zone 1'));
	});

	it('Zone 2: states its 23:00 -> 07:00 -> 23:00 window and its phases (D-56)', () => {
		render(<ZoneContextNote zone="Zone 2" />);
		expect(screen.getByRole('note').textContent).toBe(
			'Zone 2 · Zone 2 window 23:00 -> 07:00 -> 23:00 ET · Prezone 23:00-06:59, Postzone 07:00-22:59 (real execute 07:00-17:00, extra time 17:01-22:59)',
		);
	});

	it('an unconfigured zone shows the visible "window not configured" notice, no Zone 1 hours', () => {
		render(<ZoneContextNote zone="Zone 5" />);
		const note = screen.getByRole('note');
		expect(note.textContent).toBe(`Zone 5 · ${ZONE_NOT_CONFIGURED_NOTE}`);
		expect(note.textContent).toContain('window for this zone is not configured');
		expect(note.textContent).not.toMatch(/17:00|01:00/);
		expect(note.getAttribute('data-zone-configured')).toBe('false');
	});

	it('uses no uppercase / capitalize transform', () => {
		render(<ZoneContextNote zone="Zone 5" />);
		expect(screen.getByRole('note').getAttribute('class') ?? '').not.toMatch(
			/uppercase|capitalize/,
		);
	});
});
