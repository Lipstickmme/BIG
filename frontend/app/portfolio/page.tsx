"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAccount, useBalance, usePublicClient } from "wagmi";
import { parseAbiItem } from "viem";
import { format } from "date-fns";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ContractWarning } from "@/components/ContractWarning";
import { CONTRACT_ADDRESS, formatEther, isValidContractAddress, type EventData } from "@/lib/contract";
import { BIG_MARKET_ABI } from "@/lib/abi";

type PortfolioEvent = {
  id: number;
  title: string;
  endTime: bigint;
  resolved: boolean;
  outcomes: readonly string[];
  pools: readonly bigint[];
  totalPool: bigint;
  winningOutcome: bigint;
  totalStaked: bigint;
  outcomeBreakdown: Record<number, bigint>;
  result: "Open" | "Won" | "Lost";
  estimatedPayout: bigint;
  claimed: boolean;
};

const normalizeEvent = (data: any): EventData => {
  if (Array.isArray(data)) {
    const [
      title,
      category,
      imageData,
      context,
      endTime,
      outcomes,
      pools,
      totalPool,
      resolved,
      winningOutcome,
      creator,
    ] = data;
    return {
      title,
      category,
      imageData,
      context,
      endTime,
      outcomes,
      pools,
      totalPool,
      resolved,
      winningOutcome,
      creator: creator as `0x${string}`,
    };
  }
  return data as EventData;
};

export default function PortfolioPage() {
  const { address, isConnected } = useAccount();
  const { data: balance } = useBalance({ address, query: { enabled: !!address } });
  const publicClient = usePublicClient();
  const [portfolioEvents, setPortfolioEvents] = useState<PortfolioEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!address || !publicClient || !isValidContractAddress()) return;
    let cancelled = false;

    const fetchPortfolio = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const latestBlock = await publicClient.getBlockNumber();
        console.log(`[Portfolio] Latest block: ${latestBlock}`);
        
        const lookbackStr = process.env.NEXT_PUBLIC_EVENT_LOG_LOOKBACK || "100000";
        const lookback = BigInt(lookbackStr);
        const startBlockEnv = process.env.NEXT_PUBLIC_EVENT_LOG_START_BLOCK;
        
        // Determine the earliest block we should query from
        let earliestBlock: bigint = 0n;
        if (startBlockEnv && startBlockEnv.trim()) {
          try {
            earliestBlock = BigInt(startBlockEnv.trim());
            console.log(`[Portfolio] Using start block from env: ${earliestBlock}`);
          } catch {
            earliestBlock = latestBlock > lookback ? latestBlock - lookback : 0n;
          }
        } else {
          earliestBlock = latestBlock > lookback ? latestBlock - lookback : 0n;
        }
        
        // Ensure we don't go before block 0
        if (earliestBlock < 0n) earliestBlock = 0n;

        const isRateLimited = (err: any): boolean => {
          const msg = err instanceof Error ? err.message : String(err);
          return msg.toLowerCase().includes("rate limit") || 
                 msg.toLowerCase().includes("429") ||
                 msg.toLowerCase().includes("too many requests");
        };

        const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

        let logs: any[] = [];
        let lastError: Error | null = null;
        
        // Start with most recent blocks first (smaller ranges = faster, less likely to hit limits)
        // Then work backwards if needed
        const ranges: Array<{ from: bigint; name: string; to: "latest" | bigint }> = [
          { from: latestBlock > 10000n ? latestBlock - 10000n : earliestBlock, name: "10k", to: "latest" },
          { from: latestBlock > 25000n ? latestBlock - 25000n : earliestBlock, name: "25k", to: "latest" },
          { from: latestBlock > 50000n ? latestBlock - 50000n : earliestBlock, name: "50k", to: "latest" },
          { from: earliestBlock, name: "full", to: "latest" },
        ];
        
        // Ensure ranges don't go before earliestBlock
        ranges.forEach(range => {
          if (range.from < earliestBlock) range.from = earliestBlock;
        });

        for (let rangeIdx = 0; rangeIdx < ranges.length; rangeIdx++) {
          const range = ranges[rangeIdx];
          let retryCount = 0;
          const maxRetries = 3;
          
          while (retryCount <= maxRetries) {
            try {
              // Try both events and merge results - enhanced for new bets, original for old bets
              let enhancedLogs: any[] = [];
              let originalLogs: any[] = [];
              
              // Try BetPlacedEnhanced (new events after upgrade)
              try {
                enhancedLogs = await publicClient.getLogs({
                  address: CONTRACT_ADDRESS,
                  event: parseAbiItem("event BetPlacedEnhanced(uint256 indexed eventId, address indexed user, uint256 outcome, uint256 amount, uint256 timestamp, uint256 totalPool, uint256 outcomePool)"),
                  args: { user: address },
                  fromBlock: range.from,
                  toBlock: range.to as any,
                });
                console.log(`[Portfolio] BetPlacedEnhanced: ${enhancedLogs.length} logs found in range ${range.name} (${range.from} to ${range.to})`);
              } catch (enhancedErr) {
                console.warn(`[Portfolio] BetPlacedEnhanced query failed for range ${range.name}:`, enhancedErr);
              }
              
              // Also try original BetPlaced event (for backward compatibility)
              try {
                originalLogs = await publicClient.getLogs({
                  address: CONTRACT_ADDRESS,
                  event: parseAbiItem("event BetPlaced(uint256 indexed eventId, address indexed user, uint256 outcome, uint256 amount)"),
                  args: { user: address },
                  fromBlock: range.from,
                  toBlock: range.to as any,
                });
                console.log(`[Portfolio] BetPlaced: ${originalLogs.length} logs found in range ${range.name} (${range.from} to ${range.to})`);
              } catch (originalErr) {
                console.warn(`[Portfolio] BetPlaced query failed for range ${range.name}:`, originalErr);
              }
              
              // Merge logs, preferring enhanced over original if both exist for same transaction
              const logMap = new Map<string, any>();
              originalLogs.forEach(log => {
                const key = `${log.blockNumber}-${log.logIndex}`;
                if (!logMap.has(key)) {
                  logMap.set(key, log);
                }
              });
              enhancedLogs.forEach(log => {
                const key = `${log.blockNumber}-${log.logIndex}`;
                logMap.set(key, log); // Enhanced overrides original
              });
              
              const attemptLogs = Array.from(logMap.values());
              
              if (attemptLogs.length > 0 || range.name === "10k") {
                logs = attemptLogs;
                lastError = null;
                console.log(`[Portfolio] Using ${logs.length} logs from range ${range.name}`);
                break;
              }
              // If no logs and not the last range, break to try next range
              if (rangeIdx < ranges.length - 1) break;
            } catch (err) {
              const isRateLimit = isRateLimited(err);
              lastError = err instanceof Error ? err : new Error(String(err));
              console.error(`[Portfolio] Error in range ${range.name}, attempt ${retryCount}:`, err);
              
              if (isRateLimit && retryCount < maxRetries) {
                // Exponential backoff: 2s, 4s, 8s
                const backoffDelay = 2000 * Math.pow(2, retryCount);
                await delay(backoffDelay);
                retryCount++;
                continue;
              }
              
              // If rate limited and max retries reached, or not rate limited, move to next range
              if (range.name === "10k" || !isRateLimit) break;
              if (rangeIdx < ranges.length - 1) {
                // Add delay before trying next range
                await delay(1000);
                break;
              }
              break;
            }
          }
          
          if (logs.length > 0) break;
          
          // Add delay between range attempts (except after last range)
          if (rangeIdx < ranges.length - 1 && !lastError) {
            await delay(1000);
          }
        }

        console.log(`[Portfolio] Total logs found: ${logs.length}`);
        if (logs.length === 0 && lastError) {
          console.error("[Portfolio] No logs found, last error:", lastError);
          throw lastError;
        }

        const perEvent = new Map<number, { total: bigint; outcomes: Map<number, bigint> }>();
        for (const log of logs) {
          const eventId = Number((log.args as any)?.eventId ?? 0n);
          const outcome = Number((log.args as any)?.outcome ?? 0n);
          const amount = (log.args as any)?.amount as bigint | undefined;
          if (!amount) continue;
          const entry = perEvent.get(eventId) || { total: 0n, outcomes: new Map<number, bigint>() };
          entry.total += amount;
          entry.outcomes.set(outcome, (entry.outcomes.get(outcome) || 0n) + amount);
          perEvent.set(eventId, entry);
        }
        
        // Note: BetPlacedEnhanced provides timestamp, totalPool, and outcomePool
        // but we still need to fetch event details for resolved status, outcomes list, etc.

        const eventIds = Array.from(perEvent.keys());
        const eventData = await Promise.all(
          eventIds.map(async (id) => {
            try {
              const data = await publicClient.readContract({
                address: CONTRACT_ADDRESS,
                abi: BIG_MARKET_ABI,
                functionName: "getEvent",
                args: [BigInt(id)],
              });
              return normalizeEvent(data);
            } catch {
              return null;
            }
          })
        );

        const claims = await Promise.all(
          eventIds.map(async (id) => {
            try {
              return (await publicClient.readContract({
                address: CONTRACT_ADDRESS,
                abi: BIG_MARKET_ABI,
                functionName: "claimed",
                args: [BigInt(id), address],
              })) as boolean;
            } catch {
              return false;
            }
          })
        );

        const portfolio: PortfolioEvent[] = eventIds
          .map((id, idx) => {
            const event = eventData[idx];
            if (!event) return null;
            const totals = perEvent.get(id);
            if (!totals) return null;

            const outcomeBreakdown: Record<number, bigint> = {};
            totals.outcomes.forEach((value, key) => {
              outcomeBreakdown[key] = value;
            });

            const winningIndex = Number(event.winningOutcome);
            const userWinningBet = outcomeBreakdown[winningIndex] ?? 0n;
            const winningPool = event.pools[winningIndex] ?? 0n;
            const estimatedPayout =
              event.resolved && userWinningBet > 0n && winningPool > 0n
                ? (event.totalPool * userWinningBet) / winningPool
                : 0n;
            const result: "Open" | "Won" | "Lost" = !event.resolved
              ? "Open"
              : userWinningBet > 0n
              ? "Won"
              : "Lost";

            return {
              id,
              title: event.title,
              endTime: event.endTime,
              resolved: event.resolved,
              outcomes: event.outcomes,
              pools: event.pools,
              totalPool: event.totalPool,
              winningOutcome: event.winningOutcome,
              totalStaked: totals.total,
              outcomeBreakdown,
              result,
              estimatedPayout,
              claimed: claims[idx],
            };
          })
          .filter(Boolean) as PortfolioEvent[];

        portfolio.sort((a, b) => Number(b.endTime - a.endTime));

        if (!cancelled) setPortfolioEvents(portfolio);
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load portfolio", err);
          const errorMessage = err instanceof Error ? err.message : String(err);
          if (errorMessage.includes("query returned more than") || errorMessage.includes("block range")) {
            setError("Block range too large. Please set NEXT_PUBLIC_EVENT_LOG_START_BLOCK in Vercel.");
          } else if (errorMessage.includes("rate limit") || errorMessage.includes("429")) {
            setError("Rate limited. Please try again in a moment.");
          } else {
            setError("Could not fetch activity. Please try again shortly.");
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchPortfolio();
    return () => {
      cancelled = true;
    };
  }, [address, publicClient]);

  const summary = useMemo(() => {
    const totalStaked = portfolioEvents.reduce((sum, e) => sum + e.totalStaked, 0n);
    const claimable = portfolioEvents.reduce((sum, e) => {
      if (e.resolved && e.estimatedPayout > 0n && !e.claimed) return sum + e.estimatedPayout;
      return sum;
    }, 0n);
    const openCount = portfolioEvents.filter((e) => !e.resolved).length;
    const wonCount = portfolioEvents.filter((e) => e.result === "Won").length;
    const lostCount = portfolioEvents.filter((e) => e.result === "Lost").length;
    return { totalStaked, claimable, openCount, wonCount, lostCount };
  }, [portfolioEvents]);

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        <Navbar />
        <main className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6 py-10">
          <div className="text-center py-12 text-gray-600 dark:text-gray-400">
            Connect your wallet to view your portfolio.
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <Navbar />
      <main className="max-w-5xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
        <ContractWarning />
        <div className="flex flex-col gap-6 mb-8">
          <div>
            <h1 className="text-3xl font-semibold font-heading">Your Portfolio</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">All events you have staked on.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
              <p className="text-xs text-gray-500 dark:text-gray-400">Wallet balance</p>
              <p className="text-lg font-semibold">{balance ? formatEther(balance.value) : "0.0000"} POL</p>
            </div>
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
              <p className="text-xs text-gray-500 dark:text-gray-400">Total staked</p>
              <p className="text-lg font-semibold">{formatEther(summary.totalStaked)} POL</p>
            </div>
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
              <p className="text-xs text-gray-500 dark:text-gray-400">Claimable</p>
              <p className="text-lg font-semibold text-green-600 dark:text-green-400">{formatEther(summary.claimable)} POL</p>
            </div>
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
              <p className="text-xs text-gray-500 dark:text-gray-400">Open / Won / Lost</p>
              <p className="text-lg font-semibold">{summary.openCount} / {summary.wonCount} / {summary.lostCount}</p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-12 text-gray-600 dark:text-gray-400">Loading portfolio...</div>
        ) : error ? (
          <div className="text-center py-12 text-red-500">{error}</div>
        ) : portfolioEvents.length === 0 ? (
          <div className="text-center py-12 text-gray-600 dark:text-gray-400">
            No stakes yet. Head back to the market to place your first stake.
          </div>
        ) : (
          <div className="space-y-4">
            {portfolioEvents.map((event) => (
              <div key={event.id} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div>
                    <Link href={`/event/${event.id}`} className="text-lg font-semibold hover:underline">
                      {event.title}
                    </Link>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Ends {format(new Date(Number(event.endTime) * 1000), "PPpp")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      event.result === "Won"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200"
                        : event.result === "Lost"
                        ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200"
                        : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200"
                    }`}>
                      {event.result}
                    </span>
                    {event.resolved && event.estimatedPayout > 0n && (
                      <span className="text-xs text-green-600 dark:text-green-400">
                        {event.claimed ? "Claimed" : "Claimable"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Total staked</p>
                    <p className="font-semibold">{formatEther(event.totalStaked)} POL</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Outcome breakdown</p>
                    <p className="text-xs text-gray-700 dark:text-gray-300">
                      {Object.entries(event.outcomeBreakdown)
                        .map(([idx, amount]) => {
                          const outcomeLabel = event.outcomes[Number(idx)] ?? `Outcome ${idx}`;
                          return `${outcomeLabel}: ${formatEther(amount)} POL`;
                        })
                        .join(" · ")}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Est. payout</p>
                    <p className="font-semibold">{formatEther(event.estimatedPayout)} POL</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
