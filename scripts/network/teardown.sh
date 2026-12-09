#!/usr/bin/env bash
# Delete every VM that belongs to the private network.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
BUILD="$ROOT/network/build"

command -v multipass >/dev/null 2>&1 || { echo "multipass is not installed."; exit 1; }

NAMES=()
if [[ -f "$BUILD/ips.txt" ]]; then
  while read -r name _; do
    [[ -n "$name" ]] && NAMES+=("$name")
  done < "$BUILD/ips.txt"
else
  NAMES=(lr-node1 lr-node2 lr-node3)
fi

for name in "${NAMES[@]}"; do
  echo "Deleting $name"
  multipass delete --purge "$name" >/dev/null 2>&1 || echo "  (not found, skipped)"
done

rm -rf "$BUILD"
echo "Network VMs removed."
