/**
 * Distinct token shapes of the Oct 2026 review batch (System C AMB-156 / AMB-157, B FSP / EZreg labels),
 * extracted 2026-12-06 from the final C outputs (Sept + Oct sst rows) and the canonical B rows
 * (`SingleAction`, the Single Story StoryChar). Digits are real examples; the shape is what matters.
 */

/** Distinct `status` values of the C output. */
export const REAL_STATUSES = [
	'None',
	'#dePrio',
	'#shadowVoid',
	'eGVA #tSP-2',
	'#isoeGVA',
	'eGVA #tSP-1',
	'eGVA #tSP-3',
	'#iSP',
	'#tSP-1',
	'#tSP-2',
	'#dePrio #iSP',
	'#tSP-3',
	'#tSP-4',
	'eGVA #tSP-4',
	'eGVA #tSP-6',
	'eGVA #tSP-5',
	'#tSP-7',
	'#isoeGVA #dePrio',
] as const;

/** Distinct story_action shapes of C that hold a `|` (AMB-157: the FrA AC that enters EZreg). */
export const EZREG_STORY_ACTIONS = [
	'FrA2-cMR AC | EZreg',
	'FrA4-nMR AC | EZreg',
	'FrA1-cMR AC | EZreg',
] as const;

/** Distinct B StoryChar cells (SingleAction) that hold the batch tokens, with their expected chars. */
export const STORYCHAR_CELLS: ReadonlyArray<readonly [string, readonly string[]]> = [
	['FSP', ['FSP']],
	['EZreg', ['EZreg']],
	['FrA2-cMR AC | EZreg', ['FrA2-cMR AC', 'EZreg']],
	['FrA1-nMR AC | EZreg', ['FrA1-nMR AC', 'EZreg']],
	['FrA1-nMR AO {FSP range = 11 minutes}', ['FrA1-nMR AO {FSP range = 11 minutes}']],
	['FrA1-cMR AO {FSP range = 423 minutes}', ['FrA1-cMR AO {FSP range = 423 minutes}']],
	[
		'FrA2-cMR AC | cMRE-Landing | regSVA {EZreg range = 0 minutes}',
		['FrA2-cMR AC', 'cMRE-Landing', 'regSVA {EZreg range = 0 minutes}'],
	],
	[
		'nMRE-Landing | regSVA {EZreg range = 54 minutes}',
		['nMRE-Landing', 'regSVA {EZreg range = 54 minutes}'],
	],
	['pink normal xPip | cMCE', ['pink normal xPip', 'cMCE']],
	[
		'pink normal xPip turn eGVA trigger | #1-postMCE marker',
		['pink normal xPip turn eGVA trigger', '#1-postMCE marker'],
	],
	['preAQ turn eGVA trigger | #1-preMCE marker', ['preAQ turn eGVA trigger', '#1-preMCE marker']],
	['invalid-nonPersonal-1.SP AQH xPip', ['invalid-nonPersonal-1.SP AQH xPip']],
	[
		'RT Blue VA2 normal xPip turn eGVA trigger | #1-postMCE marker',
		['RT Blue VA2 normal xPip turn eGVA trigger', '#1-postMCE marker'],
	],
];

/** Longest single StoryChar char over Sept + Oct B rows (both columns), in characters. */
export const LONGEST_REAL_CHAR = 'RT Blue VA2 normal xPip turn eGVA trigger';

/** Glossary tokens of the batch, as stored. */
export const BATCH_GLOSSARY = [
	'pass Gate - {nonP-1SP.RTQ-3}',
	'valid void - {VoidRTQattempt.nonP1SP-3}',
	'fail RT - {RT Scan}',
	'pass RT - {RT Scan}',
	'{MaxCap +7.9}',
] as const;
