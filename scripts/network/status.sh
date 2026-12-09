#!/usr/bin/env bash
# Show the health of every node in the private network.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
BUILD="$ROOT/network/build"
RPC_PORT="${RPC_PORT:-8545}"

[[ -f "$BUILD/ips.txt" ]] || { echo "No network found. Run 'npm run network:up' first."; exit 1; }

rpc_call() {
  local ip="$1" method="$2"
  curl -fsS -m 3 -H 'Content-Type: application/json' \
    --data "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$method\",\"params\":[]}" \
    "http://$ip:$RPC_PORT" 2>/dev/null || true
}

hex_to_int() {
  node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log(parseInt(JSON.parse(d).result,16))}catch(e){console.log("down")}})'
}

printf '%-10s %-16s %-8s %-8s\n' "NODE" "IP" "PEERS" "BLOCK"
printf '%-10s %-16s %-8s %-8s\n' "----" "--" "-----" "-----"
while read -r name ip; do
  [[ -z "$name" ]] && continue
  peers="$(rpc_call "$ip" net_peerCount | hex_to_int)"
  block="$(rpc_call "$ip" eth_blockNumber | hex_to_int)"
  printf '%-10s %-16s %-8s %-8s\n' "$name" "$ip" "$peers" "$block"
done < "$BUILD/ips.txt"
