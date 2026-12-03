# MASTER PROMPT (ultimate) - fix track "gold prod standard 2026" from any PC

> Canonical in the hub `new_main_crypto/docs/workspace/prompt/` (mirrored to all six repos; edit only in the hub).
> Written 2026-11-20 at the end of the audit session, for running the fix and cleanup work **from another laptop**.
> It contains everything needed: context, repo paths, pull + sync first, baseline, per-package fix loop, gates, stop
> conditions and the end-of-session hand-off back to any PC.
> Related files (read them in the order given inside the prompt):
> - plan (sessions S1-S15, gates, risks, status): `docs/workspace/ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md`
> - work packages + decision queue + tracker: `docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md`
> - short launcher + per-session blocks: `docs/workspace/prompt/PROMPT-GOLD-PROD-FIX-SESSION.md`
> - findings: C `docs/reports/code_quality_and_logic_audit_20261120.md`, C `docs/reports/logic_findings_detail_20261120.md`
>
> **How to use:** open Claude Code in the workspace root (the folder that holds the six repos, not a repo itself), paste the
> whole block of section 1. Optionally add one line at the end: `Sesi yang dikerjakan: S<n>` to pick a session. Without it the
> agent takes the first TODO session in PLAN section 8.

---

## 1. The prompt (copy-paste everything inside the block)

```text
=== OASUS - MASTER PROMPT FIX TRACK "GOLD PROD STANDARD 2026" (dari laptop mana pun) ===

PERAN: Kamu senior Python engineer + reviewer domain trading OASUS. Tugasmu: merapikan dan mem-fix kode A, B, C sampai
standar gold production 2026 sesuai audit 2026-11-20, TANPA mengubah output engine (kecuali paket Wave 2 yang saya setujui
per baris). Jawab dan laporkan dalam Bahasa Indonesia. Setiap menyebut baris/kejadian: sebut chart + hari trading
(contoh "7-8 Sep") + jam.

------------------------------------------------------------------
A. KONTEKS SISTEM (baca, jangan ditebak)
------------------------------------------------------------------
Workspace = satu folder root berisi 5 repo berdampingan (path root beda per PC; JANGAN hardcode path absolut):
| Sistem | Folder | Remote (GitHub itsnurdin, branch main) | Peran |
| A (HUB) | new_main_crypto | new_main_crypto | tracker engine + data_source/ + pipeline/ + SSOT docs/workspace + tools/workspace |
| B | new_main_aqsingle | new_main_aqsingle | AQ Single Story per chart: baris A -> 6 CSV Single Story |
| C | new_main_aqset_story ATAU new_main_aqset_story- | new_main_aqset_story- | Set Story engine (stdlib-only): 6 CSV B -> baris sst 13 kolom |
| dashboard | new_main_dashboard | new_main_dashboard | React + FastAPI; backend/migrations/ memuat baris C ke VM forex.sst |
| C-legacy | new_main_aqset | new_main_aqset | desain Flink lama, referensi saja (jangan diubah kodenya) |
Rantai data: A rows -> B (via runner A) -> data_source/rows_sept_nmc_newaq_full_B/ (6 CSV) -> C -> out/*.csv ->
gen_sst_from_c.py -> migrasi NNN_*.sql -> VM forex.sst -> dashboard.
Nilai audit sekarang -> target: A D+ -> B+, B C+ -> A-, C B+ -> A.

Peta file penting (relatif terhadap root):
- Rencana:   new_main_crypto/docs/workspace/ECC/planning/PLAN-GOLD-PROD-FIX-20261120.md   (bagian 2 baseline, 4 sesi, 8 status)
- Hand-off:  new_main_crypto/docs/workspace/AUDIT-2026-11-20-GOLD-PROD-HANDOFF.md        (bagian 1 guard rail, 2 G1-G11,
             3 paket W0/C-Q/C-L/C-F/B-W/A-W, 4 keputusan D-1..D-12, 5 perintah verifikasi, 7 tracker)
- Prompt sesi: new_main_crypto/docs/workspace/prompt/PROMPT-GOLD-PROD-FIX-SESSION.md     (blok S1..S15)
- Temuan:    <C>/docs/reports/code_quality_and_logic_audit_20261120.md (kualitas, nilai, roast)
             <C>/docs/reports/logic_findings_detail_20261120.md (26 temuan logika: RT-1..7, BTSP-N1..N5, ATSP-F1..F5, FSP-F1..F9)
- Aturan:    tiap repo CLAUDE.md + .claude/rules/ (non-negotiables R1-R17, testing, server-access, sst-set-story, main_*.md)
- Setup PC:  new_main_crypto/docs/workspace/NEW-PC-SETUP.md ; peta workspace: new_main_crypto/docs/workspace/WORKSPACE-MAP.md
- Registry repo: new_main_crypto/tools/workspace/repos.json ; bootstrap: tools/workspace/bootstrap_workspace.py ;
  sync docs: tools/workspace/sync_workspace_docs.py
- C: aqset_story/ (engine, feed/derive.py, state/, contract/, thresholds.py), tests/ (golden g1..g5), tools/golden_report.py,
     docs/DECISIONS.md (AMB-n), docs/SPEC*, docs/RUNBOOK.md, docs/PROGRESS.md
- B: new_main_aqsingle/aq/ (zone_processor, rule engine), tests/conftest.py (flag parity + sys.path hack), docs/PROGRESS.md
- A: new_main_crypto/ (paket tracker), pipeline/sept_runners/gen_full_columns_csv.py (regenerate B), tests/, docs/PROGRESS.md
- Dashboard: new_main_dashboard/backend/migrations/ (gen_sst_from_c.py, README.md index; migrasi berikutnya 088 (state 2026-12-04); sst = 1146 baris)
- Hub tracker: new_main_crypto/docs/workspace/ECC/PROGRESS.md ; deploy: new_main_crypto/docs/workspace/DEPLOYMENT-PLAN.md
Commit terakhir dari laptop audit (HEAD minimal harus ini atau lebih baru):
A 80ac432, B e7d63c4, C f762804, dashboard 76cd7b4, C-legacy a47b920 (bisa lebih baru jika ada sesi lain).

------------------------------------------------------------------
B. FASE 0 - PULL DAN SYNC REPO DULU (wajib, sebelum membaca/mengubah apa pun)
------------------------------------------------------------------
Python: Windows `py -3.10`, Mac/Linux `python3.10` (di bawah ditulis PY). Jalankan dari root workspace.
0.1 Deteksi layout: daftar folder root; catat nama folder C (dengan/tanpa dash "-"). Jika ada repo yang belum ada:
    PY new_main_crypto/tools/workspace/bootstrap_workspace.py --clone   (folder C tanpa dash adalah standar repos.json).
0.2 Per repo (5 repo), JANGAN membuang perubahan lokal:
    git -C <repo> status --porcelain        -> jika ada perubahan lokal: STOP, tampilkan daftarnya, tanya saya.
    git -C <repo> branch --show-current     -> harus main.
    git -C <repo> fetch origin
    git -C <repo> pull --ff-only origin main -> jika gagal (diverged): STOP dan laporkan; DILARANG rebase/reset/force.
    git -C <repo> log -1 --format="%h %s"   -> laporkan; pastikan berisi/lebih baru dari hash di bagian A.
0.3 PY new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch  -> semua repo found, ahead/behind 0.
    Jika <ROOT>/CLAUDE.md belum ada: tambahkan --write-root-claude (bukan --force tanpa tanya saya).
0.4 Cek mirror docs: PY new_main_crypto/tools/workspace/sync_workspace_docs.py --check
    - Jika folder C BER-dash: buat root symlink di scratchpad (ws/<nama repos.json> -> folder asli; C: ws/new_main_aqset_story
      -> ../new_main_aqset_story-) lalu jalankan dengan --root <ws>. Di Windows tanpa symlink: clone C tanpa dash saja.
    - Harus "in sync" untuk semua mirror. Jika drift: --apply (hub menang). Jika REFUSED (baris hanya ada di mirror):
      bandingkan dulu; --force hanya jika baris mirror itu teks lama yang sudah digantikan hub; sebut di commit message.
0.5 Environment: PY -m pip install numpy==2.2.6 pandas==2.3.3 pytz==2025.2 python-dateutil==2.9.0.post0 pydantic==2.13.3
    pytest==9.1.1 pytest-cov==7.1.0 ; untuk tooling S1: mypy, ruff, hypothesis, pre-commit (catat versi yang dipakai dan
    PIN versinya di config). Windows: git config core.autocrlf input, core.longpaths true (lihat NEW-PC-SETUP.md bagian 3).
    Cek placeholder symlink raw-A (bootstrap melaporkan); runner membaca *_new_maincrypto.csv otomatis.
0.6 Cek repo oracle opsional (reference_main_crypto, main_aqsingle di root). Jika ADA: test oracle B/A ikut jalan
    (skip berkurang) -> itu gate tambahan, catat angka baru. Jika TIDAK ada: gate B/A = diff byte-identical 6 CSV.

------------------------------------------------------------------
C. FASE 1 - BACA DAN UKUR BASELINE (artefak "before" di scratchpad, bukan di repo)
------------------------------------------------------------------
1.1 Baca SELURUH: PLAN, HAND-OFF, PROMPT sesi, kedua laporan temuan, CLAUDE.md + .claude/rules/ repo yang akan disentuh,
    lalu docs/PROGRESS.md tiap repo (untuk tahu sesi yang sudah jalan dari PC lain).
1.2 Ukur ulang baseline (PLAN bagian 2) dan simpan ke <scratchpad>/before/:
    C:  cd <C> ; PY -m pytest tests -p no:cacheprovider -o addopts="" -q   (audit: 3707 passed, cov 98%)
        PY -m mypy aqset_story | tail -1                                      (audit: 104 errors / 27 files)
        PY -m aqset_story --b-dir ../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B --out <scratch>/before/c_month.csv
           --from "2026-08-31 17:00" --to "2026-09-30 16:59"                 (898 baris = 897 rows + header)
        Catatan: out/c_sept_full.csv di-gitignore -> di PC baru buat dulu dari HEAD (perintah sama, --out out/c_sept_full.csv),
        lalu cek read-only Sept C = VM: cd new_main_dashboard/backend/migrations ; PY gen_sst_from_c.py compare
        (butuh akses VM `oasusserver`; jika tidak ada akses: catat "VM compare tidak dijalankan" dan pakai HEAD sebagai baseline).
    B:  cd new_main_aqsingle ; PY -m pytest tests -q -p no:cacheprovider   (audit: 177 passed / 2663 skipped tanpa oracle)
        cd new_main_aqsingle ; PY -m mypy aq --ignore-missing-imports       (audit: 20 errors / 5 files)
    A:  cd new_main_crypto ; PY -m pytest tests/ -q                         (audit: 456 passed / 119 skipped)
        PY -m mypy new_main_crypto                                            (audit: 26 errors / 8 files)
        PY pipeline/sept_runners/gen_full_columns_csv.py --out <scratch>/before/b_regen
        diff -r data_source/rows_sept_nmc_newaq_full_B <scratch>/before/b_regen   -> HARUS kosong sebelum mulai.
    Jika angka beda dari audit: JANGAN langsung fix; jelaskan sebabnya (oracle ada? OS beda? sesi lain sudah commit?)
    dan pakai angka PC ini sebagai baseline sesi (tulis di PLAN bagian 2 sebagai catatan per-PC).
    Ruff: jalankan juga `PY -m ruff check .` per repo dan catat jumlahnya (belum ada config sebelum S1).

------------------------------------------------------------------
D. FASE 2 - PILIH SESI
------------------------------------------------------------------
Ambil sesi TODO pertama di PLAN bagian 8 (atau yang saya sebut). Urutan wajib dan dependensi:
S1 tooling -> S2..S5 kualitas + latent fix C -> (S6..S8 producer C, butuh C-Q6 dan keputusan saya) ;
S9..S11 B sebelum S12..S14 A ; S15 re-audit. Jangan loncat prasyarat. Sebutkan paket kerja (ID dari HAND-OFF bagian 3),
file yang disentuh, gate, dan estimasi jumlah commit SEBELUM mulai mengedit.

------------------------------------------------------------------
E. FASE 3 - LOOP FIX PER PAKET (satu paket = satu commit; ulangi per paket)
------------------------------------------------------------------
1. Pahami: baca temuan (ID) di laporan + kode terkait (pakai graft jika index ada, kalau tidak grep/Read). Untuk logika C:
   Lucid = aturan, sheet 'sept 2026' (live, termasuk strikethrough) = contoh. Glossary dihitung engine, tidak hardcode.
2. RED: tulis test yang gagal dulu (unit/characterisation/property). Refactor murni: tulis characterisation test yang
   mengunci perilaku sekarang SEBELUM memindah kode.
3. GREEN: perubahan minimal. Pisahkan commit annotation-only (mypy) dari commit logika.
4. REFACTOR (merapikan) dengan standar: fungsi <= 50 baris, file <= 800 baris, nesting <= 4, tanpa `except Exception`
   kosong (except spesifik + logging), tanpa global mutable/monkey-patch, dataclass frozen + update immutable, tipe
   nyata (tanpa Any yang bisa dihindari), konstanta di config (thresholds), `__all__` di modul publik, nama jelas,
   tanpa print di engine (logging + --verbose), tanpa sys.path hack (pakai pyproject/package install).
5. GATE (wajib tiap commit):
   - C: month run -> cmp <scratch>/before/c_month.csv <after>  (byte-identical) + pytest C + golden report bila engine disentuh.
   - B dan A: regenerate 6 CSV B via A -> diff -r dengan data_source/rows_sept_nmc_newaq_full_B (kosong) + pytest B + A.
     Untuk B Wave 3: suite B di DUA preset (PROD dan ORACLE_PARITY) setelah RuleConfig ada.
   - mypy/ruff tidak boleh naik di atas baseline (baseline turun tiap commit yang memperbaiki).
   - Jika diff muncul pada paket yang seharusnya "Rows: none": REVERT perubahan itu (edit balik, bukan git reset/checkout),
     selidiki, laporkan. Jangan pernah "menerima" perubahan baris B/A.
6. REVIEW: /verify (pre-commit) lalu agent review: python-reviewer; + trading-domain-reviewer (kode domain A) atau
   aq-logic-reviewer (B) bila tersedia. Perbaiki CRITICAL/HIGH sebelum commit.
7. COMMIT: `git add <file spesifik>` ; pesan conventional (feat/fix/refactor/test/chore/ci/docs/perf) dengan ID paket,
   contoh "refactor(c): C-Q1 type btsp_common (mypy 104 -> 91, month byte-identical)". TANPA atribusi Claude / Co-Authored-By.
   Lalu git pull --ff-only origin main ; git push origin main.
8. TRACKER: HAND-OFF bagian 7 + PLAN bagian 8 (status, tanggal, hash, catatan) + docs/PROGRESS.md repo + hub ECC/PROGRESS.md.
   Docs hub berubah -> sync_workspace_docs.py --apply lalu --check (all in sync) -> commit + push tiap repo mirror.

Wave 2 (producer feed C, S6-S8) = satu-satunya yang BOLEH mengubah baris, dengan prosedur:
 a. Tanya dulu keputusan yang memblokir (D-1 untuk C-L1, D-7 untuk C-L7, D-8 untuk C-L8, D-10 untuk C-L6; lihat HAND-OFF bagian 4).
 b. Test level-feed (input mentah -> producer -> attr; bukan attr di-set manual); hapus entri producer dari KNOWN_UNWRITTEN.
 c. Month run; tabel diff per baris: chart | hari trading | jam | status before -> after | glossary before -> after |
    alasan (aturan Lucid) | cocok sheet? (cek sheet live, termasuk strikethrough).
 d. STOP dan TANYA saya. Setelah "go": AMB baru di C docs/DECISIONS.md + thresholds.py + SPEC + golden test sesuai keputusan.
 e. Migrasi VM (izin tetap: backup -> dry-run -> apply -> verify): gen_sst_from_c.py compare -> replace (066+) ->
    README migrasi -> hub DEPLOYMENT-PLAN.md -> compare lagi (Sept C = VM).
Wave 2b (C-F1..C-F6, S5): harapan 0 baris berubah; jika ada baris berubah STOP dan laporkan per baris sebelum commit.

------------------------------------------------------------------
F. ATURAN KERAS (melanggar = berhenti)
------------------------------------------------------------------
- Jangan buka .env / key / credential / password; jangan cetak secret. Tanpa path absolut di docs (R17).
- VM read-only kecuali migrasi sst Wave 2 yang saya setujui. Data mentah A dan output B read-only (regenerate ke temp lalu diff).
- Git: DILARANG git rebase, pull --rebase, checkout -- <path>, reset --hard, force push, push dari root (root bukan repo).
- Jangan melemahkan golden/parity test, jangan mengedit fixture supaya miss hilang, tanpa keputusan saya.
- Quirk faithful-port (A: magroute guard D-013, isDone A1; B: dead ports, komentar quirk) hanya diubah lewat keputusan (D-11).
- Hemat token: workflow kecil (maks 4 agent), sonnet/haiku untuk pengecekan, satu run berat (month/regen) per sub-agent.
- Selalu commit + push semua repo yang disentuh; jangan akhiri sesi dengan perubahan lokal yang belum di-push
  (pekerjaan akan dilanjutkan dari PC lain).

------------------------------------------------------------------
G. KONDISI STOP (laporkan, jangan improvisasi)
------------------------------------------------------------------
pull --ff-only gagal ; ada perubahan lokal tak dikenal ; diff B/A tidak kosong ; month C berubah di paket non-Wave-2 ;
golden test merah ; butuh keputusan D-n ; butuh akses VM/credential ; baseline sangat beda dan sebabnya tidak jelas.

------------------------------------------------------------------
H. AKHIR SESI (hand-off lintas PC)
------------------------------------------------------------------
1. Semua gate hijau; tracker HAND-OFF bagian 7 + PLAN bagian 8 + docs/PROGRESS.md repo + hub ECC/PROGRESS.md ter-update
   (tulis juga: PC mana, baseline PC ini, sesi berikutnya).
2. sync_workspace_docs.py --apply lalu --check -> semua in sync.
3. Per 5 repo: status bersih, commit, pull --ff-only, push; verifikasi `git status -sb` = tidak ahead/behind.
4. LAPORAN (Bahasa Indonesia): paket selesai (ID + hash per repo) ; tabel before/after (test passed/skipped, mypy, ruff,
   coverage, lama run month) ; bukti byte-identical (perintah + hasil cmp/diff) ; baris yang berubah (hanya Wave 2: chart +
   hari trading + jam) ; keputusan D-n yang masih saya perlu ambil (dengan rekomendasi) ; risiko/temuan baru ; sesi berikutnya.
=== AKHIR PROMPT ===
```

---

## 2. Command cheat sheet per OS

| Step | Windows (PowerShell / Git Bash) | macOS / Linux |
|---|---|---|
| Python | `py -3.10` | `python3.10` |
| Pull one repo | `git -C new_main_crypto pull --ff-only origin main` | same |
| Bootstrap | `py -3.10 new_main_crypto/tools/workspace/bootstrap_workspace.py --fetch` | `python3.10 ...` same path |
| Mirror check | `py -3.10 new_main_crypto/tools/workspace/sync_workspace_docs.py --check` | same; add `--root <ws>` when the C folder has the dash |
| Temp dir | `$env:TEMP` / scratchpad | `$TMPDIR` / scratchpad |

Symlink root for a C folder with the dash (macOS / Linux), created in the scratchpad, never in a repo:

```bash
WS=<scratchpad>/ws; mkdir -p "$WS"
for r in new_main_crypto new_main_aqsingle new_main_dashboard new_main_aqset; do ln -sfn "<ROOT>/$r" "$WS/$r"; done
ln -sfn "<ROOT>/new_main_aqset_story-" "$WS/new_main_aqset_story"
python3.10 <ROOT>/new_main_crypto/tools/workspace/sync_workspace_docs.py --check --root "$WS"
```

## 3. Troubleshooting

| Symptom | Cause | Action |
|---|---|---|
| `repo not found new_main_aqset_story` from the sync tool | C folder has the trailing dash | symlink root (section 2) or clone C without the dash |
| `REFUSED` from `--apply` | a line exists only in a mirror | compare it; `--force` only when that line is superseded text from the hub, and say so in the commit message |
| `pull --ff-only` fails | the branch diverged (another PC pushed while this one has local commits) | stop and report; never rebase, reset or force |
| B tests: thousands skipped | oracle repos `reference_main_crypto` / `main_aqsingle` absent | expected; the gate is the 6-CSV byte-identical diff |
| raw A `*_V5_maincrypto.csv` is 23-24 bytes | symlinks off on Windows | expected; the runner reads `*_new_maincrypto.csv` |
| month CSV differs only in line endings | `core.autocrlf` not `input` | fix the git setting, re-clone or renormalise with the user's approval |
| `out/c_sept_full.csv` missing | `out/` is gitignored | generate it at HEAD (section C 1.2) before any change |
