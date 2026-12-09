import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";

// Environment-driven settings for the private multi-node network.
const PRIVATE_KEY = process.env.PRIVATE_KEY ?? "";
const PRIVATE_RPC_URL = process.env.PRIVATE_RPC_URL ?? "http://127.0.0.1:8545";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    // Single in-process node used for fast contract tests.
    hardhat: {
      chainId: 31337,
    },
    // Convenience single node (hardhat node) for quick local UI work.
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    // The multi-node Clique network running inside Multipass VMs.
    private: {
      url: PRIVATE_RPC_URL,
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
};

export default config;
