import { PAGE_SIZE_OPTIONS } from '@/config/paging';
import { parseAsLimit, parseAsSearch, parseAsTradingDay } from '@/lib/nuqs/parsers';

/**
 * URL state of /single-story/[chart]: `?q&from&to&limit`. `from` / `to` are inclusive trading days
 * (D = [D-1 17:00Z, D 17:00Z)); `limit` = rows per page, one of 10 / 20 / 50 / 100.
 */
export const SINGLE_STORY_DEFAULT_LIMIT = 20;

export const singleStorySearchParams = {
	q: parseAsSearch,
	from: parseAsTradingDay,
	to: parseAsTradingDay,
	limit: parseAsLimit(PAGE_SIZE_OPTIONS, SINGLE_STORY_DEFAULT_LIMIT),
};

export const singleStoryUrlOptions = { history: 'replace', shallow: true } as const;
