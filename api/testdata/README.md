# testdata

`rows/` is a synthetic two-row sample in the `{chart}_V5_maincrypto.csv` shape (peth only, made-up values), so
`docker compose up` serves the Pipeline Data routes without the real System B folder. It is not OASUS data. For real
data mount the B folder: `OASUS_ROWS_DIR=../../new_main_crypto/data_source/rows_sept_nmc_newaq_full_B`.
