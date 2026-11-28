import { describe, expect, it } from 'vitest';
import { clientKeyFromForwardedFor } from '@/lib/auth/client-key';

describe('clientKeyFromForwardedFor', () => {
	it('keeps an IPv4 address as is', () => {
		expect(clientKeyFromForwardedFor('203.0.113.7')).toBe('203.0.113.7');
	});

	it('uses the first entry of the list', () => {
		expect(clientKeyFromForwardedFor('203.0.113.7, 10.0.0.1')).toBe('203.0.113.7');
	});

	it('falls back to "direct" without a usable value', () => {
		expect(clientKeyFromForwardedFor(null)).toBe('direct');
		expect(clientKeyFromForwardedFor('')).toBe('direct');
	});

	it('maps every address of one IPv6 /64 to the same key', () => {
		const a = clientKeyFromForwardedFor('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
		const b = clientKeyFromForwardedFor('2001:db8:1:2::1');
		const c = clientKeyFromForwardedFor('2001:0DB8:0001:0002:0:0:0:0');
		expect(a).toBe(b);
		expect(b).toBe(c);
		expect(a).toBe('2001:db8:1:2::/64');
	});

	it('separates different /64 networks', () => {
		expect(clientKeyFromForwardedFor('2001:db8:1:3::1')).not.toBe(
			clientKeyFromForwardedFor('2001:db8:1:2::1'),
		);
	});

	it('handles a compressed prefix and the unspecified address', () => {
		expect(clientKeyFromForwardedFor('::1')).toBe('0:0:0:0::/64');
		expect(clientKeyFromForwardedFor('2001:db8::5')).toBe('2001:db8:0:0::/64');
	});

	it('treats an IPv4-mapped IPv6 address as the IPv4 address', () => {
		expect(clientKeyFromForwardedFor('::ffff:203.0.113.7')).toBe('203.0.113.7');
	});

	it('strips a zone id and brackets', () => {
		expect(clientKeyFromForwardedFor('[2001:db8:1:2::9]')).toBe('2001:db8:1:2::/64');
		expect(clientKeyFromForwardedFor('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
	});

	it('does not mask a value that is not an address', () => {
		expect(clientKeyFromForwardedFor('unknown')).toBe('unknown');
	});

	it('bounds the key length for a hostile header', () => {
		expect(clientKeyFromForwardedFor('x'.repeat(5000)).length).toBeLessThanOrEqual(64);
	});
});
