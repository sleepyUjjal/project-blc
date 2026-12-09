import { BrowserProvider, Contract, JsonRpcSigner } from "ethers";
import abi from "./abi.json";
import deployment from "./deployment.json";
import type { Land, TransferRequest } from "./types";

declare global {
  interface Window {
    ethereum?: any;
  }
}

export const DEPLOYMENT = deployment as {
  address: string;
  chainId: number;
  rpcUrl: string;
  network: string;
};

export const isConfigured = (): boolean =>
  typeof DEPLOYMENT.address === "string" && DEPLOYMENT.address.length > 0;

export const hasWallet = (): boolean =>
  typeof window !== "undefined" && Boolean(window.ethereum);

export async function connectWallet(): Promise<{
  signer: JsonRpcSigner;
  account: string;
  chainId: number;
}> {
  if (!hasWallet()) throw new Error("No Ethereum wallet detected.");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const account = await signer.getAddress();
  const network = await provider.getNetwork();
  return { signer, account, chainId: Number(network.chainId) };
}

export async function switchToRequiredChain(): Promise<void> {
  if (!hasWallet()) throw new Error("No Ethereum wallet detected.");
  const chainIdHex = "0x" + Number(DEPLOYMENT.chainId).toString(16);
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainIdHex }],
    });
  } catch (error: any) {
    const code = error?.code ?? error?.data?.originalError?.code;
    if (code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: chainIdHex,
            chainName: DEPLOYMENT.network || "Land Registry Private",
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [DEPLOYMENT.rpcUrl],
          },
        ],
      });
    } else {
      throw error;
    }
  }
}

export function getRegistry(signer: JsonRpcSigner): Contract {
  return new Contract(DEPLOYMENT.address, abi as any, signer);
}

export function parseLand(raw: any): Land {
  return {
    id: Number(raw.id),
    surveyNumber: raw.surveyNumber,
    location: raw.location,
    area: BigInt(raw.area),
    owner: raw.owner,
    documentHash: raw.documentHash,
    status: Number(raw.status),
    registeredAt: Number(raw.registeredAt),
    updatedAt: Number(raw.updatedAt),
  };
}

export function parseTransfer(raw: any): TransferRequest {
  return {
    id: Number(raw.id),
    landId: Number(raw.landId),
    seller: raw.seller,
    buyer: raw.buyer,
    price: BigInt(raw.price),
    buyerApproved: Boolean(raw.buyerApproved),
    registrarApproved: Boolean(raw.registrarApproved),
    completed: Boolean(raw.completed),
    cancelled: Boolean(raw.cancelled),
  };
}

export function shortAddress(address: string): string {
  if (!address) return "";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatTimestamp(seconds: number): string {
  if (!seconds) return "—";
  return new Date(seconds * 1000).toLocaleString();
}
