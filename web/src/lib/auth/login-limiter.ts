/**
 * Fixed-window login limiter, in memory, per process. Good enough for one operator behind one
 * web container; it resets on restart. The key is the client address as seen by the BFF.
 */
export interface Limiter {
	/** Records one attempt; returns false when the key is over the limit for the current window. */
	hit(key: string, nowMs: number): boolean;
	reset(key: string): void;
}

export function createLimiter(maxAttempts: number, windowMs: number): Limiter {
	const windows = new Map<string, { start: number; count: number }>();
	return {
		hit(key, nowMs) {
			const current = windows.get(key);
			if (!current || nowMs - current.start >= windowMs) {
				windows.set(key, { start: nowMs, count: 1 });
				return true;
			}
			const next = { start: current.start, count: current.count + 1 };
			windows.set(key, next);
			return next.count <= maxAttempts;
		},
		reset(key) {
			windows.delete(key);
		},
	};
}
