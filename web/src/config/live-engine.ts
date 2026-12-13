/**
 * Live engine state as the dashboard shows it (D52, amended D53). The legacy live engine (`crypto_live`) was stopped
 * on 2026-12-13 (workspace D-31) and found running again the same day; the operator keeps it running until the A/B/C
 * live cutover (workspace D-39). So the page must not claim a pause: `LIVE_ENGINE_PAUSED` is false and a stale chart
 * reads the neutral text. Set it to true only in a change that really stops the engine. The freshness rule itself
 * (lib/data-freshness.ts) does not change.
 */
export const LIVE_ENGINE_PAUSED = false;

export const LIVE_ENGINE_PAUSED_NOTICE =
	'Live engine paused. The rows below are the last stored rows and do not update until the new live engine starts.';
