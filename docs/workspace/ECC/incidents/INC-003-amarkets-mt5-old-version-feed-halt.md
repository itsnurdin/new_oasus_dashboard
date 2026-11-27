# INC-003 — Amarkets MT5 terminal rejected as "Old version": aeth/abtc live feed halted for 4 days

**Date detected:** 2026-11-23
**Date resolved:** 2026-11-24
**Status:** RESOLVED (feed and history restored). Follow-ups are still open, see Prevention.
**Repo(s):** other (live engine `crypto_live` on `oasusserver`, MT5 hosts `oasusserver2` / `oasusserver3`)
**Severity:** HIGH (live VM data was wrong: 2 of 6 pairs had no results for 4 days)

No secret value is written in this file. Account numbers, passwords and `.env` values are deliberately left out.

## What broke

The user reported: "aeth stopped out halt". From 2026-11-19 19:38 UTC the live engine `crypto_live` on `oasusserver` got
`None` from the Amarkets MT5 bridge on every bar. Its log showed `ETH-USD/BTC-USD amarkets || len check: 0` and
`[ERROR-CATCH] .../amarkets data-fetch error: 'NoneType' object is not iterable` (`/app/main2.py:396`, `getDataHloc`).
`amarkets_ethusd_result` and `amarkets_btcusd_result` (and `_utcmin3` / `_utcmin6`) stopped at `2026-11-19 11:24` (NY).
poly and fx kept running.

## Impact

- aeth and abtc had no live results from 2026-11-19 14:24 to 2026-11-24 00:58 UTC, about 4.4 days. The live table and
  dashboard showed aeth/abtc halted.
- After the first recovery the engine's start-up bundle had been built from history that was not fully synced yet, so
  20-23 Nov still had 0 aeth/abtc rows (fx had 28-128 per day). The second restart fixed this.
- fx (fxeth/fxbtc) and poly (peth/pbtc) were not affected.
- `healthcheck.py` reported HEALTHY the whole time, which is why the outage went unnoticed.

## Root cause

1. The MT5 terminal on `oasusserver3` (Nomad job `mt5-oasusserver3`, image `mt5-trading:v1.2.1`, Wine) was
   build 5574 from the 2026-02-05 install. LiveUpdate had only updated MetaEditor and the tester (2026-09-26), never
   `terminal64.exe`.
2. On 2026-11-19 19:38:07 UTC the connection to `AMarkets-Demo` dropped. At 19:38:08 LiveUpdate reported that build 6230
   was available, and the broker rejected the re-login with `authorization on AMarkets-Demo failed (Old version)`. The
   broker now enforces build 6230 as a minimum.
3. The bridge (mt5linux, port 8001) then had no authorized terminal: `initialize()` gave
   `(-6, 'Terminal: Authorization failed')` and `copy_rates_from_pos` gave `None`.
4. Detection gap: `healthcheck.py` judges "amarkets/fx" freshness together. Fresh fx data masked the dead amarkets feed.

Why fx survived: fx uses its own terminal on `oasusserver2`, logged in to a different broker
(KIRAMarkets-Server). That broker does not enforce the build. The fx terminal is not on 6230 either: LiveUpdate there
offers 6230 every day. It carries the same latent risk.

## Timeline (UTC)

- 2026-02-05 10:13: MT5 container on oasusserver3 deployed with build 5574.
- 2026-11-19 19:38: AMarkets connection lost, re-login rejected ("Old version"). aeth/abtc stop.
- 2026-11-23 15:19, 16:12, 2026-11-24 00:23: `crypto_live` restarted or recreated by someone else. That had no effect,
  because the cause was upstream.
- 2026-11-23 16:xx: read-only diagnosis. Engine `len 0`, bridge auth failed, MT5 journal shows "Old version".
- 2026-11-23/24: workflow recon plus a 4-lens council review produced the plan. The Wine prefix lives inside the Nomad
  alloc dir, and any alloc replacement wipes it, so the plan ruled out a Nomad redeploy or restart.
- 2026-11-23 23:47 to 2026-11-24 00:24: prefix backed up twice (17,840 entries each). A restore test matched the
  hashes. A gpg-encrypted off-host copy went to `oasusserver:/home/admin/mt5_backups/`, its sha256 matched and a
  decrypt test passed.
- 2026-11-24 00:53: UI opened through an SSH tunnel. The MQL5 chat panel looped under Wine and spammed the journal
  (76k lines). The terminal used about 1.2 GiB of the 1.37 GiB container limit and the UI froze.
- 2026-11-24 00:57:41: `kill -TERM` sent to the frozen terminal (Wine process name `main`), with approval. It exited in
  2 s. The container and alloc were untouched (PID 1 is `s6-svscan`).
- 2026-11-24 00:58:15: the terminal was relaunched through the bridge and LiveUpdate applied the pending update
  (`51 files updated`, `build 6230 started`, `authorized on AMarkets-Demo`). New `terminal64.exe` sha256 starts with
  `b1bace5fa61f`, 121,825,288 bytes.
- 2026-11-24 00:58: the engine is ingesting amarkets again, but 20-23 Nov are still empty (start-up bundle built before
  the history sync finished at 00:58:56).
- 2026-11-24 01:04: the 18 result tables were backed up (COPY, row counts 18/18 matched) to
  `data_source/sst_server_backups/live_result_tables_before_restart_20261124T0104Z/`.
- 2026-11-24 01:08:26: `crypto_live` restarted, with approval. All six pairs re-bundled from 46,083 bars.
- 2026-11-24 01:14: verified. aeth/abtc per-day rows for 20-23 Nov match fx density (for example abtc 87/96/95/112 vs
  fxbtc 94/67/91/113). All six tables run to the live minute. No fetch errors since the restart.

## Fix

- Terminal on oasusserver3 updated to build 6230, by stopping the terminal so the queued LiveUpdate could install on
  relaunch. No image or job change. Alloc `2d8330ac` is still at job version 0.
- `crypto_live` restarted once, after the terminal history was complete (checked: 1,440 M1 bars per day for 18-23 Nov on
  both symbols).

## Prevention / follow-ups (OPEN)

1. **Per-platform healthcheck.** `healthcheck.py` must check amarkets and fx separately, and alert when any one is
   stale for more than 5 min. Changing this server script needs approval.
2. **Update the fx terminal on oasusserver2 to build 6230** in a planned window, with the same procedure: verified
   prefix backup, encrypted off-host copy, then update. It must not be redeployed through Nomad.
3. **Durable Wine prefix.** `/config` is a relative docker volume inside the Nomad alloc dir. Move it to a host_volume,
   and pin or rebuild the image with a current terminal. Until then any alloc replacement loses the terminal state.
4. **MT5 memory limit.** The container peaked at 86% of 1.37 GiB. Raise `MemoryMB` (now 1400) and keep the MQL5 chat
   panel closed. It loops under Wine (`MQL5.chats failed to navigate 'res://terminal64.exe/1695'`).
5. **Rotate the MT5 password.** It is visible in the terminal's process command line. Rotate it together with the launch
   change, after a second backup of the now-good prefix.
6. **Restart rule for crypto_live.** After an MT5 recovery, restart the engine only after the terminal reports
   `scanning network finished` and the bar count per day is complete. Otherwise the start-up bundle misses the gap.
7. Clean-up: duplicate `pass2.tar.gz` (1.47 GB) under `oasusserver3:/home/admin/backups/`. Keep `pass1.tar.gz` and the
   off-host `.gpg` until follow-up 3 is done.

## Recovery recipe (for next time)

1. Read only: bridge `initialize()` / `last_error()` from `crypto_live`, then the MT5 journal (UTF-16LE,
   `iconv -f UTF-16LE -t UTF-8`, mask account numbers).
2. If the journal says "Old version", back up `/config/.wine` (two passes, restore test, encrypted off-host copy).
3. Open the UI with `ssh -L 3300:<container host bind>:3000 oasusserver3` (host bind from `docker port`). The port is bound to the private IP only, and nginx basic
   auth is on.
4. `kill -TERM` the Wine `main` process, not `terminal64.exe`. The bridge relaunches it and the update applies on start.
5. Verify the build, the authorization, the bridge `copy_rates`, then restart `crypto_live` once after the history sync.

Backups: `oasusserver3:/home/admin/backups/mt5-oasusserver3-20261123T2347Z/` and
`oasusserver:/home/admin/mt5_backups/mt5-oasusserver3-20261123T2347Z-pass1.tar.gz.gpg` (key `oasus-mt5-backup`, kept
on the operator Mac). No lesson entry yet.
