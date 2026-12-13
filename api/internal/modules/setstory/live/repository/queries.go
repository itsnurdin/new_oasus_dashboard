package repository

// The statements are fixed text without parameters: no request value reaches the SQL. The views are named without a
// schema and found through the session search_path (oasus_v1,public on the VM, P3_030), read as role oasus_ro with
// SELECT only. The jsonb columns are read as their JSON text and the alerts array through to_jsonb, so the repository
// does not depend on their inner shape. ORDER BY and LIMIT repeat the view's own rule (newest first, at most 3).
const (
	sqlInstalled = `SELECT to_regclass('sst_live_status') IS NOT NULL
	AND to_regclass('sst_live_serving') IS NOT NULL AS installed`

	sqlServing = `SELECT coalesce(bool_and(serving_enabled), false) AS enabled FROM sst_live_serving`

	sqlDays = `SELECT to_char(trading_day, 'YYYY-MM-DD') AS trading_day,
	run_status,
	is_final_day,
	coverage_complete,
	coverage::text AS coverage,
	rows_served::bigint AS rows_served,
	rows_provisional::bigint AS rows_provisional,
	rows_withdrawn::bigint AS rows_withdrawn,
	last_cycle_finished_at,
	last_cut_utc,
	outcome,
	charts::text AS charts,
	to_jsonb(alerts)::text AS alerts
FROM sst_live_status
ORDER BY trading_day DESC
LIMIT 3`
)
