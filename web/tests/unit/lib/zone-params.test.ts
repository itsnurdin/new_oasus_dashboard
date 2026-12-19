import { describe, expect, it } from 'vitest';
import {
	loadZoneSearchParams,
	withZone,
	zoneSearchParams,
	zoneUrlOptions,
} from '@/lib/nuqs/zone-params';

const url = (query: string) => new URLSearchParams(query);

describe('zoneSearchParams', () => {
	it('is one verbatim string param named zone, replace + shallow', () => {
		expect(Object.keys(zoneSearchParams)).toEqual(['zone']);
		expect(zoneUrlOptions).toEqual({ history: 'replace', shallow: true });
	});

	it('loads the zone verbatim: no trim, no case folding; absent is null (the default is not stored)', () => {
		expect(loadZoneSearchParams('?zone=Zone%209').zone).toBe('Zone 9');
		expect(loadZoneSearchParams('?zone=%20zone%202%20').zone).toBe(' zone 2 ');
		expect(loadZoneSearchParams('').zone).toBeNull();
	});
});

describe('withZone', () => {
	it('carries a non-default zone of the URL onto the href', () => {
		expect(withZone('/set-story', url('zone=Zone+2'))).toBe('/set-story?zone=Zone+2');
	});

	it('keeps the zone verbatim, also a hand-typed unknown one', () => {
		expect(withZone('/tsp-log', url('zone=Zone%209'))).toBe('/tsp-log?zone=Zone+9');
		expect(withZone('/tsp-log', url('zone=zone%202'))).toBe('/tsp-log?zone=zone+2');
	});

	it('leaves the href unchanged for the default zone, an empty zone and no zone', () => {
		expect(withZone('/set-story', url('zone=Zone+1'))).toBe('/set-story');
		expect(withZone('/set-story', url('zone='))).toBe('/set-story');
		expect(withZone('/set-story', url(''))).toBe('/set-story');
		expect(withZone('/set-story', null)).toBe('/set-story');
	});

	it('composes with withRange: keeps the query already on the href and replaces its zone', () => {
		expect(withZone('/chart?start=2026-09-24&end=2026-09-25', url('zone=Zone+2'))).toBe(
			'/chart?start=2026-09-24&end=2026-09-25&zone=Zone+2',
		);
		expect(withZone('/chart?zone=Zone+3', url('zone=Zone+2'))).toBe('/chart?zone=Zone+2');
	});
});
