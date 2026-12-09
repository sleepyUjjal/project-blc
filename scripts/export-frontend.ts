import fs from "fs";
import path from "path";

interface DeploymentInfo {
  network: string;
  chainId: number;
  address: string;
  deployer: string;
  rpcUrl?: string;
  deployedAt: string;
}

const ROOT = path.resolve(__dirname, "..");
const DEPLOYMENTS_DIR = path.join(ROOT, "deployments");
const FRONTEND_SRC = path.join(ROOT, "frontend", "src");

export function writeFrontendFiles(info: DeploymentInfo): void {
  const artifactPath = path.join(
    ROOT,
    "artifacts",
    "contracts",
    "LandRegistry.sol",
    "LandRegistry.json"
  );
  if (!fs.existsSync(artifactPath)) {
    throw new Error(
      `Artifact not found at ${artifactPath}. Run "npm run compile" first.`
    );
  }
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

  fs.mkdirSync(FRONTEND_SRC, { recursive: true });
  fs.writeFileSync(
    path.join(FRONTEND_SRC, "abi.json"),
    JSON.stringify(artifact.abi, null, 2) + "\n"
  );
  fs.writeFileSync(
    path.join(FRONTEND_SRC, "deployment.json"),
    JSON.stringify(
      {
        address: info.address,
        chainId: info.chainId,
        rpcUrl: info.rpcUrl ?? "",
        network: info.network,
        deployer: info.deployer,
        deployedAt: info.deployedAt,
      },
      null,
      2
    ) + "\n"
  );
  console.log(`  ABI + deployment written to frontend/src/`);
}

async function main(): Promise<void> {
  const target = process.argv[2] ?? "private";
  const file = path.join(DEPLOYMENTS_DIR, `${target}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(
      `No deployment file at ${file}. Deploy first with "npm run deploy:private".`
    );
  }
  const info: DeploymentInfo = JSON.parse(fs.readFileSync(file, "utf8"));
  writeFrontendFiles(info);
  console.log(`  Exported ${info.network} deployment (${info.address}) to frontend.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
