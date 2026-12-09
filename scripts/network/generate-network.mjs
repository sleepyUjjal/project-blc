#!/usr/bin/env node
/**
 * Generates a complete Clique (Proof-of-Authority) private network definition.
 *
 * It deterministically derives:
 *   - one signing account per node (funded, used to seal blocks)
 *   - one deployer account (funded)
 *   - demo owner accounts (funded)
 *   - a P2P node key per node, so peer enodes can be computed from VM IPs
 *
 * Outputs under network/build/:
 *   genesis.json, addresses.json, deployer.env, ips.txt,
 *   and node1..nodeN/ directories each containing keystore, password,
 *   static-nodes.json, nodekey.hex and a systemd unit.
 *
 * Usage:
 *   node scripts/network/generate-network.mjs \
 *     --count 3 --ips 192.168.64.10,192.168.64.11,192.168.64.12
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ethers } from "ethers";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const BUILD = path.join(ROOT, "network", "build");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const value = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      args[key] = value;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const count = Number(args.count ?? 3);
const chainId = Number(args["chain-id"] ?? 1337);
const networkId = Number(args["network-id"] ?? chainId);
const period = Number(args.period ?? 5);
const epoch = Number(args.epoch ?? 30000);
const rpcPort = Number(args["rpc-port"] ?? 8545);
const p2pPort = Number(args["p2p-port"] ?? 30303);
const gasLimit = BigInt(args["gas-limit"] ?? 30_000_000);
const KEYS_PASSWORD = args.password ?? "landregistry";

if (!Number.isInteger(count) || count < 1) {
  throw new Error("--count must be a positive integer");
}

const ips = String(args.ips ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (ips.length !== count) {
  throw new Error(
    `Expected ${count} IPs via --ips, but received ${ips.length}. ` +
      `Pass one IP per node, comma separated.`
  );
}

// --- Deterministic key derivation -----------------------------------------
function keyFromSeed(seed) {
  return ethers.keccak256(ethers.toUtf8Bytes(seed));
}

function walletFromSeed(seed) {
  return new ethers.Wallet(keyFromSeed(seed));
}

function enodeFrom(wallet, ip) {
  // publicKey is 0x04 || X(32) || Y(32); drop the 0x04 prefix.
  return `enode://${wallet.signingKey.publicKey.slice(4)}@${ip}:${p2pPort}`;
}

const nodes = [];
for (let i = 1; i <= count; i++) {
  const signerWallet = walletFromSeed(`land-registry:signer:${i}`);
  const nodeKeyWallet = walletFromSeed(`land-registry:p2p:${i}`);
  nodes.push({
    index: i,
    name: `lr-node${i}`,
    ip: ips[i - 1],
    signer: signerWallet.address,
    signerKey: signerWallet.privateKey,
    nodeKeyHex: nodeKeyWallet.privateKey.slice(2),
    enode: enodeFrom(nodeKeyWallet, ips[i - 1]),
  });
}

const deployerWallet = walletFromSeed("land-registry:deployer");
const demoWallets = [
  walletFromSeed("land-registry:demo:alice"),
  walletFromSeed("land-registry:demo:bob"),
  walletFromSeed("land-registry:demo:carol"),
];

// --- Genesis ---------------------------------------------------------------
const alloc = {};
const fund = (address, etherAmount) => {
  alloc[address.toLowerCase()] = {
    balance: "0x" + ethers.parseEther(String(etherAmount)).toString(16),
  };
};
nodes.forEach((n) => fund(n.signer, 100));
fund(deployerWallet.address, 1000);
demoWallets.forEach((w) => fund(w.address, 50));

const vanity = "0".repeat(64); // 32 bytes
const seal = "0".repeat(130); // 65 bytes
const extraData =
  "0x" + vanity + nodes.map((n) => n.signer.slice(2).toLowerCase()).join("") + seal;

const genesis = {
  config: {
    chainId,
    homesteadBlock: 0,
    eip150Block: 0,
    eip155Block: 0,
    eip158Block: 0,
    byzantiumBlock: 0,
    constantinopleBlock: 0,
    petersburgBlock: 0,
    istanbulBlock: 0,
    berlinBlock: 0,
    londonBlock: 0,
    clique: { period, epoch },
  },
  nonce: "0x0",
  timestamp: "0x0",
  extraData,
  gasLimit: "0x" + gasLimit.toString(16),
  difficulty: "0x1",
  mixHash: "0x" + "0".repeat(64),
  coinbase: "0x" + "0".repeat(40),
  baseFeePerGas: "0x0",
  number: "0x0",
  gasUsed: "0x0",
  parentHash: "0x" + "0".repeat(64),
  alloc,
};

// --- Systemd unit ----------------------------------------------------------
function systemdUnit(node) {
  const exec = [
    "/usr/local/bin/geth",
    "--datadir /opt/landregistry",
    `--networkid ${networkId}`,
    `--port ${p2pPort}`,
    "--nodiscover",
    "--http",
    "--http.addr 0.0.0.0",
    `--http.port ${rpcPort}`,
    "--http.api eth,net,web3,personal,miner,admin,txpool",
    "--http.vhosts *",
    "--http.corsdomain *",
    "--allow-insecure-unlock",
    "--syncmode full",
    `--nodekeyhex ${node.nodeKeyHex}`,
    `--unlock ${node.signer}`,
    "--password /opt/landregistry/password.txt",
    "--mine",
    `--miner.etherbase ${node.signer}`,
    "--miner.gasprice 0",
    `--miner.gaslimit ${gasLimit}`,
    "--verbosity 3",
  ].join(" \\\n    ");

  return `[Unit]
Description=Land Registry Geth node ${node.name}
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/opt/landregistry
ExecStart=${exec}
Restart=on-failure
RestartSec=3
LimitNOFILE=8192

[Install]
WantedBy=multi-user.target
`;
}

// --- Write output ----------------------------------------------------------
fs.rmSync(BUILD, { recursive: true, force: true });
fs.mkdirSync(BUILD, { recursive: true });
fs.writeFileSync(path.join(BUILD, "genesis.json"), JSON.stringify(genesis, null, 2) + "\n");

const ipLines = [];
for (const node of nodes) {
  const dir = path.join(BUILD, node.name);
  const keystoreDir = path.join(dir, "keystore");
  fs.mkdirSync(keystoreDir, { recursive: true });

  const signerWallet = new ethers.Wallet(node.signerKey);
  const keystore = await signerWallet.encrypt(KEYS_PASSWORD);
  const fileName = `UTC--${new Date()
    .toISOString()
    .replace(/[:.]/g, "-")}--${node.signer.slice(2).toLowerCase()}`;
  fs.writeFileSync(path.join(keystoreDir, fileName), keystore);

  fs.writeFileSync(path.join(dir, "password.txt"), KEYS_PASSWORD + "\n");
  fs.writeFileSync(path.join(dir, "nodekey.hex"), node.nodeKeyHex + "\n");
  fs.writeFileSync(path.join(dir, "signer.txt"), node.signer + "\n");
  fs.copyFileSync(path.join(BUILD, "genesis.json"), path.join(dir, "genesis.json"));

  const peers = nodes.filter((other) => other.index !== node.index).map((o) => o.enode);
  fs.writeFileSync(
    path.join(dir, "static-nodes.json"),
    JSON.stringify(peers, null, 2) + "\n"
  );
  fs.writeFileSync(path.join(dir, "landregistry.service"), systemdUnit(node));

  ipLines.push(`${node.name} ${node.ip}`);
}

const addresses = {
  chainId,
  networkId,
  rpcPort,
  p2pPort,
  period,
  epoch,
  rpcUrl: `http://${nodes[0].ip}:${rpcPort}`,
  nodes: nodes.map((n) => ({
    name: n.name,
    ip: n.ip,
    signer: n.signer,
    enode: n.enode,
    nodeKeyHex: n.nodeKeyHex,
  })),
  deployer: {
    address: deployerWallet.address,
    privateKey: deployerWallet.privateKey,
  },
  demoAccounts: demoWallets.map((w) => ({
    address: w.address,
    privateKey: w.privateKey,
  })),
};

fs.writeFileSync(path.join(BUILD, "addresses.json"), JSON.stringify(addresses, null, 2) + "\n");
fs.writeFileSync(path.join(BUILD, "ips.txt"), ipLines.join("\n") + "\n");
fs.writeFileSync(
  path.join(BUILD, "deployer.env"),
  `# Generated by scripts/network/generate-network.mjs\n` +
    `PRIVATE_KEY=${deployerWallet.privateKey}\n` +
    `PRIVATE_RPC_URL=http://${nodes[0].ip}:${rpcPort}\n`
);

console.log(`Network definition written to ${path.relative(ROOT, BUILD)}/`);
console.log(`  chainId     : ${chainId}`);
console.log(`  nodes       : ${nodes.length}`);
for (const n of nodes) {
  console.log(`  ${n.name.padEnd(9)} ${n.ip.padEnd(15)} signer ${n.signer}`);
}
console.log(`  deployer    : ${deployerWallet.address}`);
console.log(`  demo owners : ${demoWallets.map((w) => w.address).join(", ")}`);
