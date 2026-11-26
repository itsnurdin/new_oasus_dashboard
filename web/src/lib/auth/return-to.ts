/** Only same-site relative paths are accepted as a return target (no open redirect). */
export function safeReturnTo(value: string | null | undefined): string {
	if (!value?.startsWith('/')) return '/';
	if (value.startsWith('//') || value.includes('\\')) return '/';
	return value;
}
