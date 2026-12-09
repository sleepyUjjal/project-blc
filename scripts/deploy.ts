import fs from "fs";
import path from "path";
import { ethers, network } from "hardhat";
import { writeFrontendFiles } from "./export-frontend";

async function main(): Promise<void> {
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error(
      "No deployer account configured. Set PRIVATE_KEY (see network/deployer.env after bootstrap)."
    );
  }

  const chain = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log(`Network:  ${network.name} (chainId ${chain.chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${ethers.formatEther(balance)} ETH`);

  const factory = await ethers.getContractFactory("LandRegistry");
  const registry = await factory.deploy();
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  console.log(`\nLandRegistry deployed to: ${address}`);

  const rpcUrl =
    network.name === "private"
      ? process.env.PRIVATE_RPC_URL ?? ""
      : "http://127.0.0.1:8545";

  const info = {
    network: network.name,
    chainId: Number(chain.chainId),
    address,
    deployer: deployer.address,
    rpcUrl,
    deployedAt: new Date().toISOString(),
  };

  const dir = path.resolve(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${network.name}.json`);
  fs.writeFileSync(file, JSON.stringify(info, null, 2) + "\n");
  console.log(`Deployment saved to deployments/${network.name}.json`);

  writeFrontendFiles(info);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
