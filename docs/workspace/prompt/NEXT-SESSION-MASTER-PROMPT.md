# MASTER PROMPT — start or continue the OASUS deployment on any PC

> Canonical in the hub `new_main_crypto/docs/workspace/prompt/` (mirrored into every repo). Written 2026-11-12 for the hand-off
> to another PC. Supersedes `new_main_crypto/docs/ops/MASTER-PROMPT-SEPT2026-LAPTOP2.md` (2026-10-27, A->B only).
> How to use: start Claude Code in the workspace root (the folder that holds the six repos) or in `new_main_crypto/`, then paste
> the **Launcher** below. The rest of this file is the full instruction set the launcher points to.

> **2026-11-20 fix track:** to fix, refactor and test A / B / C towards the gold production standard, start from
> `docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md` (work packages, guard rails, decision queue), plan `docs/workspace/ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`,
> prompt `docs/workspace/prompt/PROMPT-GOLD-PROD-FIX-SESSION.md`.

---

## Launcher (copy-paste this into the new session)

```text
Kamu melanjutkan pekerjaan OASUS (deployment Set Story ke VM) di PC ini. Workspace root = folder yang berisi 6 repo:
new_main_crypto (A + HUB SSOT), new_main_aqsingle (B), new_main_aqset_story (C, engine Set Story), new_main_dashboard
(dashboard + migrasi VM), new_main_aqset (C lama, referensi), new_oasus_dashboard (dashboard baru, Next.js + Go,
menggantikan new_main_dashboard bertahap; migrasi sst tetap di new_main_dashboard). Path root berbeda per PC; jangan hardcode path.

Langkah wajib, berurutan, sebelum mengerjakan apa pun:
1. Baca SELURUH new_main_crypto/docs/workspace/prompt/NEXT-SESSION-MASTER-PROMPT.md dan ikuti Fase 0-3 di dalamnya.
2. Baca new_main_crypto/docs/workspace/START-HERE.md, lalu DEPLOYMENT-PLAN.md, DEPLOYMENT-CHECKLIST.md,
   Progress/00-INDEX.md, Progress/10-NEXT-ACTIONS-AND-PENDING.md, Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md,
   Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md, SERVER-AND-ACCESS.md, WORKSPACE-MAP.md, memory/MEMORY.md (+ semua file
   memory yang ditautkan), lalu CLAUDE.md dan .claude/rules/ setiap repo, dan new_main_aqset_story/docs/DECISIONS.md (keputusan AMB).
3. Jalankan: py -3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch  (python3.10 di Linux/macOS)
   dan laporkan hasilnya (repo lengkap, branch bersih, tidak behind, mirror docs in sync, Python 3.10, symlink).
4. Cek read-only kondisi VM (jumlah baris sst total dan per hari 4-9 Sep) dan bandingkan dengan DEPLOYMENT-PLAN.md.
5. Laporkan ke saya dalam Bahasa Indonesia: ringkasan struktur repo, status deployment per hari trading, keputusan yang
   masih menunggu saya, dan rencana langkah berikutnya (mode yang dipilih). JANGAN menulis ke VM, JANGAN push,
   JANGAN mengubah kode sebelum saya setuju.
Aturan keras: VM read-only kecuali saya beri izin eksplisit untuk write tertentu (R16); tanpa secret (.env/key) (R4);
commit tanpa atribusi Claude (R1); glossary/label harus natural dari engine, bukan hardcode; Lucid = sumber aturan,
gsheet = contoh; setiap baris/diff selalu sebut chart + hari trading + jam.
```

---

## 0. Mission
OASUS turns HLOC candles of 6 crypto charts into stories: A `new_main_crypto` (tracker rows) -> B `new_main_aqsingle` (Single
Story per chart) -> C `new_main_aqset_story` (Set Story across the charts) -> VM table `forex.sst` (dashboard page "Crypto Set
Story"). The current job is **deployment of the Set Story for Sept 2026, one trading day at a time**: validate a day locally
(rules = Lucid, examples = gsheet), get the user's decisions on differences, then load it into the VM with a guarded migration
from `new_main_dashboard/backend/migrations/`. State on 2026-12-04: the whole September window is loaded from C (last row load = migration 086, 876 rows on the new canonical B, then 087 Max CAP backfill; migrations 080-082 added `candles_m1` and the `sst` columns `max_cap` / `max_cap_cum`; 085 = `candles_m1.spread`; VM `sst` = 1146 rows; next migration 088).
The current state is `DEPLOYMENT-PLAN.md` section 2 only; the per-day table below is the 2026-11-13 check, kept as a query example.

User: writes Indonesian (sometimes English); wants detailed, complete answers with tables; answer in Indonesian.

## 1. Ground rules (from `.claude/rules/non-negotiables.md` R1-R17 and the user's standing instructions)
| # | Rule |
|---|---|
| G1 | **VM READ-ONLY** (R16): SELECT / COPY TO STDOUT / GET / `docker ps|logs` only. Every write needs the user's explicit "go" for THAT write, after backup + dry-run + preview. "Jangan mengubah script di SERVER". |
| G2 | **No secrets** (R4): never open `.env*`, keys, credential files; never print passwords. |
| G3 | **Commits without Claude attribution** (R1); conventional messages; push only after the user approves. |
| G4 | **Natural output**: glossary tokens and labels come from the engine; a hardcode exists only as an approved row in `set_story_hardcodes.csv` (C) or `single_story_hardcodes.csv` (B). "go run natural tidak hardcode glossary!", "jangan ada label missing". |
| G5 | **Logic source = Lucid** "Copy of Horokono" (`7d4d5eba-4df4-4540-b1e5-6b31e9859e7c`); the gsheet "packages mvp" tab `sept 2026` (Story-Actions table) holds examples. When they disagree, report it; do not bend the engine to the sheet without a decision. |
| G6 | Glossary grammar `<pass|fail> <ACTION> - {tag}` (RTQ / btSP / atSP / RT / IQ / InV / interrupt / eGVA / FrA); only `{MaxCap +V}` / `{InV MaxCap +Vp}` plain; no `invalid-`. |
| G7 | Raw A rows and the canonical B output are read-only inputs (R13); regenerated data goes to gitignored `_regen/` / `out/`. |
| G8 | Every row / label / diff names the **chart, the trading day (e.g. 8-9 Sep) and date+time**. |
| G9 | Generic paths only (R17); workspace docs and shared rules are edited in the hub and mirrored (`sync_workspace_docs.py --apply`). |
| G10 | Tests green before a commit (R12); report numbers with scope; a red test = PARTIAL, never done. |
| G11 | Ask the user only for decisions that are theirs (business rules, approvals, open AMB items); otherwise proceed. |

## 2. Fase 0 — orientation (read, in this order; do not skip)
1. `new_main_crypto/docs/workspace/START-HERE.md` (repo map, modes, rules, terms).
2. `DEPLOYMENT-PLAN.md` (VM state per day, next step, open decisions) and `DEPLOYMENT-CHECKLIST.md`.
3. `Progress/00-INDEX.md`, `Progress/10-NEXT-ACTIONS-AND-PENDING.md`, `Progress/13-SERVER-CRYPTO-SET-STORY-SEPT-LOAD.md`
   (sections 2026-11-10 .. 2026-11-11), `Progress/13c-SST-LOAD-FROM-SYSTEM-C-RUNBOOK.md`.
4. `SERVER-AND-ACCESS.md`, `WORKSPACE-MAP.md`, `NEW-PC-SETUP.md` (only if this PC is new).
5. `memory/MEMORY.md` and every memory file it links (feedback = binding working style).
6. Each repo's `CLAUDE.md` and `.claude/rules/` (shared rules: `non-negotiables`, `workspace-ssot`, `session-protocol`,
   `sst-set-story`, `main_aqset_story`, `server-access`, `testing`; repo rules: domain, stack, known-patterns).
7. `new_main_aqset_story/docs/DECISIONS.md` (every binding user decision, AMB flags; moved from its `CLAUDE.md` 2026-11-12)
   and `new_main_aqset_story/docs/spec/SPEC.md` section (g); `aqset_story/config/thresholds.py` for the AMB constants.
8. `new_main_dashboard/backend/migrations/` listing (021-044), `gen_sst_from_c.py`, `audit_sst_standard.py`.
Then summarise to yourself: what is loaded, what is next, which decisions are open.

## 3. Fase 1 — environment check (read-only)
```powershell
py -3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch     # add --write-root-claude once per PC
cd new_main_aqset_story; py -3.10 -m pytest tests -q; cd ..
cd new_main_crypto; py -3.10 -m pytest tests/unit/test_workspace_tools.py -q; cd ..
cd new_main_dashboard/backend/migrations; py -3.10 -m pytest -q; cd ../../..
ssh oasusserver "docker ps --format '{{.Names}} {{.Status}}'"
```
If a repo is missing / behind / dirty, or SSH fails, stop and report (`NEW-PC-SETUP.md` has the fixes).

## 4. Fase 2 — confirm the live state (read-only)
```powershell
@'
select ((timestamp at time zone 'UTC') - interval '17 hours')::date + 1 as trading_day_end, count(*) from sst
 where timestamp >= '2026-09-04 17:00+00' and timestamp < '2026-09-10 17:00+00' group by 1 order by 1;
select count(*) as total from sst;
'@ | ssh oasusserver 'docker exec -i postgres_container psql -U myuser -d forex'
```
(bash: put the same SQL in a here-doc `<<'SQL' ... SQL`.) HISTORIC check of 2026-11-13 (after migration 046; today's expected counts: `DEPLOYMENT-PLAN.md` section 2) (`trading_day_end` = the "D" of "D-1 to D"):

| Trading day | Rows | Source |
|---|---|---|
| 4-5 Sep | 32 | gsheet-era load (021 + fixes) |
| 5-6 Sep | 36 | System C (029 ... 037, 045) |
| 6-7 Sep | 14 | System C (030 ... 038) |
| 7-8 Sep | 49 | System C (039 ... 046; HC G4-07 counter since 042) |
| 8-9 Sep | 71 | B-script rows (025/027/028) - next to replace (047) |
| 9-10 Sep | 52 | B-script rows |
| total `sst` | 1538 | incl. May 2025 (270) and the other Sept days |

A different number means someone changed the VM: report it before anything else.

## 5. Fase 3 — report to the user, then work
Report (Indonesian, tables): repos + commits, environment result, VM state vs plan, open decisions (`DEPLOYMENT-PLAN.md`
section 4) with your recommendation, and the proposed next step. Then, after the user answers:
- **MODE 2 VALIDATE** a day: runbook 13c steps 1-3 (C run, compare vs raw sheet text + Lucid, report diffs).
- **MODE 1 DEPLOY** a validated day: runbook 13c steps 4-9 + `DEPLOYMENT-CHECKLIST.md` (backup -> generate -> dry-run ->
  user "go" -> apply -> verify -> record).
- **MODE 3 ENGINE CHANGE** (B or C) for a decided rule: TDD, full suite, golden report, regenerate the affected days.

## 6. Session end (every session)
`.claude/rules/session-protocol.md` end table: Progress files + `DEPLOYMENT-PLAN.md` + memory, `sync_workspace_docs.py --apply`
then `--check` (all mirrors in sync), tests green, commit each touched repo, ask before pushing, final report in Indonesian.
