/**
 * Fixed-window login limiter, in memory, per process. Good enough for one operator behind one
 * web container; it resets on restart. The key is the client network as seen by the BFF (see client-key.ts).
 * Memory is bounded: expired windows are swept every `sweepEvery` new keys, and the map never holds more than
 * `maxKeys` entries (the oldest key is dropped first), so a flood of distinct addresses cannot exhaust the heap.
 */
export interface Limiter {
	/** Records one attempt; returns false when the key is over the limit for the current window. */
	hit(key: string, nowMs: number): boolean;
	reset(key: string): void;
	/** Number of tracked keys (for tests and metrics). */
	size(): number;
}

export interface LimiterBounds {
	readonly sweepEvery: number;
	readonly maxKeys: number;
}

const DEFAULT_BOUNDS: LimiterBounds = { sweepEvery: 1000, maxKeys: 10_000 };

export function createLimiter(
	maxAttempts: number,
	windowMs: number,
	bounds: LimiterBounds = DEFAULT_BOUNDS,
): Limiter {
	const windows = new Map<string, { start: number; count: number }>();
	let newKeys = 0;

	function sweep(nowMs: number) {
		for (const [key, window] of windows) {
			if (nowMs - window.start >= windowMs) windows.delete(key);
		}
	}

	function admit(key: string, nowMs: number) {
		newKeys += 1;
		if (newKeys >= bounds.sweepEvery) {
			newKeys = 0;
			sweep(nowMs);
		}
		while (windows.size >= bounds.maxKeys) {
			const oldest = windows.keys().next();
			if (oldest.done) break;
			windows.delete(oldest.value);
		}
		windows.set(key, { start: nowMs, count: 1 });
	}

	return {
		hit(key, nowMs) {
			const current = windows.get(key);
			if (!current || nowMs - current.start >= windowMs) {
				windows.delete(key);
				admit(key, nowMs);
				return true;
			}
			const next = { start: current.start, count: current.count + 1 };
			windows.set(key, next);
			return next.count <= maxAttempts;
		},
		reset(key) {
			windows.delete(key);
		},
		size: () => windows.size,
	};
}
