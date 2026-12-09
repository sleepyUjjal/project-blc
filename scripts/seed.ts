import fs from "fs";
import path from "path";
import { ethers, network } from "hardhat";

interface SeedAccount {
  address: string;
}

const SAMPLE_PARCELS = [
  {
    surveyNumber: "SN-1001",
    location: "14 Maple Avenue, Springfield",
    area: 1200,
    documentHash: "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
  },
  {
    surveyNumber: "SN-1002",
    location: "88 Riverbend Road, Springfield",
    area: 2400,
    documentHash: "ipfs://bafybeihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku",
  },
  {
    surveyNumber: "SN-1003",
    location: "Plot 7, Greenfield Estate",
    area: 3600,
    documentHash: "ipfs://bafybeic6v6yqvcmw7ojee6xedzdetojuzjevtenxquvykusample",
  },
];

function demoAddresses(): string[] {
  const file = path.resolve(__dirname, "..", "network", "build", "addresses.json");
  if (fs.existsSync(file)) {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const addresses = (data.demoAccounts as SeedAccount[] | undefined)?.map(
      (a) => a.address
    );
    if (addresses && addresses.length > 0) return addresses;
  }
  return [];
}

async function main(): Promise<void> {
  const signers = await ethers.getSigners();
  const deployer = signers[0];
  if (!deployer) throw new Error("No signer configured.");

  const chain = await ethers.provider.getNetwork();
  const deploymentFile = path.resolve(
    __dirname,
    "..",
    "deployments",
    `${network.name}.json`
  );
  if (!fs.existsSync(deploymentFile)) {
    throw new Error(
      `No deployment for network "${network.name}". Run deploy first.`
    );
  }
  const deployment = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const registry = await ethers.getContractAt(
    "LandRegistry",
    deployment.address,
    deployer
  );

  const existing = await registry.landCount();
  if (existing > 0n) {
    console.log(`Registry already has ${existing} parcel(s); skipping seed.`);
    return;
  }

  const owners = demoAddresses();
  if (owners.length === 0) {
    // Fall back to the available signer accounts (Hardhat localhost).
    for (let i = 1; i < signers.length && owners.length < 3; i++) {
      owners.push(signers[i].address);
    }
  }
  if (owners.length === 0) owners.push(deployer.address);

  console.log(`Seeding ${SAMPLE_PARCELS.length} parcels on ${network.name}...`);
  for (let i = 0; i < SAMPLE_PARCELS.length; i++) {
    const parcel = SAMPLE_PARCELS[i];
    const owner = owners[i % owners.length];
    const tx = await registry.registerLand(
      parcel.surveyNumber,
      parcel.location,
      parcel.area,
      owner,
      parcel.documentHash
    );
    await tx.wait();
    console.log(`  #${i + 1} ${parcel.surveyNumber} -> ${owner}`);
  }
  console.log("Seed complete.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
