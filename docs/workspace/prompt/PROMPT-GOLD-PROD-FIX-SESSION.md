# PROMPT - fix session: gold production standard A / B / C (track of 2026-11-20)

> Canonical in the hub `new_main_crypto/docs/workspace/prompt/` (mirrored). Use it for every session of the fix track.
> Plan (sessions S1-S15, gates, risks): `docs/workspace/ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`.
> Work packages + decision queue: `docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md`.
> Working from another PC: use the full master prompt `docs/workspace/prompt/MASTER-PROMPT-GOLD-PROD-FIX-ANY-PC.md` (pull + sync first).
> How to use: start Claude Code in the workspace root (the folder that holds the six repos), paste the **Launcher**, then the
> **session block** of the session you run (S1..S15). The launcher alone also works: it picks the next TODO session.

---

## Launcher (copy-paste)

```text
Lanjutkan track "gold prod standard 2026" untuk repo A (new_main_crypto), B (new_main_aqsingle), C (new_main_aqset_story-).
Path root berbeda per PC; jangan hardcode path absolut.

Wajib sebelum mulai, berurutan:
1. Baca SELURUH new_main_crypto/docs/workspace/ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md (rencana S1-S15 + status),
   lalu new_main_crypto/docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md (paket kerja, guard rail, decision queue),
   lalu laporan detail di new_main_aqset_story-/docs/reports/: code_quality_and_logic_audit_20261120.md dan
   logic_findings_detail_20261120.md, plus CLAUDE.md + .claude/rules/ tiap repo yang disentuh.
2. Jalankan bootstrap workspace (python3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch) dan ukur ulang
   baseline (PLAN bagian 2): test count, mypy count, month C 897 baris, B CSV. Simpan artefak "before" di scratchpad.
3. Pilih sesi TODO pertama di PLAN bagian 8 (atau sesi yang saya sebut), sebutkan paket kerjanya, lalu kerjakan.

Aturan keras:
- Output engine harus byte-identical (C: month CSV 897 baris; A/B: 6 CSV B hasil regenerate via A = data_source/rows_sept_nmc_newaq_full_B),
  KECUALI paket Wave 2 (producer feed C): satu producer per commit, diff September per baris (chart + hari trading + jam),
  cocokkan dengan sheet 'sept 2026' (live, termasuk strikethrough), lalu TANYA saya sebelum commit perubahan baris.
- TDD; /verify sebelum commit kode; commit conventional TANPA atribusi Claude; git pull --ff-only lalu push semua repo yang disentuh.
  Jangan git rebase / pull --rebase / checkout -- <path> / reset --hard / force push.
- VM read-only, kecuali migrasi sst untuk perubahan baris C yang saya setujui: backup -> dry-run -> apply -> verify (migrasi berikutnya 066).
- Jangan buka .env / key / credential. Tanpa path absolut di docs. Lucid = aturan, sheet = contoh; glossary natural, tidak hardcode.
- Jangan melemahkan golden test / parity test tanpa keputusan saya.
- Hemat token: workflow kecil (maks 4 agent), sonnet/haiku untuk pengecekan, satu run berat per sub-agent.
- Di akhir: update tracker di HANDOFF bagian 7 + PLAN bagian 8 + docs/PROGRESS.md repo + hub ECC/PROGRESS.md,
  sync mirror (sync_workspace_docs.py --apply/--check; di Mac ini pakai --root symlink karena folder C bernama new_main_aqset_story-),
  commit + push semua repo.
Laporkan ke saya dalam Bahasa Indonesia: paket yang selesai, angka before/after (test, mypy, ruff, coverage),
bukti byte-identical, keputusan yang masih saya perlu ambil (D-n), dan sesi berikutnya.
```

---

## Session blocks (paste after the launcher)

### S1 - tooling (all repos)
```text
Sesi S1: Wave 0 (W0-1..W0-5). Tambah ruff/mypy/coverage config + baseline mypy (C 104, B 20, A 26) + script cek baseline,
pyproject B (hapus sys.path hack di tests/conftest.py), .gitignore cache, pre-commit, GitHub Actions CI (ruff, mypy-baseline,
pytest; golden job workflow_dispatch saja), strip BOM C. Tidak ada perubahan logic; semua test = baseline.
```

### S2 - C types
```text
Sesi S2: C-Q1 + C-Q3. Perbaiki error mypy C per batch file (btsp_common, egva, derive_egva, fsp, interrupt_common, sisanya),
ganti Any dengan tipe nyata, __all__ di feed/derive.py, rename bentrok egva_triggers. Turunkan baseline tiap commit.
Gate: month C byte-identical setiap batch.
```

### S3 - C structure
```text
Sesi S3: C-Q2 (observer StepTrace, bukan list mutable di dataclass frozen), C-Q4 (split classify_detections, regen_g5),
C-Q5 (Runner Protocol + ExecMode enum), C-Q9 (split thresholds.py, re-export nama lama), C-Q10 (logging engine + --verbose),
C-Q11 (tools jadi modul, except spesifik). Gate: month byte-identical, tidak ada fungsi > 50 baris.
```

### S4 - C completeness + performance
```text
Sesi S4: C-Q6 (test rule coverage + test writer: setiap attr yang dibaca processor harus punya writer; daftar KNOWN_UNWRITTEN
eksplisit), C-Q7 (index event per menit + benchmark run bulan), C-Q12 (hypothesis: purity reducer, monotonic menit,
begin_minute idempotent). Gate: month byte-identical dan lebih cepat.
```

### S5 - C latent code fixes
```text
Sesi S5: Wave 2b C-F1..C-F6 + C-Q8. Setiap fix: test dulu, lalu month diff. Diharapkan 0 baris berubah; jika ada baris
berubah, STOP dan laporkan per baris (chart + hari trading + jam) sebelum commit.
```

### S6-S8 - C producers (Wave 2)
```text
Sesi S6 (atau S7/S8): producer feed C sesuai PLAN bagian 4. Mulai dengan menanyakan keputusan yang memblokir (D-1 untuk C-L1,
D-7 untuk C-L7, D-8 untuk C-L8, D10 untuk C-L6). Per producer: test level-feed (bukan attr di-set manual), hapus entri dari
KNOWN_UNWRITTEN, run bulan, tabel diff per baris (chart + hari trading + jam, before/after status + glossary), cek sheet live,
tanya saya. Setelah "go": AMB di DECISIONS.md + thresholds.py + SPEC (g), golden test sesuai keputusan, migrasi sst 066+
(backup -> dry-run -> apply -> verify, Sept C = VM), update DEPLOYMENT-PLAN.
```

### S9-S11 - B
```text
Sesi S9 (S10/S11): Wave 3 sesuai PLAN. B-W1 (reset lengkap via _init_run_state) dulu, lalu RuleConfig frozen dengan preset
PROD/ORACLE_PARITY, hapus monkey-patch, pindah dead_ports ke tests, mypy 0, label tuple+enum, deque, snapshot tanpa deepcopy,
split _process + rule table zona, typed sub-state. Gate tiap commit: 6 CSV B regenerate via A byte-identical + suite di dua preset.
```

### S12-S14 - A
```text
Sesi S12 (S13/S14): Wave 4 sesuai PLAN. except spesifik + logging, keputusan D-11 isDone, mypy 0, FROZEN_WINDOWS, snapshot
iterasi tracker, Settings.from_env + _paths, characterisation test D-013, lalu pecah god function satu per commit
(transition -> Magroute -> tracker_loop -> variables -> run_aq_pass). Gate tiap commit: 6 CSV B byte-identical + pytest A.
```

### S15 - close-out
```text
Sesi S15: re-audit kecil A/B/C (maks 4 agent sonnet) terhadap G1-G11 di HANDOFF bagian 2, beri nilai baru, tulis
docs/reports/gold_prod_reaudit_<date>.md di C, update PLAN + HANDOFF, commit + push semua repo.
```
