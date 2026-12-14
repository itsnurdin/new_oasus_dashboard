import { BADGE_TONE_CLASS } from '@/components/ui/badge';
import { type StoryTokenRole, splitStoryAction, storyTokenRole } from '@/lib/glossary-tokens';
import { cn } from '@/lib/utils';

/**
 * One story_action token as a mono pill, rendered VERBATIM (no re-casing, no rewriting).
 * Roles colour the pill only: `#Set=N` and `#setjoin=N` accent (primary ring), `xPip` info, `EZreg` / `FSP` marker (outlined, bold),
 * anything else muted.
 */
export const TOKEN_ROLE_CLASS: Record<StoryTokenRole, string> = {
	set: 'bg-primary/15 text-foreground ring-1 ring-primary/40 ring-inset',
	pip: 'bg-info/15 text-info',
	marker: 'bg-card text-foreground ring-1 ring-foreground/40 ring-inset font-semibold',
	generic: 'bg-muted text-foreground',
};

/** D57: status tones of a pill that names a page state (not a story token): the Badge tint of that tone. */
export type TokenPillTone = 'success' | 'info' | 'warning' | 'destructive' | 'neutral' | 'muted';

interface TokenPillProps {
	token: string;
	/** Colours the pill by a status tone instead of the story token role (same shape, D57). */
	tone?: TokenPillTone;
	className?: string;
}

export function TokenPill({ token, tone, className }: TokenPillProps) {
	const role = storyTokenRole(token);
	return (
		<span
			data-slot="token-pill"
			data-role={tone ? undefined : role}
			data-tone={tone}
			className={cn(
				'inline-flex h-5 items-center rounded-control px-1.5 font-mono text-[11px] leading-none whitespace-nowrap',
				tone ? BADGE_TONE_CLASS[tone] : TOKEN_ROLE_CLASS[role],
				className,
			)}
		>
			{token}
		</span>
	);
}

/**
 * A whole story_action as pills. The full stored text is kept in `title` and in a screen-reader
 * span, so it is available character for character even if it holds repeated spaces.
 */
export function StoryAction({ value }: { value: string | null }) {
	const tokens = splitStoryAction(value);
	if (value === null || tokens.length === 0) {
		return <span className="text-muted-foreground">{value === null ? '—' : value}</span>;
	}
	return (
		<span
			data-slot="story-action"
			title={value}
			className="inline-flex flex-wrap items-center gap-1"
		>
			<span className="sr-only">{value}</span>
			<span aria-hidden className="contents">
				{tokens.map((token, index) => (
					// Tokens can repeat inside one action; position is part of the identity.
					// biome-ignore lint/suspicious/noArrayIndexKey: static list rendered once per record
					<TokenPill key={`${index}-${token}`} token={token} />
				))}
			</span>
		</span>
	);
}
