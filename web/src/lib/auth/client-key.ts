import { isIP } from 'node:net';

/**
 * Limiter key from the X-Forwarded-For header the edge overwrites with the real peer address.
 * An IPv6 client is keyed by its /64 (one subscriber owns a whole /64, so per-address keys would be unlimited).
 * An IPv4-mapped IPv6 address is keyed as the IPv4 address. Anything else is kept (bounded) as an opaque key.
 */
const MAX_KEY_LENGTH = 64;

function ipv6Groups(address: string): number[] | null {
	const [head = '', tail, ...rest] = address.split('::');
	if (rest.length > 0) return null;
	const side = (part: string) => (part === '' ? [] : part.split(':'));
	const left = side(head);
	const right = tail === undefined ? [] : side(tail);
	const fill = 8 - left.length - right.length;
	if (tail === undefined ? fill !== 0 : fill < 1) return null;
	const groups = [...left, ...Array(tail === undefined ? 0 : fill).fill('0'), ...right];
	const numbers = groups.map((group) => Number.parseInt(group, 16));
	return numbers.length === 8 && numbers.every((n) => Number.isInteger(n)) ? numbers : null;
}

function ipv4MappedTail(address: string): string | null {
	const match = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
	return match?.[1] && isIP(match[1]) === 4 ? match[1] : null;
}

function normalise(raw: string): string {
	const trimmed = raw.trim().replace(/^\[|\]$/g, '');
	const zone = trimmed.indexOf('%');
	return (zone === -1 ? trimmed : trimmed.slice(0, zone)).toLowerCase();
}

export function clientKeyFromForwardedFor(header: string | null): string {
	const first = header?.split(',')[0] ?? '';
	const address = normalise(first);
	if (address === '') return 'direct';
	if (address.length <= 45 && isIP(address) === 6) {
		const mapped = ipv4MappedTail(address);
		if (mapped) return mapped;
		const groups = ipv6Groups(address);
		if (groups)
			return `${groups
				.slice(0, 4)
				.map((n) => n.toString(16))
				.join(':')}::/64`;
	}
	return address.slice(0, MAX_KEY_LENGTH);
}
