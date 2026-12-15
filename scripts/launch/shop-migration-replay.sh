#!/bin/zsh
# Prove the launch-day SQL on a local scratch Postgres before it goes near prod.
#
#   scripts/launch/shop-migration-replay.sh /tmp/launch-day.sql
#
# 1. replay_full:   every migration in this checkout, in order.
# 2. replay_launch: the base's migrations (up to the one before the launch
#                   file's first), then the launch file in ONE transaction.
# 3. Both schemas are dumped with pg_dump 17 and must be identical.
#
# Needs a local PostgreSQL 17 (default 127.0.0.1:5433, set REPLAY_PG to
# change it) and pg_dump 17 (PG_DUMP, default the Homebrew postgresql@17 one).
# Refuses any host but 127.0.0.1 or localhost. Never staging, never prod.
export PGOPTIONS="-c client_min_messages=warning"
set -u
LAUNCH=${1:?usage: shop-migration-replay.sh <launch-day.sql>}
LAUNCH=${LAUNCH:A}
REPO=$(git rev-parse --show-toplevel)
HERE=$REPO/scripts/launch
PG=${REPLAY_PG:-postgresql://$(whoami)@127.0.0.1:5433}
PD=${PG_DUMP:-/opt/homebrew/opt/postgresql@17/bin/pg_dump}
case "$PG" in
  *@127.0.0.1:*|*@localhost:*|postgresql://127.0.0.1:*|postgresql://localhost:*) ;;
  *) echo "refusing: $PG is not a local server"; exit 2 ;;
esac
[[ -f $LAUNCH ]] || { echo "no file $LAUNCH"; exit 1; }
"$PD" --version | grep -q ' 17' || { echo "need pg_dump 17 (set PG_DUMP)"; exit 1; }
WORK=$(mktemp -d)

fresh() {
  psql "$PG/postgres" -qc "DROP DATABASE IF EXISTS $1 WITH (FORCE)" &&
  psql "$PG/postgres" -qc "CREATE DATABASE $1" &&
  psql "$PG/postgres" -qc "ALTER DATABASE $1 SET search_path = \"\$user\", public, extensions" &&
  psql "$PG/$1" -q -X -v ON_ERROR_STOP=1 -f "$HERE/replay-prelude.sql" >/dev/null
}

# Apply migrations in order; stop before $2 when given (a filename).
replay() {
  local db=$1 stop=${2:-} n=0 f b src out
  fresh "$db" || { echo "could not create $db"; return 1; }
  for f in $REPO/supabase/migrations/*.sql; do
    b=${f:t}
    [[ -n $stop && ! "$b" < "$stop" ]] && break
    src=$f
    if [[ $b == 20261206000000_listing_embeddings.sql ]]; then
      # pgvector is stubbed in the prelude: plain columns, no hnsw index.
      src=$WORK/embeddings.sql
      sed -e 's/^CREATE EXTENSION IF NOT EXISTS vector.*$/-- (vector stubbed in prelude)/' \
          -e 's/extensions\.vector(1024)/extensions.vector/' \
          -e 's/USING hnsw (embedding extensions\.vector_cosine_ops)/(listing_id)/' "$f" > "$src"
    fi
    out=$(psql "$PG/$db" -q -X -v ON_ERROR_STOP=1 -f "$src" 2>&1 >/dev/null)
    if [[ $? -ne 0 ]]; then echo "FAILED at $b"; echo "$out" | grep -v NOTICE | head -8; return 1; fi
    n=$((n+1))
  done
  echo "$db: $n migrations applied"
}

first=$(grep -m1 -o '^-- ==== [0-9]*_[^ ]*\.sql' "$LAUNCH" | sed 's/^-- ==== //')
[[ -n $first ]] || { echo "the launch file has no '-- ==== <migration>' markers"; exit 1; }
count=$(grep -c '^-- ==== [0-9]*_.*\.sql ====' "$LAUNCH")

replay replay_full || exit 1
replay replay_launch "$first" || exit 1
out=$(psql "$PG/replay_launch" -q -X -1 -v ON_ERROR_STOP=1 -f "$LAUNCH" 2>&1 >/dev/null)
if [[ $? -ne 0 ]]; then echo "LAUNCH FILE FAILED (rolled back):"; echo "$out" | grep -v NOTICE | head -12; exit 1; fi
echo "replay_launch: launch file applied in one transaction ($count migrations, first $first)"

dump() { "$PD" -s "$PG/$1" | grep -v -e '^--' -e '^\\restrict' -e '^\\unrestrict' > "$WORK/$1.sql"; }
dump replay_full; dump replay_launch
d=$(diff "$WORK/replay_full.sql" "$WORK/replay_launch.sql" | wc -l | tr -d ' ')
if [[ $d -ne 0 ]]; then
  echo "SCHEMAS DIFFER ($d diff lines). First lines:"
  diff "$WORK/replay_full.sql" "$WORK/replay_launch.sql" | head -20
  exit 1
fi
echo "PASS: identical schema, with grants ($(wc -l < "$WORK/replay_full.sql" | tr -d ' ') dump lines)"
rm -rf "$WORK"
