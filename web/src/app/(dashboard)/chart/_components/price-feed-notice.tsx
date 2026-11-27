import { EmptyState } from '@/components/empty-state';

/**
 * Shown while the API has no price series. The v1 API holds no open / high / low / close, and
 * synthetic prices are never shown as real, so the page renders the story marker timeline only.
 */
export function PriceFeedNotice() {
	return (
		<div role="status" data-slot="price-feed-notice">
			<EmptyState
				kind="empty"
				size="compact"
				framed
				title="Price feed not available in API v1"
				description="No open, high, low or close series is served yet (planned: GET /api/v2/pairs/{chart}/candles). The SST and PIPE marker timeline below is real; scroll to zoom, drag to pan."
			/>
		</div>
	);
}
