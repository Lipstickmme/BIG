import type { PublicClient } from "viem";
import { parseAbiItem } from "viem";
import { CONTRACT_ADDRESS } from "@/lib/contract";

const LOOKBACK = BigInt(process.env.NEXT_PUBLIC_EVENT_LOG_LOOKBACK || "50000");
const START_BLOCK_RAW = process.env.NEXT_PUBLIC_EVENT_LOG_START_BLOCK?.trim();

const BET_PLACED = parseAbiItem(
  "event BetPlaced(uint256 indexed eventId, address indexed user, uint256 outcome, uint256 amount)"
);
const BET_PLACED_ENHANCED = parseAbiItem(
  "event BetPlacedEnhanced(uint256 indexed eventId, address indexed user, uint256 outcome, uint256 amount, uint256 timestamp, uint256 totalPool, uint256 outcomePool)"
);

function isRateLimited(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return lower.includes("rate limit") || lower.includes("429") || lower.includes("too many requests");
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function getEarliestBlock(latestBlock: bigint): bigint {
  let from = 0n;
  if (START_BLOCK_RAW) {
    try {
      from = BigInt(START_BLOCK_RAW);
    } catch {
      from = latestBlock > LOOKBACK ? latestBlock - LOOKBACK : 0n;
    }
  } else {
    from = latestBlock > LOOKBACK ? latestBlock - LOOKBACK : 0n;
  }
  return from < 0n ? 0n : from;
}

/**
 * Fetch BetPlaced / BetPlacedEnhanced logs for a user (portfolio) or event (stakers).
 * Uses small block ranges and retries to avoid RPC limits.
 */
export async function fetchBetLogs(
  publicClient: PublicClient,
  filter: { user: `0x${string}` } | { eventId: bigint }
): Promise<{ eventId: number; user: `0x${string}`; outcome: number; amount: bigint }[]> {
  const latestBlock = await publicClient.getBlockNumber();
  const earliest = getEarliestBlock(latestBlock);

  const ranges: { from: bigint; to: bigint }[] = [
    { from: latestBlock > 5000n ? latestBlock - 5000n : earliest, to: latestBlock },
    { from: latestBlock > 15000n ? latestBlock - 15000n : earliest, to: latestBlock },
    { from: earliest, to: latestBlock },
  ].map((r) => ({ from: r.from < earliest ? earliest : r.from, to: r.to }));

  const args = "user" in filter ? { user: filter.user } : { eventId: filter.eventId };
  let lastError: Error | null = null;

  for (const range of ranges) {
    for (let retry = 0; retry <= 3; retry++) {
      try {
        const [enhancedLogs, originalLogs] = await Promise.all([
          publicClient.getLogs({
            address: CONTRACT_ADDRESS,
            event: BET_PLACED_ENHANCED,
            args,
            fromBlock: range.from,
            toBlock: range.to,
          }),
          publicClient.getLogs({
            address: CONTRACT_ADDRESS,
            event: BET_PLACED,
            args,
            fromBlock: range.from,
            toBlock: range.to,
          }),
        ]);

        const byKey = new Map<string, { eventId: number; user: `0x${string}`; outcome: number; amount: bigint }>();
        for (const log of [...originalLogs, ...enhancedLogs]) {
          const a = log.args as { eventId?: bigint; user?: `0x${string}`; outcome?: bigint; amount?: bigint };
          const key = `${log.blockNumber}-${log.logIndex}`;
          if (a.eventId !== undefined && a.user && a.amount !== undefined) {
            byKey.set(key, {
              eventId: Number(a.eventId),
              user: a.user,
              outcome: Number(a.outcome ?? 0n),
              amount: a.amount,
            });
          }
        }
        const result = Array.from(byKey.values());
        if (result.length > 0 || range.from === earliest) {
          return result;
        }
        break;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (isRateLimited(err) && retry < 3) {
          await delay(2000 * Math.pow(2, retry));
        } else {
          break;
        }
      }
    }
    if (ranges.indexOf(range) < ranges.length - 1) {
      await delay(800);
    }
  }

  if (lastError) throw lastError;
  return [];
}
