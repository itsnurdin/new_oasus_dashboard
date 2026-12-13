/**
 * Live engine state as the dashboard shows it (D52). The legacy live engine (`crypto_live`) was stopped on
 * 2026-12-13 (workspace D-31); the live page keeps the last stored rows. When the new live A/B/C workers run,
 * set `LIVE_ENGINE_PAUSED` to false in the same change that starts them: a stale chart then reads the neutral
 * text instead of the paused text. The freshness rule itself (lib/data-freshness.ts) does not change.
 */
export const LIVE_ENGINE_PAUSED = true;

export const LIVE_ENGINE_PAUSED_NOTICE =
	'Live engine paused. The rows below are the last stored rows and do not update until the new live engine starts.';
