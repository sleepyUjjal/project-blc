#!/usr/bin/env bash
# Bootstrap a private, multi-node Clique (Proof-of-Authority) Ethereum
# network on Multipass VMs, then deploy and seed the LandRegistry contract.
#
# Requirements on the host: multipass, curl, git, tar, node/npm.
#
# Environment overrides:
#   NODES=3            number of VMs / signing nodes
#   IMAGE=24.04        Multipass image
#   CPUS=1 MEMORY=1G DISK=5G
#   CHAIN_ID=1337
#   PERIOD=5           Clique block period (seconds)
#   GETH_VERSION=1.13.15
#   SKIP_DEPLOY=1      only build and start the network
#   RECREATE=1         delete and relaunch existing VMs
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
BUILD="$ROOT/network/build"
BIN="$ROOT/network/bin"

NODES="${NODES:-3}"
IMAGE="${IMAGE:-24.04}"
CPUS="${CPUS:-1}"
MEMORY="${MEMORY:-1G}"
DISK="${DISK:-5G}"
CHAIN_ID="${CHAIN_ID:-1337}"
PERIOD="${PERIOD:-5}"
RPC_PORT="${RPC_PORT:-8545}"
P2P_PORT="${P2P_PORT:-30303}"
GETH_VERSION="${GETH_VERSION:-1.13.15}"
SKIP_DEPLOY="${SKIP_DEPLOY:-0}"
RECREATE="${RECREATE:-0}"

log()  { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }

command -v multipass >/dev/null 2>&1 || fail "multipass is not installed."
command -v curl >/dev/null 2>&1 || fail "curl is not installed."
command -v node >/dev/null 2>&1 || fail "node is not installed."

vm_name() { echo "lr-node$1"; }

vm_state() {
  multipass info "$1" --format csv 2>/dev/null | awk -F, 'NR==2 {gsub(/"/, "", $2); print $2}'
}

vm_ip() {
  multipass info "$1" --format csv 2>/dev/null | awk -F, 'NR==2 {gsub(/"/, "", $3); print $3}'
}

ensure_geth() {
  if [[ -x "$BIN/geth" ]]; then
    log "Using cached geth at ${BIN#"$ROOT"/}/geth"
    return
  fi
  local arch commit short url tmp found
  case "$(uname -m)" in
    x86_64) arch=amd64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) fail "unsupported host architecture: $(uname -m)" ;;
  esac
  command -v git >/dev/null 2>&1 || fail "git is required to resolve geth v$GETH_VERSION"

  # Go-Ethereum binaries are hosted on Gethstore, not as GitHub release assets.
  # Resolve the tag to its commit and build the canonical download URL.
  commit="$(git ls-remote --tags https://github.com/ethereum/go-ethereum "refs/tags/v${GETH_VERSION}^{}" 2>/dev/null | awk '{print $1}')"
  if [[ -z "$commit" ]]; then
    commit="$(git ls-remote --tags https://github.com/ethereum/go-ethereum "refs/tags/v${GETH_VERSION}" 2>/dev/null | awk '{print $1}')"
  fi
  [[ -n "$commit" ]] || fail "could not resolve geth tag v$GETH_VERSION"
  short="${commit:0:8}"
  url="https://gethstore.blob.core.windows.net/builds/geth-linux-${arch}-${GETH_VERSION}-${short}.tar.gz"

  log "Downloading geth v$GETH_VERSION (linux-$arch, $short)"
  mkdir -p "$BIN"
  tmp="$(mktemp -d)"
  curl -fSL "$url" -o "$tmp/geth.tar.gz"
  tar -xzf "$tmp/geth.tar.gz" -C "$tmp"
  found="$(find "$tmp" -type f -name geth | head -n1)"
  [[ -n "$found" ]] || fail "geth binary not found in downloaded archive"
  cp "$found" "$BIN/geth"
  chmod +x "$BIN/geth"
  rm -rf "$tmp"
}

launch_vms() {
  local i name state
  for ((i = 1; i <= NODES; i++)); do
    name="$(vm_name "$i")"
    state="$(vm_state "$name")"
    if [[ -n "$state" ]]; then
      if [[ "$RECREATE" == "1" ]]; then
        log "Recreating $name"
        multipass delete --purge "$name" >/dev/null 2>&1 || true
      else
        log "VM $name already exists (state: $state)"
        if [[ "$state" != "Running" ]]; then
          multipass start "$name" >/dev/null
        fi
        continue
      fi
    fi
    log "Launching $name ($IMAGE, ${CPUS}cpu, $MEMORY, $DISK)"
    multipass launch --name "$name" --cpus "$CPUS" --memory "$MEMORY" --disk "$DISK" "$IMAGE" >/dev/null
  done
}

collect_ips() {
  local i name ip deadline
  IPS=()
  for ((i = 1; i <= NODES; i++)); do
    name="$(vm_name "$i")"
    deadline=$((SECONDS + 180))
    while :; do
      ip="$(vm_ip "$name")"
      [[ -n "$ip" ]] && break
      (( SECONDS < deadline )) || fail "timed out waiting for an IP on $name"
      sleep 2
    done
    log "$name -> $ip"
    IPS+=("$ip")
  done
}

distribute() {
  local i name
  for ((i = 1; i <= NODES; i++)); do
    name="$(vm_name "$i")"
    log "Provisioning $name"
    tar -C "$BUILD/$name" -czf "$BUILD/$name.tar.gz" .
    multipass transfer "$BIN/geth" "$name:/tmp/geth" >/dev/null
    multipass transfer "$BUILD/$name.tar.gz" "$name:/tmp/node.tar.gz" >/dev/null
    multipass transfer "$SCRIPT_DIR/provision-node.sh" "$name:/tmp/provision-node.sh" >/dev/null
    multipass exec "$name" -- bash /tmp/provision-node.sh
  done
}

rpc_call() {
  local ip="$1" method="$2"
  curl -fsS -m 3 -H 'Content-Type: application/json' \
    --data "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$method\",\"params\":[]}" \
    "http://$ip:$RPC_PORT" 2>/dev/null || true
}

json_hex_to_int() {
  node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log(parseInt(JSON.parse(d).result,16))}catch(e){console.log(0)}})'
}

wait_for_network() {
  local i ip want_peers deadline block peers
  want_peers=$((NODES - 1))
  deadline=$((SECONDS + 240))
  log "Waiting for peers and block production..."
  while :; do
    local ready=1
    for ((i = 1; i <= NODES; i++)); do
      ip="${IPS[$((i - 1))]}"
      peers="$(rpc_call "$ip" net_peerCount | json_hex_to_int)"
      block="$(rpc_call "$ip" eth_blockNumber | json_hex_to_int)"
      if (( peers < want_peers || block < 1 )); then
        ready=0
      fi
    done
    (( ready == 1 )) && break
    if (( SECONDS >= deadline )); then
      log "Network did not fully converge in time; check 'npm run network:status'."
      return 0
    fi
    sleep 3
  done
  log "Network is live: $NODES nodes, blocks are being sealed."
}

deploy() {
  [[ "$SKIP_DEPLOY" == "1" ]] && { log "SKIP_DEPLOY=1, not deploying."; return; }
  # shellcheck disable=SC1090
  set -a; source "$BUILD/deployer.env"; set +a
  (
    cd "$ROOT"
    log "Deploying LandRegistry to the private network"
    npx hardhat run scripts/deploy.ts --network private
    log "Seeding sample parcels"
    npx hardhat run scripts/seed.ts --network private
  )
}

main() {
  ensure_geth
  launch_vms
  collect_ips

  local ip_csv
  ip_csv="$(IFS=,; echo "${IPS[*]}")"
  log "Generating network definition (chainId=$CHAIN_ID, nodes=$NODES)"
  node "$SCRIPT_DIR/generate-network.mjs" \
    --count "$NODES" \
    --ips "$ip_csv" \
    --chain-id "$CHAIN_ID" \
    --period "$PERIOD" \
    --rpc-port "$RPC_PORT" \
    --p2p-port "$P2P_PORT"

  distribute
  wait_for_network
  deploy

  echo
  log "Done"
  echo "  RPC endpoint : http://${IPS[0]}:$RPC_PORT"
  echo "  chainId      : $CHAIN_ID"
  if [[ -f "$ROOT/deployments/private.json" ]]; then
    echo "  contract     : $(node -e "console.log(require('$ROOT/deployments/private.json').address)")"
  fi
  echo
  echo "  Start the UI : npm run frontend"
}

main "$@"
