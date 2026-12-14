package repository

// Ledger selects the live ledger whose views a Repository reads: a compile-time allow-list, never request input.
type Ledger int

const (
	// SetStory is the live Set Story ledger (migration P3_031): views sst_live_status and sst_live_serving.
	SetStory Ledger = iota
	// Pipeline is the live Single Story / Pipeline Data ledger (migration P3_032, D-48): views pipeline_live_status
	// and pipeline_live_serving (the latter also carries the api_v1 pipeline release horizon).
	Pipeline
)

// statements are the fixed SELECTs of one ledger. horizon is empty for a ledger without a horizon column.
type statements struct {
	installed string
	serving   string
	horizon   string
	days      string
}

// The statements are fixed text without parameters: no request value reaches the SQL. The views are named without a
// schema and found through the session search_path (oasus_v1,public on the VM, P3_030), read as role oasus_ro with
// SELECT only. The jsonb columns are read as their JSON text and the alerts array through to_jsonb, so the repository
// does not depend on their inner shape. ORDER BY and LIMIT repeat the view's own rule (newest first, at most 3).
const daysColumns = `SELECT to_char(trading_day, 'YYYY-MM-DD') AS trading_day,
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
`

const daysOrder = `
ORDER BY trading_day DESC
LIMIT 3`

var ledgers = map[Ledger]statements{
	SetStory: {
		installed: `SELECT to_regclass('sst_live_status') IS NOT NULL
	AND to_regclass('sst_live_serving') IS NOT NULL AS installed`,
		serving: `SELECT coalesce(bool_and(serving_enabled), false) AS enabled FROM sst_live_serving`,
		days:    daysColumns + `FROM sst_live_status` + daysOrder,
	},
	Pipeline: {
		installed: `SELECT to_regclass('pipeline_live_status') IS NOT NULL
	AND to_regclass('pipeline_live_serving') IS NOT NULL AS installed`,
		serving: `SELECT coalesce(bool_and(serving_enabled), false) AS enabled FROM pipeline_live_serving`,
		horizon: `SELECT to_char(max(horizon_td), 'YYYY-MM-DD') AS horizon_td FROM pipeline_live_serving`,
		days:    daysColumns + `FROM pipeline_live_status` + daysOrder,
	},
}
