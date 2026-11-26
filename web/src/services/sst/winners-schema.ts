import { z } from 'zod';

/**
 * Wire schema of the legacy `/sst/winners` view (D8, behind the `winners` flag). Kept next to its
 * only service because the endpoint is frozen and may be retired; text stays verbatim. `timestamp`
 * is a bare `HH:MM:SS` here (not ISO) and `pips` is 0 for null upstream.
 */
const text = z
	.string()
	.nullable()
	.optional()
	.transform((value) => value ?? null);
const glossary = z
	.array(z.string())
	.nullable()
	.optional()
	.transform((value) => value ?? []);

const historyEntrySchema = z.object({
	zone: text,
	time: text,
	pips: z
		.number()
		.nullable()
		.optional()
		.transform((value) => value ?? null),
	aq_num: z
		.number()
		.nullable()
		.optional()
		.transform((value) => value ?? null),
	aq_type: text,
	action: text,
	glossary,
});

const childSchema = z.object({
	pair: z.string(),
	status: text,
	history: z.array(historyEntrySchema),
});

export const sstWinnerSchema = z.object({
	id: z.union([z.string(), z.number()]).transform(String),
	date: z.string(),
	timestamp: z.string(),
	pair: z.string(),
	story_action: text,
	domain: text,
	zone: text,
	status: text,
	pips: z
		.number()
		.nullable()
		.optional()
		.transform((value) => value ?? null),
	glossary,
	children: z
		.array(childSchema)
		.optional()
		.transform((value) => value ?? []),
});

export const sstWinnersSchema = z.object({
	success: z.literal(true),
	winners_count: z.number().int().nonnegative(),
	data: z.array(sstWinnerSchema),
});

export type SstWinner = z.infer<typeof sstWinnerSchema>;
export type SstWinners = z.infer<typeof sstWinnersSchema>;
