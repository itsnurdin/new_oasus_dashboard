/**
 * Glossary and story-action token parsing, FOR STYLING ONLY. The text is always rendered verbatim:
 * a parsed entry keeps its `raw` string, and anything that does not match the grammar is returned
 * with role `raw` and a marker so the UI shows it as-is with a "raw" badge (nothing is hidden).
 *
 * Glossary grammar: `<pass|fail|valid|invalid> <ACTION> - {tag}`, plus the plain `{tag}`
 * (`{MaxCap +V}`, `{InV MaxCap +Vp}`).
 *
 * Styling direction (.claude/rules/sst-set-story.md, updates 2026-11-10, 2026-11-11, 2026-11-18):
 * - `pass` = success, `fail` = error (destructive). A fail is a real outcome (holder loses, gate fails).
 * - `valid void` / `invalid void` come from the VoidRTQattempt step: `valid void` is printed when a
 *   rule fires, `invalid void` lists the rules of the AQH's own family that did NOT fire. Neither is
 *   an error, so both are neutral. The old mapping (invalid = destructive) styled the 32 normal
 *   `invalid void` tokens as errors and left the 84 real `fail` tokens unstyled in the mockup.
 */
export type Verdict = 'pass' | 'fail' | 'valid' | 'invalid';
export type GlossaryRole = Verdict | 'plain' | 'raw';
export type VerdictTone = 'success' | 'destructive' | 'neutral';

export interface ParsedGlossary {
	readonly kind: 'parsed';
	readonly role: Verdict;
	readonly raw: string;
	readonly verdict: Verdict;
	/** Verdict word exactly as written (case kept). */
	readonly verdictText: string;
	readonly action: string;
	/** Tag text without the braces, exactly as written. */
	readonly tag: string;
	readonly tone: VerdictTone;
}

/** A bare `{tag}` with no verdict (MaxCap): valid grammar, neutral styling, no marker. */
export interface PlainGlossary {
	readonly kind: 'plain';
	readonly role: 'plain';
	readonly raw: string;
	readonly tag: string;
}

/** Outside the grammar: shown verbatim with the `raw` marker. */
export interface RawGlossary {
	readonly kind: 'raw';
	readonly role: 'raw';
	readonly marker: 'raw';
	readonly raw: string;
}

export type GlossaryEntry = ParsedGlossary | PlainGlossary | RawGlossary;

const GLOSSARY_PATTERN = /^(pass|fail|valid|invalid)\s+(\S(?:.*?\S)?)\s+-\s+\{([^{}]*)\}$/i;
const PLAIN_PATTERN = /^\{([^{}]*)\}$/;

const TONE_OF: Record<Verdict, VerdictTone> = {
	pass: 'success',
	fail: 'destructive',
	valid: 'neutral',
	invalid: 'neutral',
};

export function parseGlossary(raw: string): GlossaryEntry {
	const trimmed = raw.trim();
	const match = GLOSSARY_PATTERN.exec(trimmed);
	if (match) {
		const verdict = match[1].toLowerCase() as Verdict;
		return {
			kind: 'parsed',
			role: verdict,
			raw,
			verdict,
			verdictText: match[1],
			action: match[2],
			tag: match[3],
			tone: TONE_OF[verdict],
		};
	}
	const plain = PLAIN_PATTERN.exec(trimmed);
	if (plain) return { kind: 'plain', role: 'plain', raw, tag: plain[1] };
	return { kind: 'raw', role: 'raw', marker: 'raw', raw };
}

/** Parses every entry of an sst `glossary` array; null/undefined become an empty list. */
export function parseGlossaryList(values: readonly string[] | null | undefined): GlossaryEntry[] {
	return (values ?? []).map(parseGlossary);
}

/**
 * Visual role of one story_action token (TokenPill). The token text itself is never changed.
 * `marker` = a FrA marker of the Oct review batch: `EZreg` (C AMB-157, `FrA2-cMR AC | EZreg`), `FSP`, or a char that
 * carries a `{FSP range = N minutes}` / `{EZreg range = N minutes}` brace (B FSP / EZreg labels).
 */
export type StoryTokenRole = 'set' | 'pip' | 'marker' | 'generic';

/**
 * `#Set=N`, and D47 `#setjoin=N` that C writes after it on a row that joins a Set; both are the Set family. D51 (C AMB-172,
 * 2026-12-12): N is the running count of the joined family, and a hardcoded `#Set=0` row prints `#setjoin=0`, which gets the
 * Set pill like `#Set=0` (canonical form only: `0` or no leading zero).
 */
const SET_TOKEN = /^(?:#Set=\d+|#setjoin=(?:0|[1-9]\d*))$/;
const PIP_TOKEN = /xPip/;
const MARKER_TOKEN = /^(?:EZreg|FSP)$/;
const MARKER_RANGE = /\{(?:FSP|EZreg) range = \d+ minutes\}/;

export function storyTokenRole(token: string): StoryTokenRole {
	if (SET_TOKEN.test(token)) return 'set';
	if (PIP_TOKEN.test(token)) return 'pip';
	if (MARKER_TOKEN.test(token) || MARKER_RANGE.test(token)) return 'marker';
	return 'generic';
}

/** The separator C writes between the segments of one story_action (`FrA2-cMR AC | EZreg`); never a pill. */
const SEGMENT_SEPARATOR = '|';

/**
 * Splits a story_action into its pill tokens: on whitespace outside braces (a `{FSP range = 11 minutes}` stays ONE
 * token), without the lone `|` segment separator. The full stored text stays in the title and the screen-reader text of
 * `StoryAction`, so dropping the separator hides nothing. An unbalanced `{` keeps the rest as one token.
 */
export function splitStoryAction(value: string | null | undefined): string[] {
	if (!value) return [];
	const tokens: string[] = [];
	let current = '';
	let depth = 0;
	for (const char of value) {
		if (char === '{') depth += 1;
		else if (char === '}' && depth > 0) depth -= 1;
		if (depth === 0 && /\s/.test(char)) {
			if (current !== '') tokens.push(current);
			current = '';
		} else {
			current += char;
		}
	}
	if (current !== '') tokens.push(current);
	return tokens.filter((token) => token !== SEGMENT_SEPARATOR);
}
