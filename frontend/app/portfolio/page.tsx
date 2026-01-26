"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAccount, useBalance, usePublicClient, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseAbiItem } from "viem";
import { format } from "date-fns";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ContractWarning } from "@/components/ContractWarning";
import { SuccessToast } from "@/components/SuccessToast";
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
  const [successToast, setSuccessToast] = useState<{ message: string; txHash?: string } | null>(null);
  const [claimingEventId, setClaimingEventId] = useState<number | null>(null);
  
  const { data: claimHash, writeContract: claimPayout, isPending: isClaiming } = useWriteContract();
  const { isLoading: isClaimConfirming, isSuccess: claimSuccess } = useWaitForTransactionReceipt({ hash: claimHash });

  useEffect(() => {
    if (claimSuccess && claimHash) {
      setSuccessToast({ 
        message: "💰 Payout claimed! Your winnings have been sent to your wallet!", 
        txHash: claimHash 
      });
      setClaimingEventId(null);
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    }
  }, [claimSuccess, claimHash]);

  useEffect(() => {
    if (!address || !isValidContractAddress()) {
      console.log("[Portfolio] Missing requirements:", { address: !!address, validContract: isValidContractAddress() });
      if (!address) {
        setPortfolioEvents([]);
        setIsLoading(false);
      }
      return;
    }
    
    if (!publicClient) {
      console.log("[Portfolio] Waiting for publicClient... (will retry when available)");
      return;
    }
    
    let cancelled = false;

    const fetchPortfolio = async () => {
      console.log("[Portfolio] Starting fetch for address:", address);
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
        
        // If no logs found but no error, that's okay - user just hasn't staked yet
        if (logs.length === 0) {
          if (lastError) {
            console.error("[Portfolio] No logs found, last error:", lastError);
            throw lastError;
          }
          // No logs and no error means user hasn't placed any bets
          console.log("[Portfolio] No betting activity found for this address");
          if (!cancelled) {
            setPortfolioEvents([]);
            setIsLoading(false);
          }
          return;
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
        <div className="flex flex-col gap-8 mb-10">
          <div className="space-y-2">
            <h1 className="text-4xl font-bold font-heading text-gray-900 dark:text-gray-50">Your Portfolio</h1>
            <p className="text-base text-gray-600 dark:text-gray-400">Track your predictions and manage your stakes</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100/50 dark:from-blue-900/20 dark:to-blue-800/10 border border-blue-200 dark:border-blue-800/50 rounded-xl p-5 shadow-sm">
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase tracking-wide mb-2">Wallet Balance</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">{balance ? formatEther(balance.value) : "0.0000"} <span className="text-sm font-normal text-gray-600 dark:text-gray-400">POL</span></p>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100/50 dark:from-purple-900/20 dark:to-purple-800/10 border border-purple-200 dark:border-purple-800/50 rounded-xl p-5 shadow-sm">
              <p className="text-xs font-medium text-purple-600 dark:text-purple-400 uppercase tracking-wide mb-2">Total Staked</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">{formatEther(summary.totalStaked)} <span className="text-sm font-normal text-gray-600 dark:text-gray-400">POL</span></p>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100/50 dark:from-green-900/20 dark:to-green-800/10 border border-green-200 dark:border-green-800/50 rounded-xl p-5 shadow-sm">
              <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase tracking-wide mb-2">Claimable</p>
              <p className="text-2xl font-bold text-green-700 dark:text-green-400">{formatEther(summary.claimable)} <span className="text-sm font-normal text-gray-600 dark:text-gray-400">POL</span></p>
            </div>
            <div className="bg-gradient-to-br from-orange-50 to-orange-100/50 dark:from-orange-900/20 dark:to-orange-800/10 border border-orange-200 dark:border-orange-800/50 rounded-xl p-5 shadow-sm">
              <p className="text-xs font-medium text-orange-600 dark:text-orange-400 uppercase tracking-wide mb-2">Status</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-50">{summary.openCount} / {summary.wonCount} / {summary.lostCount}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Open / Won / Lost</p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-16">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600 dark:text-gray-400">Loading portfolio...</p>
          </div>
        ) : error ? (
          <div className="text-center py-12">
            <div className="inline-block p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-red-600 dark:text-red-400 font-medium">{error}</p>
            </div>
          </div>
        ) : portfolioEvents.length === 0 ? (
          <div className="text-center py-16">
            <div className="inline-block p-8 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700">
              <p className="text-gray-600 dark:text-gray-400 mb-2">No stakes yet</p>
              <p className="text-sm text-gray-500 dark:text-gray-500">Head back to the market to place your first stake.</p>
              <Link href="/" className="inline-block mt-4 px-6 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-medium transition-colors">
                Browse Events
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {portfolioEvents.map((event) => (
              <div key={event.id} className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 shadow-sm hover:shadow-lg transition-all duration-200">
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
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        event.claimed 
                          ? "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                          : "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-200"
                      }`}>
                        {event.claimed ? "Claimed" : "Claimable"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-gradient-to-br from-gray-50 to-gray-100/50 dark:from-gray-900/50 dark:to-gray-800/30 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Total Staked</p>
                    <p className="text-xl font-bold text-gray-900 dark:text-gray-100">{formatEther(event.totalStaked)} <span className="text-sm font-normal text-gray-600 dark:text-gray-400">POL</span></p>
                  </div>
                  <div className="bg-gradient-to-br from-gray-50 to-gray-100/50 dark:from-gray-900/50 dark:to-gray-800/30 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Outcome Breakdown</p>
                    <div className="space-y-1">
                      {Object.entries(event.outcomeBreakdown).map(([idx, amount]) => {
                        const outcomeLabel = event.outcomes[Number(idx)] ?? `Outcome ${idx}`;
                        return (
                          <p key={idx} className="text-sm text-gray-700 dark:text-gray-300">
                            <span className="font-medium">{outcomeLabel}:</span> {formatEther(amount)} POL
                          </p>
                        );
                      })}
                    </div>
                  </div>
                  <div className="bg-gradient-to-br from-green-50 to-green-100/50 dark:from-green-900/20 dark:to-green-800/10 rounded-lg p-4 border border-green-200 dark:border-green-800/50">
                    <p className="text-xs font-medium text-green-600 dark:text-green-400 uppercase tracking-wide mb-2">Est. Payout</p>
                    <p className="text-xl font-bold text-green-700 dark:text-green-400">{formatEther(event.estimatedPayout)} <span className="text-sm font-normal text-gray-600 dark:text-gray-400">POL</span></p>
                  </div>
                </div>

                {/* Claim button for resolved events */}
                {event.resolved && event.estimatedPayout > 0n && !event.claimed && (
                  <div className="mt-5 pt-5 border-t border-gray-200 dark:border-gray-700">
                    <button
                      onClick={() => {
                        setClaimingEventId(event.id);
                        claimPayout({
                          address: CONTRACT_ADDRESS,
                          abi: BIG_MARKET_ABI,
                          functionName: "claimPayout",
                          args: [BigInt(event.id)],
                        });
                      }}
                      disabled={isClaiming || isClaimConfirming || claimingEventId !== event.id}
                      className="w-full md:w-auto px-8 py-3 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white rounded-lg font-semibold shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
                    >
                      {isClaiming || isClaimConfirming ? (
                        <span className="flex items-center gap-2">
                          <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></span>
                          Claiming...
                        </span>
                      ) : (
                        "💰 Claim Payout"
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
      {successToast && (
        <SuccessToast
          message={successToast.message}
          txHash={successToast.txHash}
          onClose={() => setSuccessToast(null)}
        />
      )}
    </div>
  );
}
