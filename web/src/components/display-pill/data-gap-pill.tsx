import { DisplayPill } from '@/components/display-pill';

/**
 * D39: the one `data gap` pill of an MC (or of a Set Story row) that touches a documented hole of the candle archive.
 * `note` (`dataGapNote` in `lib/data-gaps.ts`) is the title and the screen-reader text.
 */
export function DataGapPill({ note }: { note: string }) {
	return <DisplayPill slot="data-gap-pill" note={note} label="data gap" />;
}
