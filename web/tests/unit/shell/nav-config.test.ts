import { describe, expect, it } from 'vitest';
import { activeNavItem, moreNav, primaryNav, zoneScopeOf } from '@/components/layout/nav-config';

describe('nav config', () => {
	it('has exactly the five primary pages in order', () => {
		expect(primaryNav.map((item) => item.title)).toEqual([
			'Set Story',
			'Single Story',
			'TSP Log',
			'Chart',
			'Setting',
		]);
	});

	it('marks one active item, with prefix matching for single-story charts', () => {
		expect(activeNavItem('/set-story')?.title).toBe('Set Story');
		expect(activeNavItem('/single-story/fxeth')?.title).toBe('Single Story');
		expect(activeNavItem('/tsp-log')?.title).toBe('TSP Log');
		expect(activeNavItem('/setting')?.title).toBe('Setting');
		expect(activeNavItem('/status')).toBeUndefined();
	});

	it('keeps winners, crypto test and status reachable outside the primary nav', () => {
		expect(moreNav.map((item) => item.title)).toEqual(['Winners', 'Crypto Test', 'Status']);
		const primaryUrls = new Set(primaryNav.map((item) => item.url));
		expect(moreNav.some((item) => primaryUrls.has(item.url))).toBe(false);
	});
});

describe('zone scope (D-c)', () => {
	it.each([
		'/set-story',
		'/set-story/winners',
		'/single-story/peth',
		'/single-story/abtc',
		'/tsp-log',
		'/chart',
		'/pipeline',
	])('%s has the zone dropdown', (pathname) => {
		expect(zoneScopeOf(pathname)).toBe('select');
	});

	it.each(['/setting', '/crypto-test', '/status', '/', '/login', '/set-storyx'])(
		'%s hides the zone control',
		(pathname) => {
			expect(zoneScopeOf(pathname)).toBe('hidden');
		},
	);

	it('marks the four pages that share the zone, and Winners, as zone-carrying nav items', () => {
		expect(primaryNav.filter((item) => item.zone).map((item) => item.title)).toEqual([
			'Set Story',
			'Single Story',
			'TSP Log',
			'Chart',
		]);
		expect(moreNav.filter((item) => item.zone).map((item) => item.title)).toEqual(['Winners']);
	});
});
