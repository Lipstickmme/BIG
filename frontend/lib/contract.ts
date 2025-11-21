import { getAddress, isAddress } from "viem";

const contractAddress = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "";

if (contractAddress && !isAddress(contractAddress)) {
  console.warn("Invalid contract address in environment variables");
}

export const CONTRACT_ADDRESS = (contractAddress && isAddress(contractAddress) ? contractAddress : "0x0000000000000000000000000000000000000000") as `0x${string}`;

export function isValidContractAddress(): boolean {
  return contractAddress !== "" && isAddress(contractAddress);
}

export const CATEGORIES = [
  "All",
  "Politics",
  "Economy",
  "Sports",
  "Tech",
  "Entertainment",
  "Crypto",
  "Tiktok trend",
  "WEB3",
  "X influencers",
  "Other",
] as const;

export type Category = typeof CATEGORIES[number];

export interface EventData {
  title: string;
  category: string;
  imageData: `0x${string}`;
  context: string;
  endTime: bigint;
  outcomes: readonly string[];
  pools: readonly bigint[];
  totalPool: bigint;
  resolved: boolean;
  winningOutcome: bigint;
  creator: `0x${string}`;
}

export function formatAddress(address: string): string {
  if (!address) return "";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function formatEther(value: bigint | string): string {
  const num = typeof value === "string" ? BigInt(value) : value;
  return (Number(num) / 1e18).toFixed(4);
}

export function parseEther(value: string): bigint {
  return BigInt(Math.floor(parseFloat(value) * 1e18));
}

