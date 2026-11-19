#!/usr/bin/env bash
# Prints a JSON array of the components (services/*, gateway, frontend) that
# need building. Used by CI to build only what changed.
# Usage: scripts/changed-services.sh <base-sha>
set -euo pipefail

ALL=$(ls -d services/*/ | sed 's#/$##'; echo gateway; echo frontend)
BASE="${1:-}"

emit() { printf '%s\n' "$1" | jq -R . | jq -sc 'map(select(length>0))'; }

# No usable base (first push, new branch): build everything.
if [[ -z "$BASE" || "$BASE" =~ ^0+$ ]] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  emit "$ALL"; exit 0
fi

CHANGED=$(git diff --name-only "$BASE" HEAD)

# Shared files changed: rebuild everything.
if grep -qE '^(template/|scripts/|\.github/workflows/)' <<<"$CHANGED"; then
  emit "$ALL"; exit 0
fi

OUT=""
for dir in $ALL; do
  if grep -q "^${dir}/" <<<"$CHANGED"; then OUT+="$dir"$'\n'; fi
done
emit "$OUT"
