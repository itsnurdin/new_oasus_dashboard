/**
 * Glossary and story-action token parsing, FOR STYLING ONLY. The text is always rendered verbatim:
 * a parsed entry keeps its `raw` string, and anything that does not match the grammar is returned
 * as `{ kind: 'raw' }` so the UI shows it with a "raw" marker (nothing is hidden).
 *
 * Glossary grammar: `<pass|fail|valid|invalid> <ACTION> - {tag}`.
 */
export type Verdict = 'pass' | 'fail' | 'valid' | 'invalid';
export type VerdictTone = 'success' | 'destructive';

export interface ParsedGlossary {
	readonly kind: 'parsed';
	readonly raw: string;
	readonly verdict: Verdict;
	/** Verdict word exactly as written (case kept). */
	readonly verdictText: string;
	readonly action: string;
	/** Tag text without the braces, exactly as written. */
	readonly tag: string;
	readonly tone: VerdictTone;
}

export interface RawGlossary {
	readonly kind: 'raw';
	readonly raw: string;
}

export type GlossaryEntry = ParsedGlossary | RawGlossary;

const GLOSSARY_PATTERN = /^(pass|fail|valid|invalid)\s+(\S(?:.*?\S)?)\s+-\s+\{([^{}]*)\}$/i;

const TONE_OF: Record<Verdict, VerdictTone> = {
	pass: 'success',
	valid: 'success',
	fail: 'destructive',
	invalid: 'destructive',
};

export function parseGlossary(raw: string): GlossaryEntry {
	const match = GLOSSARY_PATTERN.exec(raw.trim());
	if (!match) return { kind: 'raw', raw };
	const verdict = match[1].toLowerCase() as Verdict;
	return {
		kind: 'parsed',
		raw,
		verdict,
		verdictText: match[1],
		action: match[2],
		tag: match[3],
		tone: TONE_OF[verdict],
	};
}

/** Parses every entry of an sst `glossary` array; null/undefined become an empty list. */
export function parseGlossaryList(values: readonly string[] | null | undefined): GlossaryEntry[] {
	return (values ?? []).map(parseGlossary);
}

/** Visual role of one story_action token (TokenPill). The token text itself is never changed. */
export type StoryTokenRole = 'set' | 'pip' | 'generic';

const SET_TOKEN = /^#Set=\d+$/;
const PIP_TOKEN = /xPip/;

export function storyTokenRole(token: string): StoryTokenRole {
	if (SET_TOKEN.test(token)) return 'set';
	if (PIP_TOKEN.test(token)) return 'pip';
	return 'generic';
}

/** Splits a story_action on whitespace for per-token pills; joining the parts with ' ' is lossless for single-spaced text. */
export function splitStoryAction(value: string | null | undefined): string[] {
	if (!value) return [];
	return value.split(/\s+/).filter(Boolean);
}
