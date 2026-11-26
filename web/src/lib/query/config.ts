/** Helper types for service hooks (reference pattern). */
export type ApiFnReturnType<FnType extends (...args: never[]) => Promise<unknown>> = Awaited<
	ReturnType<FnType>
>;

export type QueryConfig<T extends (...args: never[]) => unknown> = Omit<
	ReturnType<T>,
	'queryKey' | 'queryFn'
>;
