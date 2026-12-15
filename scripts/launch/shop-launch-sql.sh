#!/bin/zsh
# Build the launch-day SQL file: every migration this commit adds over the
# base (default origin/main), in filename order, in one file.
#
#   scripts/launch/shop-launch-sql.sh [base] > /tmp/launch-day.sql
#
# Writes to stdout only. It never connects to a database. Apply the result
# with `psql -1 -v ON_ERROR_STOP=1 -f` (one transaction) only as the Shop
# launch runbook says: docs/blacqlist/launch/shop-launch-runbook.md.
set -eu
BASE=${1:-origin/main}
cd "$(git rev-parse --show-toplevel)"
HEAD_SHA=$(git rev-parse --short=8 HEAD)
BASE_SHA=$(git rev-parse --short=8 "$BASE")
files=(${(f)"$(git diff --name-only --diff-filter=A "$BASE"...HEAD -- supabase/migrations | sort)"})
if (( ${#files} == 0 )) || [[ -z "${files[1]}" ]]; then
  echo "no new migrations between $BASE and HEAD" >&2
  exit 1
fi
newest_base=$(git ls-tree --name-only "$BASE" supabase/migrations/ | sort | tail -1)
if [[ "${files[1]:t}" < "${newest_base:t}" ]]; then
  echo "refusing: ${files[1]:t} sorts before the base's newest migration ${newest_base:t}" >&2
  exit 2
fi
echo "-- Launch-day migrations: ${#files} files new on $HEAD_SHA over $BASE ($BASE_SHA), in order."
echo "-- Built by scripts/launch/shop-launch-sql.sh. Apply in one transaction: psql -1 -v ON_ERROR_STOP=1 -f"
for f in $files; do
  echo
  echo "-- ==== ${f:t} ===="
  cat "$f"
done
echo "${#files} migrations from $BASE_SHA..$HEAD_SHA" >&2
