/**
 * Maps an sst `status` value to semantic classes for StatusBadge. Combined statuses
 * (e.g. `#isoeGVA #dePrio`, `#dePrio #iSP`) are split into one part per token, each keeping its
 * verbatim text. `eGVA #tSP-N` is ONE compound token (eGVA qualifies the #tSP that follows it).
 *
 * Classes: tsp (#tSP-N), egva (eGVA #tSP-N), isp (#iSP), deprio (#dePrio), isoegva (#isoeGVA),
 * shadowvoid (#shadowVoid, System C AMB-156: printed on every row of the chart that holds a ShadowVoid),
 * none (None / empty), legacy (anything else, e.g. `iWinner-1`; shown with its full text).
 */
export type StatusClass =
	| 'tsp'
	| 'egva'
	| 'isp'
	| 'deprio'
	| 'isoegva'
	| 'shadowvoid'
	| 'none'
	| 'legacy';
export type StatusTone =
	| 'success'
	| 'primary'
	| 'info'
	| 'warning'
	| 'violet'
	| 'neutral'
	| 'muted'
	| 'outline';

export interface StatusPart {
	/** Verbatim token text, never re-cased. */
	readonly text: string;
	readonly statusClass: StatusClass;
}

const TSP = /^#tSP-\d+$/;
const NONE_VALUES = new Set(['none', '']);

export const STATUS_TONE: Record<StatusClass, StatusTone> = {
	tsp: 'success',
	egva: 'primary',
	isp: 'info',
	deprio: 'warning',
	isoegva: 'violet',
	shadowvoid: 'neutral',
	none: 'muted',
	legacy: 'outline',
};

export const STATUS_CLASS_LABEL: Record<StatusClass, string> = {
	tsp: '#tSP-N',
	egva: 'eGVA #tSP-N',
	isp: '#iSP',
	deprio: '#dePrio',
	isoegva: '#isoeGVA',
	shadowvoid: '#shadowVoid',
	none: 'None',
	legacy: 'Legacy',
};

function classOfToken(token: string): StatusClass {
	if (TSP.test(token)) return 'tsp';
	if (token === '#iSP') return 'isp';
	if (token === '#dePrio') return 'deprio';
	if (token === '#isoeGVA') return 'isoegva';
	if (token === '#shadowVoid') return 'shadowvoid';
	return 'legacy';
}

/** Splits a status into verbatim parts with their class. Null, empty and "None" give one `none` part. */
export function splitStatus(status: string | null | undefined): StatusPart[] {
	const text = status ?? '';
	if (NONE_VALUES.has(text.trim().toLowerCase())) {
		return [{ text: text.trim() === '' ? 'None' : text.trim(), statusClass: 'none' }];
	}
	const tokens = text.trim().split(/\s+/);
	const parts: StatusPart[] = [];
	for (let index = 0; index < tokens.length; index++) {
		const token = tokens[index];
		const next = tokens[index + 1];
		if (token === 'eGVA' && next !== undefined && TSP.test(next)) {
			parts.push({ text: `${token} ${next}`, statusClass: 'egva' });
			index++;
			continue;
		}
		parts.push({ text: token, statusClass: classOfToken(token) });
	}
	return parts;
}

/** Distinct classes of a status, in first-seen order (for filters and counts). */
export function statusClassesOf(status: string | null | undefined): StatusClass[] {
	return [...new Set(splitStatus(status).map((part) => part.statusClass))];
}

export function isNoneStatus(status: string | null | undefined): boolean {
	return statusClassesOf(status).every((statusClass) => statusClass === 'none');
}

/** One badge of the single status-badge model. `text` is verbatim; `tone` is the role colour. */
export interface StatusBadgeModel {
	readonly text: string;
	readonly statusClass: StatusClass;
	readonly tone: StatusTone;
	/** None is drawn muted with a hatch. */
	readonly hatch: boolean;
	/** Tooltip: the full status for an unknown (legacy) token, otherwise undefined. */
	readonly title: string | undefined;
}

/** One badge per status token, role-coloured (council #17). The single source for StatusBadge. */
export function statusBadges(status: string | null | undefined): StatusBadgeModel[] {
	return splitStatus(status).map((part) => ({
		text: part.text,
		statusClass: part.statusClass,
		tone: STATUS_TONE[part.statusClass],
		hatch: part.statusClass === 'none',
		title:
			part.statusClass === 'legacy'
				? `Legacy status token: ${status ?? part.text}`
				: undefined,
	}));
}
