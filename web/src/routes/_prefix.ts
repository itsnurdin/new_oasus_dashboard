type RouteValue = string | ((...args: string[]) => string);

type Prefixed<R> = {
	[K in keyof R]: R[K] extends string
		? string
		: R[K] extends (...args: infer A) => string
			? (...args: A) => string
			: R[K] extends object
				? Prefixed<R[K]>
				: never;
};

/** Prefixes every path (string or builder) of a route table with `base` (reference helper). */
export function prefix<
	B extends string,
	R extends Record<string, RouteValue | Record<string, unknown>>,
>(base: B, routes: R): Prefixed<R> {
	const result = {} as Record<string, unknown>;
	for (const [key, value] of Object.entries(routes)) {
		if (typeof value === 'string') {
			result[key] = `${base}${value}`;
		} else if (typeof value === 'function') {
			result[key] = (...args: string[]) =>
				`${base}${(value as (...a: string[]) => string)(...args)}`;
		} else if (typeof value === 'object' && value !== null) {
			result[key] = prefix(
				base,
				value as Record<string, RouteValue | Record<string, unknown>>,
			);
		}
	}
	return result as Prefixed<R>;
}
