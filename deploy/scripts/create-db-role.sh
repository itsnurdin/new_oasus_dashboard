#!/usr/bin/env bash
# Create the read-only Postgres role `oasus_ro` for the Go API (plan PD-1, group C2 + C4.3). Run on YOUR Mac:
#   deploy/scripts/create-db-role.sh [--apply] [<ssh-host>]        (default host: oasusserver)
# Default = DRY RUN: the whole transaction runs and is rolled back, nothing is kept, deploy/.env is not touched.
# --apply  = the same transaction is committed, then the API keys are added to deploy/.env on the VM.
# Secrets: the password is generated on the VM, never printed, never sent over ssh and never put in SQL. Postgres
# receives only a SCRAM-SHA-256 verifier (safe to log). The plain password goes only into deploy/.env (mode 600).
# Grants: SELECT on the 25 tables the Go API reads (sst, the 6 quote tables x 3 timezones, the 6 pair tables that
# are not quote tables) and nothing else. Role: LOGIN, connection limit 10, read-only transactions, 10 s statement timeout.
# Rollback (after --apply): DROP OWNED BY oasus_ro; DROP ROLE oasus_ro;  and restore the printed .env backup.
set -euo pipefail
die() { echo "create-db-role: $*" >&2; exit 1; }

apply=""
if [ "${1:-}" = "--apply" ]; then apply=1; shift; fi
[ "$#" -le 1 ] || die "usage: $0 [--apply] [<ssh-host>]"
host="${1:-oasusserver}"
[[ "$host" =~ ^[A-Za-z0-9._-]+$ ]] || die "ssh host must be a plain name"
REMOTE_DIR="${OASUS_REMOTE_DIR:-/home/admin/oasus-v2/deploy}"
ROWS_DIR="${OASUS_ROWS_HOST_DIR:-/home/admin/dashboard2/data/rows}"

TABLES="sst"
for base in poly_eurusd poly_usdcad metaq_eurusd metaq_usdcad amarkets_eurusd amarkets_usdcad; do
	TABLES="$TABLES ${base}_result ${base}_result_utcmin6 ${base}_result_utcmin3"
done
TABLES="$TABLES amarkets_btcusd_result amarkets_ethusd_result poly_btc_result poly_eth_result fx_btcusd_result fx_ethusd_result"
count="$(wc -w <<<"$TABLES" | tr -d ' ')"
[ "$count" = "25" ] || die "internal: expected 25 tables, got $count"
grant_list="$(tr ' ' ',' <<<"$TABLES")"

# shellcheck disable=SC2016  # the $ are for the REMOTE shell
remote='set -eu
umask 077
APPLY="$1"; DIR="$2"; ROWS="$3"; GRANTS="$4"
PSQL="docker exec -i postgres_container psql -U myuser -d forex -v ON_ERROR_STOP=1 -At"
[ "$($PSQL -c "select count(*) from pg_roles where rolname='"'"'oasus_ro'"'"'" </dev/null)" = "0" ] || { echo "role oasus_ro already exists; drop it first (see the header)" >&2; exit 1; }
if [ "$APPLY" = "1" ]; then
	[ -f "$DIR/.env" ] || { echo "no .env in $DIR" >&2; exit 1; }
	grep -qE "^OASUS_POSTGRES__PASSWORD=" "$DIR/.env" && { echo ".env already has OASUS_POSTGRES__PASSWORD; edit it by hand" >&2; exit 1; }
fi
pw="$(openssl rand -base64 48 | tr -d "=\n+/" | cut -c1-40)"
verifier="$(PW="$pw" python3 -c "
import base64, hashlib, hmac, os
pw = os.environ[\"PW\"].encode(); salt = os.urandom(16); it = 4096
sp = hashlib.pbkdf2_hmac(\"sha256\", pw, salt, it)
ck = hmac.new(sp, b\"Client Key\", \"sha256\").digest()
sk = hmac.new(sp, b\"Server Key\", \"sha256\").digest()
b = lambda x: base64.b64encode(x).decode()
print(\"SCRAM-SHA-256\$%d:%s\$%s:%s\" % (it, b(salt), b(hashlib.sha256(ck).digest()), b(sk)))
")"
END="ROLLBACK"; [ "$APPLY" = "1" ] && END="COMMIT"
$PSQL <<SQL
BEGIN;
CREATE ROLE oasus_ro LOGIN CONNECTION LIMIT 10 PASSWORD '"'"'$verifier'"'"';
GRANT CONNECT ON DATABASE forex TO oasus_ro;
GRANT USAGE ON SCHEMA public TO oasus_ro;
GRANT SELECT ON $GRANTS TO oasus_ro;
ALTER ROLE oasus_ro SET default_transaction_read_only = on;
ALTER ROLE oasus_ro SET statement_timeout = '"'"'10s'"'"';
ALTER ROLE oasus_ro SET idle_in_transaction_session_timeout = '"'"'15s'"'"';
ALTER ROLE oasus_ro SET search_path = public;
SELECT '"'"'check super/login/limit: '"'"' || rolsuper || '"'"'/'"'"' || rolcanlogin || '"'"'/'"'"' || rolconnlimit FROM pg_roles WHERE rolname = '"'"'oasus_ro'"'"';
SELECT '"'"'check non-SELECT grants (want 0): '"'"' || count(*) FROM information_schema.role_table_grants WHERE grantee = '"'"'oasus_ro'"'"' AND privilege_type <> '"'"'SELECT'"'"';
SELECT '"'"'check SELECT tables (want 25): '"'"' || count(DISTINCT table_name) FROM information_schema.role_table_grants WHERE grantee = '"'"'oasus_ro'"'"' AND privilege_type = '"'"'SELECT'"'"';
SELECT '"'"'check CREATE on public (want false): '"'"' || has_schema_privilege('"'"'oasus_ro'"'"', '"'"'public'"'"', '"'"'CREATE'"'"');
$END;
SQL
if [ "$APPLY" = "1" ]; then
	bak=".env.bak-$(date +%Y%m%d%H%M%S)"
	cp -p "$DIR/.env" "$DIR/$bak"
	{
		grep -vE "^(OASUS_DB_NETWORK|OASUS_POSTGRES__[A-Z_]+|OASUS_ROWS_DIR)=" "$DIR/.env"
		printf "OASUS_DB_NETWORK=postgresdb_postgres\nOASUS_POSTGRES__HOST=postgres_container\nOASUS_POSTGRES__PORT=5432\nOASUS_POSTGRES__NAME=forex\nOASUS_POSTGRES__USER=oasus_ro\n"
		printf "OASUS_POSTGRES__PASSWORD=%s\nOASUS_POSTGRES__SCHEMA=public\nOASUS_POSTGRES__SSLMODE=disable\nOASUS_ROWS_DIR=%s\n" "$pw" "$ROWS"
	} > "$DIR/.env.new"
	chmod 600 "$DIR/.env.new"
	mv "$DIR/.env.new" "$DIR/.env"
	echo "remote: role committed; .env backup $bak; keys added: OASUS_DB_NETWORK OASUS_POSTGRES__{HOST,PORT,NAME,USER,PASSWORD,SCHEMA,SSLMODE} OASUS_ROWS_DIR"
else
	echo "remote: DRY RUN rolled back; nothing kept"
fi'

ssh "$host" bash -s -- "${apply:-0}" "$REMOTE_DIR" "$ROWS_DIR" "$grant_list" <<<"$remote"
