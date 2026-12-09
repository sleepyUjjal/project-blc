# Land Registry on a Private Ethereum Network

A complete decentralized land registry (DApp). A Solidity smart contract records
parcels, owners and the chain of title. The blockchain is a **real multi-node
Ethereum network** you spin up locally with **Multipass**: each lightweight VM
runs a **Geth** node and the nodes seal blocks together using **Clique
Proof-of-Authority**. No testnet, no cloud, no external services — everything
runs on your machine.

```
                         ┌──────────────────────── Host ────────────────────────┐
                         │  React UI (Vite)  ── MetaMask (EIP-1193)              │
                         │  Hardhat  ── deploy / test / seed                     │
                         └───────────────┬──────────────────────────────────────┘
                                         │ JSON-RPC  http://<vm-ip>:8545
             ┌───────────────────────────┼───────────────────────────┐
             ▼                           ▼                           ▼
      ┌─────────────┐   P2P      ┌─────────────┐   P2P      ┌─────────────┐
      │  lr-node1   │◀──────────▶│  lr-node2   │◀──────────▶│  lr-node3   │
      │ geth+Clique │            │ geth+Clique │            │ geth+Clique │
      │ (VM)        │            │ (VM)        │            │ (VM)        │
      └─────────────┘            └─────────────┘            └─────────────┘
         signer                     signer                     signer
                         LandRegistry.sol lives on this chain
```

Each node is an independent Geth process in its own VM, connected by static
peers. Transactions submitted from the UI are broadcast to the nodes and only
become final once the Clique signers seal them into blocks.

## Features

- **Role-based registry** — an `admin` manages registrars; registrars register
  parcels, approve transfers and handle disputes; owners hold title.
- **Multi-party transfer workflow** — a sale completes only after the buyer
  accepts *and* a registrar verifies it, so ownership cannot be moved by one
  party alone.
- **Immutable chain of title** — every parcel keeps its full ownership history
  on-chain.
- **Dispute handling** — registrars can freeze a disputed parcel and block any
  transfer until it is resolved.
- **Deed references** — each parcel stores an IPFS CID / document hash that the
  owner or a registrar can update.
- **Full UI** — connect MetaMask, register parcels, initiate/approve transfers,
  manage disputes, and verify titles by parcel id or survey number.

## Repository layout

```
contracts/LandRegistry.sol      Smart contract
test/LandRegistry.test.ts       Hardhat test suite (17 tests)
scripts/
  deploy.ts                     Deploy + write deployment info to the frontend
  seed.ts                       Register sample parcels
  export-frontend.ts            Copy ABI + deployment into frontend/src
  network/
    bootstrap.sh                Create VMs, install geth, start network, deploy
    generate-network.mjs        Deterministic genesis, keys, peers, systemd units
    provision-node.sh           Runs inside each VM (init datadir, start service)
    status.sh                   Show peers / block height per node
    teardown.sh                 Delete the network VMs
frontend/                       React + Vite + ethers UI
network/                        Generated at runtime (genesis, keys, VMs) — gitignored
```

## Prerequisites

- **Multipass** (`sudo snap install multipass`) with your user able to run
  `multipass` without sudo (add yourself to the `multipass` group and re-login).
- **Node.js** 18+ and npm.
- **MetaMask** (or any EIP-1193 wallet) for the UI.

## Quick start (multi-node network)

```bash
# 1. Install Hardhat toolchain
npm install

# 2. Build the network: launch 3 VMs, install geth, start Clique,
#    deploy the contract and seed sample parcels.
npm run network:up

# 3. Start the UI (separate terminal)
npm run frontend          # http://localhost:5173
```

`network:up` is idempotent-ish: it reuses existing VMs, regenerates the network
definition, restarts the nodes, and deploys. Use `RECREATE=1 npm run network:up`
to rebuild the VMs from scratch.

### Connect MetaMask

The bootstrap writes `network/build/addresses.json` with the RPC URL, chain id,
and every generated account. Add the network to MetaMask:

| Field        | Value                                  |
| ------------ | -------------------------------------- |
| RPC URL      | `http://<lr-node1-ip>:8545`            |
| Chain ID     | `1337`                                 |
| Currency     | ETH                                    |
| Block explorer | leave empty                          |

Then import the accounts you need from `network/build/addresses.json`:

- `deployer` — admin **and** registrar. Use it to register parcels, approve
  transfers and manage registrar roles.
- `demoAccounts[0..2]` — funded land owners. Use one to initiate a transfer, and
  another as the buyer to approve it.

> The RPC URL and chain id are also written automatically into
> `frontend/src/deployment.json` on every deploy, so the UI connects to the right
> network.

### Watch the network

```bash
npm run network:status      # peers + block height for each VM
npm run network:down        # delete all network VMs
```

## Quick start (single node, no Multipass)

For fast iteration on the contract or UI without VMs:

```bash
npx hardhat node                 # terminal 1 — chain id 31337
npm run deploy:local             # terminal 2 — deploys + updates the frontend
npm run seed:local
npm run frontend                 # terminal 3
```

Import any Hardhat test account printed by `npx hardhat node` into MetaMask and
add a network with RPC `http://127.0.0.1:8545`, chain id `31337`.

## Testing

```bash
npm test
```

The suite covers deployment and role management, parcel registration and
validation, document updates, disputes, and the full buyer+registrar transfer
workflow.

## How a transfer works

1. The current owner calls `initiateTransfer(landId, buyer, price)`. The parcel
   moves to `PendingTransfer`.
2. The buyer calls `approveTransferAsBuyer(requestId)`.
3. A registrar calls `approveTransferAsRegistrar(requestId)`. When both
   approvals exist, ownership is written to the buyer, the parcel returns to
   `Registered`, and the buyer is appended to the chain of title.

Either party can `cancelTransfer` (the seller or any registrar), which reopens
the parcel. A dispute (`flagDispute`) freezes the parcel; `resolveDispute`
restores it.

## Contract API (summary)

| Function | Access | Purpose |
| --- | --- | --- |
| `addRegistrar` / `removeRegistrar` | admin | Manage the registrar set |
| `registerLand` | registrar | Create a parcel and title |
| `updateDocument` | owner / registrar | Update the deed reference |
| `initiateTransfer` | owner | Start a sale |
| `approveTransferAsBuyer` | buyer | Buyer consent |
| `approveTransferAsRegistrar` | registrar | Registrar consent + finalize |
| `cancelTransfer` | seller / registrar | Abort an open transfer |
| `flagDispute` / `resolveDispute` | registrar | Freeze / restore a parcel |
| `getLand`, `getAllLands`, `getOwnershipHistory`, `getTransfersForLand`, `verifyOwnership` | anyone | Read-only views |

## Configuration

Set these environment variables before `npm run network:up`:

| Variable | Default | Meaning |
| --- | --- | --- |
| `NODES` | `3` | Number of VMs / signing nodes |
| `CHAIN_ID` | `1337` | Private chain id |
| `PERIOD` | `5` | Clique block time (seconds) |
| `GETH_VERSION` | `1.13.15` | Pinned because it supports Clique |
| `IMAGE` | `24.04` | Multipass image |
| `CPUS` / `MEMORY` / `DISK` | `1` / `1G` / `5G` | VM sizing |
| `SKIP_DEPLOY` | `0` | `1` = only build/start the chain |
| `RECREATE` | `0` | `1` = delete and relaunch VMs |

## Troubleshooting

- **`multipass` permission denied** — add your user to the `multipass` group and
  re-login (`sudo usermod -aG multipass "$USER"`).
- **No blocks being sealed** — Clique needs a majority of signers online. With 3
  nodes at least 2 must be up; check `npm run network:status`.
- **MetaMask rejects the VM IP over HTTP** — some wallet versions only allow
  `http://` for localhost. Forward the port on the host and use localhost
  instead:
  `socat TCP-LISTEN:8545,fork TCP:<node1-ip>:8545`, then point the wallet at
  `http://127.0.0.1:8545` (chain id still `1337`).
- **`npm install` skipped dev dependencies** — if `NODE_ENV=production` is set in
  your shell, run `npm install --include=dev` (both at the root and in
  `frontend/`).
- **First run is slow** — multipass downloads the VM image and the script
  downloads the pinned Geth release once (cached in `network/bin`).

## Security note

The network uses **deterministic, publicly known development keys** written to
`network/build/`. This is intended for local coursework and demos only. Never
reuse these keys or this genesis on a public network.
