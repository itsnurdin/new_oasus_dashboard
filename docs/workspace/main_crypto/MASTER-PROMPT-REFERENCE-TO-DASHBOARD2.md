# MASTER PROMPT — Deploy `reference_main_crypto` output to dashboard2 SERVER

> HISTORICAL / SUPERSEDED (2026-11-12): written for the old Mac oasus_dev layout; current entry points: docs/workspace/START-HERE.md and prompt/NEXT-SESSION-MASTER-PROMPT.md

> Paste this whole block as the first message of a FRESH Claude Code session in
> `/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`. It is self-contained.
> Companion plan: `docs/main_crypto/PLAN-REFERENCE-TO-DASHBOARD2-SERVER.md`.

---

## ROLE & GOAL
You are working in the OASUS workspace (`/Users/nurdin/Documents/SERVER_OASUS/oasus_dev`). Run the
**reference monolith** (`reference_main_crypto`) on the **June-2026** static data for the 6 pairs and deploy
its tracker output to the **dashboard2 production server** (`54.183.150.92:3000`, tab **Pipeline data**),
replacing the current refactor (V5) data. The reference output is the **correct golden view** (the refactor
freezes peth at June 8 — F-057; the reference does not). This is a **deployment/ops task — make NO engine
code changes.**

## HARD RULES (non-negotiable)
1. **R13 — `reference_main_crypto/` is READ-ONLY.** Never edit it. Run it ONLY via the in-process
   `loaddatastatic` monkeypatch in the provided script. No reference file is touched.
2. **R4 — no secrets.** Do NOT read `.env` or print keys. June npy already exist; no re-fetch needed.
3. **Backup the server CSVs before overwriting** (production). Verify after. Reversible.
4. Use `python3.10` (anaconda) for all runs.
5. Confirm with the user before the scp-to-server step if anything deviates from the expected result below.

## START: read these first
- `docs/main_crypto/PLAN-REFERENCE-TO-DASHBOARD2-SERVER.md` (the full plan + the 4 solved gotchas)
- `docs/ECC/findings/F-057-*.md` (why the refactor freezes peth; why reference is the correct view)
- `docs/ECC/PROGRESS.md` newest entry · `.claude/rules/main_crypto.md`

## PROVEN ASSETS (already on disk — do not rebuild)
- **Generator script:** `pipeline_runs/may_2025_A_to_B/reference_gen/gen_reference_dashboard_csv.py`
  — runs the reference on ONE pair's June npy, dumps `rows_june_reference/{pair}_V5_maincrypto.csv`.
  Usage: `python3.10 pipeline_runs/may_2025_A_to_B/reference_gen/gen_reference_dashboard_csv.py <pair>`
  (it already handles ALL 4 gotchas: bidask None-stub, MT5 structured→dict tz-3h, poly numpy-array,
  per-pair SR env). If the script is missing, its logic is fully described in the PLAN doc.
- **June OHLC npy:** `main_crypto/datastatic/output_ohlc_{pair}_june.npy` (6 pairs, real June data).
- ssh alias `oasusserver`; server dashboard at `/home/admin/dashboard2/`, data dir
  `/home/admin/dashboard2/data/rows/{pair}_V5_maincrypto.csv` (Docker, `PIPELINE_ROWS_DIR=/data/rows` mount;
  backend reads CSV directly — **no restart needed** after scp).

## EXECUTE (sequenced; verify each before next)

### Step 1 — Generate the 6 dashboard CSVs locally
For each pair `aeth abtc peth pbtc fxeth fxbtc`:
```bash
python3.10 pipeline_runs/may_2025_A_to_B/reference_gen/gen_reference_dashboard_csv.py <pair>
```
Run pairs SEQUENTIALLY (each ~1–2 min). **EXPECT pbtc to CRASH** in the reference AQ-pass
(`aqsingle.py:327`, `frozenset(item['orders'])` with orders=None — a monolith edge-case, READ-ONLY, do not
fix). For pbtc, use the **refactor fallback**:
```bash
cp pipeline_runs/may_2025_A_to_B/rows_june/pbtc_V5_maincrypto.csv \
   pipeline_runs/may_2025_A_to_B/rows_june_reference/pbtc_V5_maincrypto.csv
```
**Verify** all 6 in `rows_june_reference/`: 11 display cols (time, crossnum, MR, TpPdLnum, TpPdLtime, MC_id,
action, route, EntryType, ExitType, AQnum), and span to **2026-06-25**. **Sanity targets** (±, not exact):
aeth ~2725 · abtc ~2254 · peth ~3458 (must have rows AFTER Jun 8 — the key win) · pbtc ~3885 (fallback) ·
fxeth ~2680 · fxbtc ~2146.

### Step 2 — Backup server CSVs
```bash
ssh oasusserver "TS=\$(date +%Y%m%d_%H%M%S); mkdir -p /home/admin/dashboard2/data/rows_refactor_backup_\$TS && cp /home/admin/dashboard2/data/rows/*_V5_maincrypto.csv /home/admin/dashboard2/data/rows_refactor_backup_\$TS/ && echo backup_\$TS: \$(ls /home/admin/dashboard2/data/rows_refactor_backup_\$TS | wc -l) files"
```

### Step 3 — Deploy (scp 6 CSVs to server)
```bash
for p in aeth abtc peth pbtc fxeth fxbtc; do
  scp pipeline_runs/may_2025_A_to_B/rows_june_reference/${p}_V5_maincrypto.csv \
      oasusserver:/home/admin/dashboard2/data/rows/${p}_V5_maincrypto.csv
done
```

### Step 4 — Verify on server (no restart needed)
```bash
ssh oasusserver 'for p in aeth abtc peth pbtc fxeth fxbtc; do curl -s "http://localhost:8000/api/v1/pipeline/$p?limit=5000" -o /tmp/v.json; python3 -c "import json;d=json.load(open(\"/tmp/v.json\"));ts=[r[\"time\"] for r in d[\"data\"] if r.get(\"time\")];print(f\"$p: {len(d[\\\"data\\\"])} rows | {min(ts)} -> {max(ts)}\")"; done'
```
Confirm: every pair spans to **2026-06-25**; **peth has rows after 2026-06-09** (refactor had 0); public
`http://54.183.150.92:3000` returns HTTP 200. Regression check: `curl .../api/v1/crypto-test/newyork` still
returns data.

### Step 5 — Report
Per-pair source (5 reference + pbtc refactor-fallback), the peth before/after-June-8 win, and the honest
caveats: (a) reference = golden but pbtc crashes it (fallback used); (b) this is a **stopgap correct view**
— the refactor still needs the Blocker #1 fix (F-057) to natively match.

## ROLLBACK
`ssh oasusserver "cp /home/admin/dashboard2/data/rows_refactor_backup_<TS>/*.csv /home/admin/dashboard2/data/rows/"`

## SESSION END (R8/R10/R11/R12)
Update `docs/ECC/PROGRESS.md` (session entry) + `docs/main_crypto/` mirror; file a finding only if something
new is learned. No test ladder needed (no engine code changed) — but state that explicitly. Do NOT commit
secrets; workspace git is local-only (commit locally if desired).

## DO NOT
- Modify `reference_main_crypto/` or `main_crypto/` engine code (R13/R5).
- Try to "fix" the pbtc AQ crash or the peth freeze here — that's separate Blocker #1 / AQ work (F-057).
- Rebuild/restart the dashboard2 containers (backend reads CSVs live).
