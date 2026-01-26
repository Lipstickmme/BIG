"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt, useReadContracts, usePublicClient } from "wagmi";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SuccessToast } from "@/components/SuccessToast";
import { CONTRACT_ADDRESS, formatEther, parseEther, formatAddress, isValidContractAddress, type EventData, sanitizeErrorMessage } from "@/lib/contract";
import { bytesToDataUrl, hexToBytes } from "@/lib/imageCompression";
import { format } from "date-fns";
import { BIG_MARKET_ABI } from "@/lib/abi";
import { parseAbiItem } from "viem";

const COLORS = ["#ea580c", "#f97316", "#fb923c", "#fdba74", "#f59e0b", "#d97706"];

export default function EventPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = BigInt(Number(params.id));
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const [betAmount, setBetAmount] = useState("");
  const [selectedOutcome, setSelectedOutcome] = useState(0);
  const [winningOutcome, setWinningOutcome] = useState(0);
  const [successToast, setSuccessToast] = useState<{ message: string; txHash?: string } | null>(null);
  const [stakers, setStakers] = useState<{ address: string; total: bigint }[]>([]);
  const [stakerBalances, setStakerBalances] = useState<Record<string, bigint>>({});
  const [isLoadingStakers, setIsLoadingStakers] = useState(false);
  const [stakersError, setStakersError] = useState<string | null>(null);

  const { data: eventData } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "getEvent",
    args: [eventId],
  });

  const { data: owner } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "owner",
  });

  const isOwner = owner && address && typeof owner === 'string' && address.toLowerCase() === owner.toLowerCase();

  const event = eventData as unknown as EventData | undefined;

  // Get user bets for all outcomes
  const userBetContracts = event
    ? event.outcomes.map((_, idx) => ({
        address: CONTRACT_ADDRESS,
        abi: BIG_MARKET_ABI as any,
        functionName: "bets" as const,
        args: [eventId, address || "0x", BigInt(idx)],
      }))
    : [];

  const { data: userBetsData } = useReadContracts({
    contracts: userBetContracts as any,
  });

  const userBets = userBetsData?.map((r) => (r.status === 'success' ? (r.result as bigint) : 0n)) || [];

  const { data: hasClaimed } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "claimed",
    args: [eventId, address || "0x"],
    query: { enabled: !!address },
  });

  const { data: betHash, writeContract: placeBet, isPending: isBetting, error: betError } = useWriteContract();
  const { isLoading: isBetConfirming, isSuccess: betSuccess, error: betTxError } = useWaitForTransactionReceipt({ hash: betHash });

  const { data: claimHash, writeContract: claimPayout, isPending: isClaiming, error: claimError } = useWriteContract();
  const { isLoading: isClaimConfirming, isSuccess: claimSuccess, error: claimTxError } = useWaitForTransactionReceipt({ hash: claimHash });

  const { data: resolveHash, writeContract: resolveEvent, isPending: isResolving, error: resolveError } = useWriteContract();
  const { isLoading: isResolveConfirming, isSuccess: resolveSuccess, error: resolveTxError } = useWaitForTransactionReceipt({ hash: resolveHash });

  useEffect(() => {
    if (betError) {
      alert(sanitizeErrorMessage(betError));
    }
  }, [betError]);

  useEffect(() => {
    if (betTxError) {
      alert(sanitizeErrorMessage(betTxError));
    }
  }, [betTxError]);

  useEffect(() => {
    if (betSuccess && betHash) {
      setSuccessToast({ 
        message: "🎉 Stake placed successfully! Your prediction is now live on the blockchain!", 
        txHash: betHash 
      });
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    }
  }, [betSuccess, betHash]);

  useEffect(() => {
    if (claimError) {
      alert(sanitizeErrorMessage(claimError));
    }
  }, [claimError]);

  useEffect(() => {
    if (claimTxError) {
      alert(sanitizeErrorMessage(claimTxError));
    }
  }, [claimTxError]);

  useEffect(() => {
    if (claimSuccess && claimHash) {
      setSuccessToast({ 
        message: "💰 Payout claimed! Your winnings have been sent to your wallet!", 
        txHash: claimHash 
      });
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    }
  }, [claimSuccess, claimHash]);

  useEffect(() => {
    if (resolveError) {
      alert(sanitizeErrorMessage(resolveError));
    }
  }, [resolveError]);

  useEffect(() => {
    if (resolveTxError) {
      alert(sanitizeErrorMessage(resolveTxError));
    }
  }, [resolveTxError]);

  useEffect(() => {
    if (resolveSuccess && resolveHash) {
      setSuccessToast({ 
        message: "✅ Event resolved! Winners can now claim their payouts!", 
        txHash: resolveHash 
      });
      setTimeout(() => {
        window.location.reload();
      }, 3000);
    }
  }, [resolveSuccess, resolveHash]);

  useEffect(() => {
    if (!isValidContractAddress()) {
      console.log("[Event] Invalid contract address");
      setStakersError("Invalid contract configuration");
      setIsLoadingStakers(false);
      return;
    }
    
    if (!publicClient) {
      console.log("[Event] Waiting for publicClient... (will retry when available)");
      return;
    }
    
    let cancelled = false;

    const fetchStakers = async () => {
      console.log("[Event] Starting stakers fetch for event:", eventId);
      setIsLoadingStakers(true);
      setStakersError(null);

      try {
        const latestBlock = await publicClient.getBlockNumber();
        console.log(`[Event] Latest block: ${latestBlock}, Event ID: ${eventId}`);
        
        const lookbackStr = process.env.NEXT_PUBLIC_EVENT_LOG_LOOKBACK || "100000";
        const lookback = BigInt(lookbackStr);
        const startBlockEnv = process.env.NEXT_PUBLIC_EVENT_LOG_START_BLOCK;
        
        // Determine the earliest block we should query from
        let earliestBlock: bigint = 0n;
        if (startBlockEnv && startBlockEnv.trim()) {
          try {
            earliestBlock = BigInt(startBlockEnv.trim());
            console.log(`[Event] Using start block from env: ${earliestBlock}`);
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
                  args: { eventId },
                  fromBlock: range.from,
                  toBlock: range.to as any,
                });
                console.log(`[Event] BetPlacedEnhanced: ${enhancedLogs.length} logs found in range ${range.name} (${range.from} to ${range.to})`);
              } catch (enhancedErr) {
                console.warn(`[Event] BetPlacedEnhanced query failed for range ${range.name}:`, enhancedErr);
              }
              
              // Also try original BetPlaced event (for backward compatibility)
              try {
                originalLogs = await publicClient.getLogs({
                  address: CONTRACT_ADDRESS,
                  event: parseAbiItem("event BetPlaced(uint256 indexed eventId, address indexed user, uint256 outcome, uint256 amount)"),
                  args: { eventId },
                  fromBlock: range.from,
                  toBlock: range.to as any,
                });
                console.log(`[Event] BetPlaced: ${originalLogs.length} logs found in range ${range.name} (${range.from} to ${range.to})`);
              } catch (originalErr) {
                console.warn(`[Event] BetPlaced query failed for range ${range.name}:`, originalErr);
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
                console.log(`[Event] Using ${logs.length} logs from range ${range.name}`);
                break;
              }
              // If no logs and not the last range, break to try next range
              if (rangeIdx < ranges.length - 1) break;
            } catch (err) {
              const isRateLimit = isRateLimited(err);
              lastError = err instanceof Error ? err : new Error(String(err));
              console.error(`[Event] Error in range ${range.name}, attempt ${retryCount}:`, err);
              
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

        console.log(`[Event] Total logs found: ${logs.length}`);
        if (logs.length === 0 && lastError) {
          console.error("[Event] No logs found, last error:", lastError);
          throw lastError;
        }

        const totals = new Map<string, bigint>();
        for (const log of logs) {
          const user = (log.args as any)?.user as `0x${string}` | undefined;
          const amount = (log.args as any)?.amount as bigint | undefined;
          if (!user || amount === undefined) continue;
          totals.set(user, (totals.get(user) || 0n) + amount);
        }
        
        // Note: BetPlacedEnhanced provides timestamp, totalPool, and outcomePool
        // which could be used for better data visualization in the future

        const ranked = Array.from(totals.entries())
          .map(([address, total]) => ({ address, total }))
          .sort((a, b) => (a.total === b.total ? 0 : a.total > b.total ? -1 : 1));

        const limited = ranked.slice(0, 25);
        const balances = await Promise.all(
          limited.map(async (entry) => {
            try {
              const balance = await publicClient.getBalance({ address: entry.address as `0x${string}` });
              return [entry.address, balance] as const;
            } catch {
              return [entry.address, 0n] as const;
            }
          })
        );

        if (!cancelled) {
          setStakers(limited);
          setStakerBalances(Object.fromEntries(balances));
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to fetch stakers", error);
          const errorMessage = error instanceof Error ? error.message : String(error);
          if (errorMessage.includes("query returned more than") || errorMessage.includes("block range")) {
            setStakersError("Block range too large. Please set NEXT_PUBLIC_EVENT_LOG_START_BLOCK in Vercel.");
          } else if (errorMessage.includes("rate limit") || errorMessage.includes("429")) {
            setStakersError("Rate limited. Please try again in a moment.");
          } else {
            setStakersError("Could not fetch activity. Please try again later.");
          }
        }
      } finally {
        if (!cancelled) setIsLoadingStakers(false);
      }
    };

    fetchStakers();
    return () => {
      cancelled = true;
    };
  }, [publicClient, eventId]);

  if (!event) {
    return (
      <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        <Navbar />
        <main className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
          <div className="text-center py-12">
            <p className="text-gray-400 dark:text-gray-500">Event not found</p>
          </div>
        </main>
      </div>
    );
  }

  const imageUrl =
    event.imageData && event.imageData !== "0x"
      ? bytesToDataUrl(hexToBytes(event.imageData))
      : null;

  const chartData = event.outcomes.map((outcome, idx) => ({
    name: outcome,
    value: Number(event.pools[idx]),
    percentage: event.totalPool > 0n ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 : 0,
  }));

  const handlePlaceBet = () => {
    if (!isConnected) {
      alert("Please connect your wallet");
      return;
    }

    if (!betAmount || parseFloat(betAmount) <= 0) {
      alert("Please enter a valid bet amount");
      return;
    }

    if (event.resolved) {
      alert("Event is already resolved");
      return;
    }

    if (Date.now() / 1000 >= Number(event.endTime)) {
      alert("Event has ended");
      return;
    }

    placeBet({
      address: CONTRACT_ADDRESS,
      abi: BIG_MARKET_ABI,
      functionName: "placeBet",
      args: [eventId, BigInt(selectedOutcome)],
      value: parseEther(betAmount),
    });
  };

  const handleClaimPayout = () => {
    if (!isConnected) {
      alert("Please connect your wallet");
      return;
    }

    claimPayout({
      address: CONTRACT_ADDRESS,
      abi: BIG_MARKET_ABI,
      functionName: "claimPayout",
      args: [eventId],
    });
  };

  const handleResolve = () => {
    if (!isOwner) {
      alert("Only owner can resolve events");
      return;
    }

    resolveEvent({
      address: CONTRACT_ADDRESS,
      abi: BIG_MARKET_ABI,
      functionName: "resolveEvent",
      args: [eventId, BigInt(winningOutcome)],
    });
  };

  const totalUserBet = userBets.reduce((sum, bet) => sum + bet, 0n);
  const winningOutcomeIndex = Number(event.winningOutcome);
  const winningPool = event.pools[winningOutcomeIndex] ?? 0n;
  const userWinningBet = event.resolved ? userBets[winningOutcomeIndex] ?? 0n : 0n;
  const estimatedPayout =
    event.resolved && event.totalPool > 0n && winningPool > 0n
      ? (event.totalPool * userWinningBet) / winningPool
      : 0n;
  const winningOutcomeLabel = event.outcomes[winningOutcomeIndex] ?? "Pending";

  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <Navbar />
      <main className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => router.back()}
            className="text-gray-600 dark:text-gray-400 hover:text-orange-600 dark:hover:text-orange-400"
          >
            ← Back
          </button>
          {isConnected && (isOwner === true || (address && address.toLowerCase() === event.creator.toLowerCase())) && !event.resolved && event.totalPool === 0n && (
            <Link
              href={`/edit/${params.id}`}
              className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm"
            >
              Edit Event
            </Link>
          )}
        </div>

        {/* Two Column Layout - Polymarket Style */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Title Section */}
            <div className="flex items-start gap-4">
              {imageUrl && (
                <div className="w-24 h-24 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                  <img src={imageUrl} alt={event.title} className="w-full h-full object-cover" />
                </div>
              )}
              <div className="flex-1">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 leading-tight mb-2">{event.title}</h1>
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  {formatEther(event.totalPool)} POL Vol.
                </div>
              </div>
            </div>

            {event.resolved && (
              <div className="bg-gradient-to-r from-green-500/15 via-emerald-400/10 to-cyan-400/10 border border-green-200 dark:border-green-700 rounded-xl p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-green-700 dark:text-green-300 text-sm font-semibold">
                  <span className="text-lg">🏁</span>
                  Event resolved
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="px-3 py-1 rounded-full bg-green-100 dark:bg-green-800/40 text-green-800 dark:text-green-200 text-xs font-semibold">
                    Winning outcome
                  </span>
                  <span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{winningOutcomeLabel}</span>
                  <span className="text-xs px-2 py-1 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900">
                    Payouts open
                  </span>
                </div>
                <div className="text-sm text-gray-700 dark:text-gray-300">
                  Total pool: <span className="font-semibold">{formatEther(event.totalPool)} POL</span>
                </div>
              </div>
            )}

            {/* Predicted Outcome */}
            {event.totalPool > 0n && (
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">PREDICTED</div>
                {(() => {
                  const maxPool = Math.max(...event.pools.map(p => Number(p)));
                  const maxIndex = event.pools.findIndex(p => Number(p) === maxPool);
                  const percentage = (maxPool / Number(event.totalPool)) * 100;
                  return (
                    <div className="text-2xl font-semibold text-blue-700 dark:text-blue-400">
                      {event.outcomes[maxIndex]} {percentage.toFixed(1)}%
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Probability Breakdown - Simplified */}
            <div className="space-y-2">
              {event.outcomes.map((outcome, idx) => {
                const percentage = event.totalPool > 0n 
                  ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 
                  : 0;
                return (
                  <div key={idx} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                    <div 
                      className="w-3 h-3 rounded-full flex-shrink-0" 
                      style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                    />
                    <span className="text-gray-700 dark:text-gray-300 flex-1 font-medium">{outcome}</span>
                    <span className="text-gray-900 dark:text-gray-100 font-semibold">{percentage.toFixed(1)}%</span>
                  </div>
                );
              })}
            </div>

            {/* Probability Chart - Polymarket Style */}
            {chartData.some((d) => d.value > 0) && (
              <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-4">Market Probability</h3>
                <div className="space-y-3">
                  {event.outcomes.map((outcome, idx) => {
                    const percentage = event.totalPool > 0n 
                      ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 
                      : 0;
                    const price = (100 - percentage).toFixed(1);
                    return (
                      <div key={idx} className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-700 dark:text-gray-300 font-medium">{outcome}</span>
                          <div className="flex items-center gap-3">
                            <span className="text-gray-900 dark:text-gray-100 font-semibold">{percentage.toFixed(1)}%</span>
                            <span className="text-xs text-gray-500 dark:text-gray-400">¢{price}</span>
                          </div>
                        </div>
                        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${percentage}%`,
                              backgroundColor: COLORS[idx % COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                    <span>Total Volume</span>
                    <span className="font-semibold text-gray-900 dark:text-gray-100">{formatEther(event.totalPool)} POL</span>
                  </div>
                </div>
              </div>
            )}

            {/* Context */}
            {event.context && (
              <div className="text-gray-700 dark:text-gray-300 text-sm whitespace-pre-wrap leading-relaxed">
                {event.context}
              </div>
            )}

            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Stakers Activity</h3>
                {stakers.length > 0 && (
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2.5 py-1 rounded-full">
                    Top {stakers.length}
                  </span>
                )}
              </div>
              {isLoadingStakers ? (
                <div className="flex items-center justify-center py-8">
                  <div className="flex flex-col items-center gap-3">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-orange-600 border-t-transparent"></div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Loading stakers...</p>
                  </div>
                </div>
              ) : stakersError ? (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                  <p className="text-sm text-red-600 dark:text-red-400 font-medium">{stakersError}</p>
                  <button
                    onClick={() => {
                      // Trigger refetch by updating a dependency
                      window.location.reload();
                    }}
                    className="mt-2 text-xs text-red-600 dark:text-red-400 underline hover:no-underline"
                  >
                    Retry
                  </button>
                </div>
              ) : stakers.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-gray-500 dark:text-gray-400">No stakes yet. Be the first to stake!</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {stakers.map((staker, idx) => (
                    <div key={staker.address} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800/50 transition-colors">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center text-white text-xs font-bold">
                          {idx + 1}
                        </div>
                        <span className="font-mono text-sm text-gray-900 dark:text-gray-100 truncate" title={staker.address}>
                          {formatAddress(staker.address)}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 flex-shrink-0">
                        <div className="text-right">
                          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{formatEther(staker.total)} POL</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">Staked</p>
                        </div>
                        <div className="text-right border-l border-gray-200 dark:border-gray-700 pl-4">
                          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{formatEther(stakerBalances[staker.address] ?? 0n)} POL</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">Balance</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {stakers.length > 0 && (
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  Balances are fetched on-chain and may take a moment to update.
                </p>
              )}
            </div>
          </div>

          {/* Right Column - Trading Panel */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-4">
              {/* Trading Panel */}
              {!event.resolved && Date.now() / 1000 < Number(event.endTime) && isConnected ? (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                  <div className="flex items-center gap-3 mb-4">
                    {imageUrl && (
                      <div className="w-8 h-8 rounded-md bg-gray-100 dark:bg-gray-700 overflow-hidden flex-shrink-0">
                        <img src={imageUrl} alt={event.title} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <div className="flex-1">
                      <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {event.outcomes[selectedOutcome]}
                      </div>
                    </div>
                  </div>

                  {/* Stake Buttons */}
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {event.outcomes.map((outcome, idx) => {
                      const percentage = event.totalPool > 0n 
                        ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 
                        : 50;
                      const price = (100 - percentage).toFixed(1);
                      return (
                        <button
                          key={idx}
                          onClick={() => setSelectedOutcome(idx)}
                          className={`px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                            selectedOutcome === idx
                              ? "bg-green-600 text-white"
                              : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                          }`}
                        >
                          {idx === 0 ? "Yes" : "No"} {price}¢
                        </button>
                      );
                    })}
                  </div>

                  {/* Amount Input */}
                  <div className="mb-4">
                    <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">Amount</label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      value={betAmount}
                      onChange={(e) => setBetAmount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-gray-900 dark:text-gray-100 text-sm"
                    />
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={() => setBetAmount("1")}
                        className="flex-1 px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded text-gray-700 dark:text-gray-300"
                      >
                        +1 POL
                      </button>
                      <button
                        onClick={() => setBetAmount("10")}
                        className="flex-1 px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded text-gray-700 dark:text-gray-300"
                      >
                        +10 POL
                      </button>
                      <button
                        onClick={() => setBetAmount("100")}
                        className="flex-1 px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded text-gray-700 dark:text-gray-300"
                      >
                        +100 POL
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={handlePlaceBet}
                    disabled={isBetting || isBetConfirming || !betAmount}
                    className="w-full px-4 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isBetting || isBetConfirming ? "Predicting..." : "Predict Event"}
                  </button>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">2% platform fee applies</p>
                </div>
              ) : event.resolved ? (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                  <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm font-semibold mb-3">
                    <span>🎉</span> Winner locked in
                  </div>
                  <div className="text-sm text-gray-700 dark:text-gray-300 mb-2">Winning outcome:</div>
                  <div className="text-lg font-semibold text-gray-900 dark:text-gray-50 mb-3">{winningOutcomeLabel}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    Total pool: <span className="font-semibold text-gray-900 dark:text-gray-100">{formatEther(event.totalPool)} POL</span>
                  </div>
                </div>
              ) : !isConnected ? (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-center shadow-sm">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Connect wallet to place bets</p>
                </div>
              ) : null}

              {/* Your Bets */}
              {isConnected && (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                  <h3 className="text-sm font-semibold mb-3 text-gray-900 dark:text-gray-100">Your Bets</h3>
            {totalUserBet > 0 ? (
              <div className="space-y-2 mb-4">
                {userBets.map((bet, idx) => 
                  bet > 0 ? (
                    <div key={idx} className="flex justify-between text-sm text-gray-700 dark:text-gray-300">
                      <span>{event.outcomes[idx]}:</span>
                      <span>{formatEther(bet)} POL</span>
                    </div>
                  ) : null
                )}
                <div className="pt-2 border-t border-gray-200 dark:border-gray-700 flex justify-between font-semibold text-gray-900 dark:text-gray-100">
                  <span>Total:</span>
                  <span>{formatEther(totalUserBet)} POL</span>
                </div>
                {event.resolved && userWinningBet > 0 && (
                  <div className="pt-2">
                    <div className="flex justify-between text-sm mb-2 text-gray-700 dark:text-gray-300">
                      <span>Estimated Payout:</span>
                      <span className="text-green-600 dark:text-green-400 font-semibold">{formatEther(estimatedPayout)} POL</span>
                    </div>
                    {!hasClaimed && (
                      <button
                        onClick={handleClaimPayout}
                        disabled={isClaiming || isClaimConfirming}
                        className="w-full mt-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-50"
                      >
                        {isClaiming || isClaimConfirming ? "Claiming..." : "Claim Payout"}
                      </button>
                    )}
                    {hasClaimed === true && (
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">Payout already claimed</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-gray-600 dark:text-gray-400 text-xs">No bets yet</p>
            )}
                </div>
              )}

              {/* Resolve Event - Owner Only */}
              {isOwner === true && !event.resolved && (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                  <h3 className="text-sm font-semibold mb-3 text-gray-900 dark:text-gray-100">Resolve Event</h3>
                  {Date.now() / 1000 < Number(event.endTime) ? (
                    <div className="mb-3 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
                      <p className="text-xs text-yellow-800 dark:text-yellow-200 font-medium mb-1">⚠️ Event has not ended yet</p>
                      <p className="text-xs text-yellow-700 dark:text-yellow-300">
                        End time: {format(new Date(Number(event.endTime) * 1000), "PPpp")}
                      </p>
                      <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1">
                        The contract requires the end time to pass before resolution. You cannot resolve early.
                      </p>
                    </div>
                  ) : null}
                  <select
                    value={winningOutcome}
                    onChange={(e) => setWinningOutcome(Number(e.target.value))}
                    className="w-full px-3 py-2 mb-3 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-gray-900 dark:text-gray-100 text-sm"
                    disabled={Date.now() / 1000 < Number(event.endTime)}
                  >
                    {event.outcomes.map((outcome, idx) => (
                      <option key={idx} value={idx}>
                        {outcome}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleResolve}
                    disabled={isResolving || isResolveConfirming || Date.now() / 1000 < Number(event.endTime)}
                    className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                  >
                    {isResolving || isResolveConfirming ? "Resolving..." : Date.now() / 1000 < Number(event.endTime) ? "Wait for end time" : "Resolve Event"}
                  </button>
                  {Date.now() / 1000 >= Number(event.endTime) && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 text-center">
                      Event has ended. You can now resolve it.
                    </p>
                  )}
                </div>
              )}
              {/* Debug info for owner when resolve button is not showing */}
              {isOwner === true && event.resolved && (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                  <p className="text-xs text-gray-600 dark:text-gray-400 text-center">
                    ✅ Event is already resolved
                  </p>
                </div>
              )}
              {!isOwner && address && Date.now() / 1000 >= Number(event.endTime) && !event.resolved && (
                <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 shadow-sm">
                  <p className="text-xs text-gray-600 dark:text-gray-400 text-center">
                    Only the contract owner can resolve events. Your address: {formatAddress(address || "0x")}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {successToast && (
          <SuccessToast
            message={successToast.message}
            txHash={successToast.txHash}
            onClose={() => setSuccessToast(null)}
          />
        )}
      </main>
      <Footer />
    </div>
  );
}

