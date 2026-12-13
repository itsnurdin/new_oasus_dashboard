# INC-004 — fx MT5 rejected as "Old version", and build 6410 refuses to start under Wine 10.0 ("debugger found")

**Date detected:** 2026-12-13
**Date resolved:** —
**Status:** OPEN (fx feed down; fix needs a new MT5 image = operator decision)
**Repo(s):** other (MT5 host `oasusserver2`, live engine `crypto_live` on the VM)
**Severity:** HIGH

## What broke

The live charts fxeth / fxbtc stopped. `crypto_live` logs `fx || len check: 0` and `BTC-USD/fx data-fetch error: 'NoneType' object
is not iterable` (later `result expired`) every minute. Found by the operator request "pastikan data live di oasus ready" during a
read-only freshness check on 2026-12-13 ~10:10 ET (no alert: the same healthcheck blind spot as INC-003).

## Impact

- `fx_ethusd_result` last row 2026-12-12 23:20 ET, `fx_btcusd_result` 23:22 ET (and their `_utcmin3/6` variants). No fx rows since.
- peth / pbtc (poly) and aeth / abtc (amarkets) kept running (candles to the live minute).
- The VM dashboard live page shows fxeth / fxbtc as stale (D52/D53 freshness strip).

## Root cause

1. The fx terminal (container `mt5-8c635bef-...`, image `mt5-trading:v1.2.1`, broker KIRAMarkets) was build 6380. On 2026-12-13
   04:52:36 UTC the connection dropped; at 04:53:14 LiveUpdate reported build 6410 and the broker refused the re-login:
   `authorization on KIRAMarkets-Server failed (Old version)` (the broker enforces 6410 now; same pattern as INC-003).
2. Recovery with the INC-003 recipe (terminal stopped, bridge relaunch) installed build 6410 (new `terminal64.exe`
   121,120,592 bytes, 15:29:08 UTC), but 6410 under the image's **Wine 10.0** stops at a modal dialog: "A debugger has been found
   running in your system. Please, unload it from memory and restart your program." (screen captured read-only with `xwd`).
3. Research (workflow `wf_4c26f082-f88`, 3 angles + adversarial verify): MetaTrader's anti-debugger check trips on Wine 10.x / 11.0
   stable; fixed upstream in Wine 11.6 (WineHQ bug 58043); MetaQuotes staff: "minimum Wine 11.7 set with Windows 11"
   (mql5.com forum 523024 / 523063, 2026-12). Docker precedent: gmag11/MetaTrader5-Docker PR #44 (merged 2026-12-09): Debian
   bookworm + winehq-devel 11.10, fresh 64-bit prefix, 64-bit Windows Python for mt5linux. No source confirms build 6410 yet.

## Timeline (UTC)

- 2026-12-13 03:21: LiveUpdate downloads build 6410 files on the fx terminal (not installed: the running process predates it).
- 2026-12-13 04:52-04:53: connection lost; re-login refused "Old version". fx feed stops (last row 04:22 UTC = 23:22 ET).
- 2026-12-13 15:10: read-only diagnosis (engine logs, MT5 journal UTF-16LE, account masked).
- 2026-12-13 15:17-15:24: prefix backup (operator go "Resep INC-003"): `tar czf` streamed through the operator Mac, gpg-encrypted
  (key `oasus-mt5-backup`), written to `oasusserver:/home/admin/mt5_backups/mt5-oasusserver2-20261213T1517Z-pass1.tar.gz.gpg`
  (1,742,575,159 bytes, sha256 `d8f5e4c9...4a67` equal at both ends; decrypt test: 17,911 entries = source, plaintext sha256
  `da027e2b...ac67` equal). Nothing written on oasusserver2's disk (4.9 GB free).
- 2026-12-13 15:17: all 36 `*_result*` tables copied read-only to
  `data_source/sst_server_backups/live_result_tables_before_restart_20261213T1517Z/` (54,321 rows, `rowcounts.txt`).
- 2026-12-13 15:28:09: `kill -TERM` of the terminal process only (container, bridge, Nomad untouched).
- 2026-12-13 15:29: LiveUpdate installs build 6410; the relaunched terminal hangs on the debugger dialog. The bridge
  (`mt5.initialize()` from `crypto_live`) keeps spawning new hung instances (~140 MB each; container limit 1.37 GiB).
- 2026-12-13 15:39 and 15:43: hung instances stopped by hand (memory 1.03 GiB -> 507 MiB, 851 MiB -> 519 MiB). An automatic
  kill loop was refused by the session permission classifier and was not used.
- The planned amarkets update (same image, same Wine 10.0) was CANCELLED: it would break aeth / abtc the same way.

## Fix (proposed, needs operator go: it changes the MT5 image / Nomad job = supervisor)

New MT5 image: WineHQ devel >= 11.7 (precedent 11.10) on bookworm / trixie / noble, fresh 64-bit prefix, `winecfg -v win11`,
64-bit Windows Python + pinned `MetaTrader5` / `mt5linux` / `rpyc` / `plumbum`; prefix on a durable host volume (INC-003
follow-up 3); re-login the broker account in the new prefix; test on fx first, then amarkets before AMarkets enforces 6410.
`crypto_live` restarts once after the history sync (INC-003 follow-up 6).

## Open risks

- Hung instances keep piling up while the bridge retries (manual stop needed until the fix; an OOM kill inside the container is
  likely to take one terminal instance, not the container).
- amarkets (oasusserver3) is still build 6380 under Wine 10.0, authorized, but LiveUpdate offers 6410 since 2026-12-13 10:20:
  when AMarkets enforces 6410, aeth / abtc stop and cannot recover on the current image.

## Lessons

- An MT5 "Old version" recovery now also needs a Wine check: build >= 6274 needs Wine >= 11.6 (staff: 11.7 + Windows 11).
- `xwd -root` + a stdlib XWD->PNG converter shows a hung Wine dialog read-only (no VNC credentials needed).
