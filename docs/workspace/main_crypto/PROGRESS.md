# Progress Log

---

## Session 2026-06-09

### Completed
- [x] Identified all main_crypto variants in filesystem
- [x] Ran V5_maincrypto pipeline (6 pairs, May 2025 → Jun 2025)
- [x] Ran V6_refmaincrypto pipeline — confirmed identical to V5 on 5-column parity
- [x] Compared orginal_main — 0% on amarkets/fx pairs (timezone -2h bug)
- [x] Compared ref_old_script — pre-generated, 0-76% (different cycles era)
- [x] Confirmed refactor_crypto (oasus_dev/main_crypto) = Python stub, not runnable
- [x] Confirmed new_main_crypto (oasus_dev/new_main_crypto) = Rust skeleton, not runnable
- [x] Built Pipeline Data dashboard page (version selector, parity %, full table)
- [x] Backend API: `/api/v1/pipeline/all?version=V5_maincrypto&date_from=...`
- [x] Documentation: README, VERSIONS, PARITY-RESULTS, HOW-TO-RUN, WARM-START-ANALYSIS, DASHBOARD-GUIDE
- [x] Data files: parity_summary.csv, sync_points.csv

### Key Findings
1. **V5 ≡ V6**: 100% identical 5-column output for all 6 pairs
2. **peth = 99%** (only pair with correct warm-start sync at row 0)
3. **Others 44-54%** due to warm-start cascade divergence at each new track
4. **orginal_main** fails aeth/abtc/fxeth/fxbtc due to -2h vs -3h timezone difference
5. **refactor_crypto** = architecture in progress (Phase 4/8) — cannot test parity yet
6. **new_main_crypto** = Rust workspace, Phase 2 skeleton

### Dashboard
- Backend running: `http://localhost:8000`
- Frontend running: `http://localhost:3000`
- Navigate: Market Views → Pipeline Data
- Version dropdown: V5, V6, orginal_main, ref_old_script
- Parity % shown per pair per version

---

## Pending / Next Steps

- [ ] Warm-start injection experiment: seed first N rows from reference CSV
- [ ] refactor_crypto parity testing (available after Phase 5-6 completion)
- [ ] new_main_crypto parity harness (available after Phase 3)
- [ ] Comparison view: side-by-side two versions diff
- [ ] MT5 live data: test with June 2026 data when warm history accumulated
