"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useAccount, useReadContract, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { readContract } from "wagmi/actions";
import { useConfig } from "wagmi";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ContractWarning } from "@/components/ContractWarning";
import { SuccessToast } from "@/components/SuccessToast";
import { CONTRACT_ADDRESS, CATEGORIES, type Category, type EventData, formatEther, isValidContractAddress, parseEther, sanitizeErrorMessage } from "@/lib/contract";
import { bytesToDataUrl, hexToBytes } from "@/lib/imageCompression";
import { format } from "date-fns";
import { BIG_MARKET_ABI } from "@/lib/abi";

const EVENTS_PER_PAGE = 10;

export default function HomePage() {
  const { address, isConnected } = useAccount();
  const [selectedCategory, setSelectedCategory] = useState<Category>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [eventsData, setEventsData] = useState<(EventData & { id: number })[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [hiddenEvents, setHiddenEvents] = useState<number[]>([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [showResolvedOnly, setShowResolvedOnly] = useState(false);
  const [quickBetAmount, setQuickBetAmount] = useState<Record<number, string>>({});
  const [quickBetOutcome, setQuickBetOutcome] = useState<Record<number, number>>({});
  const [activeBetEvent, setActiveBetEvent] = useState<number | null>(null);
  const [successToast, setSuccessToast] = useState<{ message: string; txHash?: string } | null>(null);
  const config = useConfig();

  const { data: eventCount, refetch: refetchEventCount, isLoading: isLoadingCount, error: countError } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "eventCount",
    query: { 
      enabled: isValidContractAddress(),
      refetchInterval: 5000, // Refetch every 5 seconds
    },
  });

  const { data: owner } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "owner",
    query: {
      enabled: isValidContractAddress(),
    },
  });

  const isOwner = !!(owner && address && typeof owner === "string" && owner.toLowerCase() === address.toLowerCase());

  const { data: quickBetHash, writeContract: placeQuickBet, isPending: isQuickBetting, error: quickBetError } = useWriteContract();
  const { isLoading: isQuickBetConfirming, isSuccess: quickBetSuccess, error: quickBetTxError } = useWaitForTransactionReceipt({ hash: quickBetHash });

  useEffect(() => {
    if (quickBetError) {
      alert(sanitizeErrorMessage(quickBetError));
      setActiveBetEvent(null);
    }
  }, [quickBetError]);

  useEffect(() => {
    if (quickBetTxError) {
      alert(sanitizeErrorMessage(quickBetTxError));
      setActiveBetEvent(null);
    }
  }, [quickBetTxError]);

  useEffect(() => {
    if (quickBetSuccess && quickBetHash) {
      setSuccessToast({ message: "🎯 Quick bet submitted!", txHash: quickBetHash });
      setActiveBetEvent(null);
    }
  }, [quickBetSuccess, quickBetHash]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = localStorage.getItem("hiddenEvents");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setHiddenEvents(parsed);
        }
      } catch (e) {
        console.warn("Could not parse hiddenEvents store", e);
      }
    }
  }, []);

  const globalHiddenEvents = (process.env.NEXT_PUBLIC_HIDDEN_EVENTS || "")
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value));
  const hiddenList = Array.from(new Set([...globalHiddenEvents, ...hiddenEvents]));

  const totalEvents = eventCount ? Number(eventCount) : 0;
  const totalPages = Math.ceil(totalEvents / EVENTS_PER_PAGE);

  // Calculate which events to fetch
  // Events are 0-indexed, so if eventCount is 3, we have events 0, 1, 2
  const startIndex = (currentPage - 1) * EVENTS_PER_PAGE;
  const endIndex = Math.min(startIndex + EVENTS_PER_PAGE, totalEvents);
  const eventIds = totalEvents > 0 
    ? Array.from({ length: endIndex - startIndex }, (_, i) => startIndex + i)
    : [];

  // Fetch events individually to avoid multicall timeout with large bytes fields
  useEffect(() => {
    if (!isValidContractAddress() || totalEvents === 0 || eventIds.length === 0) {
      setEventsData([]);
      return;
    }

    const fetchEvents = async () => {
      setIsLoadingEvents(true);
      const fetchedEvents: (EventData & { id: number })[] = [];

      // Fetch events one at a time to avoid timeout
      for (const id of eventIds) {
        try {
          const data = await readContract(config, {
            address: CONTRACT_ADDRESS,
            abi: BIG_MARKET_ABI,
            functionName: "getEvent",
            args: [BigInt(id)],
          });

          let eventData: EventData;
          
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
            eventData = {
              title,
              category,
              imageData: imageData as `0x${string}`,
              context,
              endTime,
              outcomes,
              pools,
              totalPool,
              resolved,
              winningOutcome,
              creator: creator as `0x${string}`,
            };
          } else {
            eventData = data as unknown as EventData;
          }

          // Validate event
          if (eventData.title && eventData.title.trim() !== "" && 
              eventData.creator && eventData.creator !== "0x0000000000000000000000000000000000000000") {
            fetchedEvents.push({
              id,
              ...eventData,
            });
          }
        } catch (error) {
          console.warn(`Error fetching event ${id}:`, error);
          // Continue with other events
        }
      }

      setEventsData(fetchedEvents);
      setIsLoadingEvents(false);
    };

    fetchEvents();
  }, [eventIds.join(","), totalEvents, config]);

  const events = eventsData
    .filter((e) => {
      if (selectedCategory !== "All" && e.category !== selectedCategory) return false;
      if (searchQuery && !e.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (!showResolvedOnly && e.resolved) return false;
      if (showResolvedOnly && !e.resolved) return false;
      if (hiddenList.includes(e.id) && !isOwner) return false;
      return true;
    })
    .reverse();

  useEffect(() => {
    if (events.length === 0) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % events.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [events.length]);

  const toggleHideEvent = (id: number) => {
    if (!isOwner) return;
    setHiddenEvents((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((ev) => ev !== id) : [...prev, id];
      if (typeof window !== "undefined") {
        localStorage.setItem("hiddenEvents", JSON.stringify(next));
      }
      return next;
    });
  };

  const handleQuickBet = (event: EventData & { id: number }) => {
    if (!isConnected) {
      alert("Connect your wallet to place a quick bet");
      return;
    }
    if (event.resolved) {
      alert("This event is already resolved");
      return;
    }
    if (Date.now() / 1000 >= Number(event.endTime)) {
      alert("This event has ended");
      return;
    }

    const amount = quickBetAmount[event.id] || "";
    const outcomeIndex = quickBetOutcome[event.id] ?? 0;

    if (!amount || parseFloat(amount) <= 0) {
      alert("Enter a valid POL amount");
      return;
    }

    setActiveBetEvent(event.id);
    try {
      placeQuickBet({
        address: CONTRACT_ADDRESS,
        abi: BIG_MARKET_ABI,
        functionName: "placeBet",
        args: [BigInt(event.id), BigInt(outcomeIndex)],
        value: parseEther(amount),
      });
    } catch (err) {
      console.error("Quick bet failed", err);
      setActiveBetEvent(null);
    }
  };


  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <Navbar />
      <main className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
        <ContractWarning />

        {events.length > 0 && (
          <div className="mb-8">
            <div className="relative overflow-hidden rounded-2xl border border-orange-300/60 dark:border-orange-700/50 bg-gradient-to-r from-orange-500/15 via-purple-500/10 to-blue-500/15 p-8 shadow-lg min-h-[18rem]">
              <div className="absolute -right-16 -top-16 w-56 h-56 bg-orange-400/30 blur-3xl rounded-full pointer-events-none" />
              <div className="absolute -left-10 -bottom-16 w-72 h-72 bg-blue-400/20 blur-3xl rounded-full pointer-events-none" />
              {events[currentSlide % events.length] && (() => {
                const spotlight = events[currentSlide % events.length];
                const imageUrl = spotlight.imageData && spotlight.imageData !== "0x" 
                  ? bytesToDataUrl(hexToBytes(spotlight.imageData))
                  : null;
                return (
                  <div key={currentSlide} className="relative flex flex-col md:flex-row md:items-center gap-6 animate-slide-in">
                    {imageUrl && (
                      <div className="w-full md:w-40 h-24 md:h-28 rounded-xl overflow-hidden border border-white/60 dark:border-gray-700 shadow-lg">
                        <img src={imageUrl} alt={spotlight.title} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <div className="flex-1 space-y-4">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 text-xs rounded-full bg-white/70 dark:bg-gray-900/50 text-orange-700 dark:text-orange-300 border border-orange-200/60 dark:border-orange-700/60">
                          Spotlight
                        </span>
                        <span className="px-2 py-1 text-[11px] rounded-full bg-green-100/80 dark:bg-green-900/40 text-green-800 dark:text-green-200 border border-green-200/50 dark:border-green-700/50">
                          {spotlight.resolved ? "Resolved" : "Live"}
                        </span>
                      </div>
                      <h2 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-gray-50 leading-tight break-words">
                        {spotlight.title}
                      </h2>
                      <p className="text-sm text-gray-700 dark:text-gray-300 pt-1">
                        Ends {format(new Date(Number(spotlight.endTime) * 1000), "PPpp")} · {formatEther(spotlight.totalPool)} POL
                      </p>
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/event/${spotlight.id}`}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-900 text-white dark:bg-white dark:text-gray-900 font-semibold shadow-md"
                        >
                          View event
                        </Link>
                        {spotlight.resolved && (
                          <span className="text-xs px-3 py-1 rounded-full bg-green-100 text-green-800 dark:bg-green-800/60 dark:text-green-100">
                            🏁 {spotlight.outcomes[Number(spotlight.winningOutcome)]}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="absolute top-4 right-4 flex gap-2">
                {events.slice(0, 5).map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentSlide(idx)}
                    className={`w-2.5 h-2.5 rounded-full transition-all ${currentSlide % events.length === idx ? "bg-orange-500 scale-110" : "bg-white/60 dark:bg-gray-600"}`}
                    aria-label={`Go to slide ${idx + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="mb-8">
          <div className="mb-6">
            <h1 className="text-4xl font-semibold tracking-tight font-heading">Trend & Prediction Market</h1>
          </div>
          
          {/* Category Filter Buttons */}
          <div className="mb-4">
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.filter((cat) => cat !== "All").map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat as Category);
                    setCurrentPage(1);
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    selectedCategory === cat
                      ? "bg-orange-600 dark:bg-orange-500 text-white shadow-md"
                      : "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-300 dark:hover:border-orange-600"
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                onClick={() => {
                  setSelectedCategory("All" as Category);
                  setCurrentPage(1);
                }}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  selectedCategory === "All"
                    ? "bg-orange-600 dark:bg-orange-500 text-white shadow-md"
                    : "bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:border-orange-300 dark:hover:border-orange-600"
                }`}
              >
                All
              </button>
            </div>
          </div>
          
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <input
              type="text"
              placeholder="Search events..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="flex-1 px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 focus:border-orange-500 dark:focus:border-orange-600 transition-all text-gray-900 dark:text-gray-100"
            />
            <button
              onClick={() => {
                setShowResolvedOnly((prev) => !prev);
                setCurrentPage(1);
              }}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border ${
                showResolvedOnly
                  ? "bg-green-600 text-white border-green-600 shadow-md ring-2 ring-green-200/60"
                  : "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 dark:bg-orange-900/20 dark:text-orange-200 dark:border-orange-700"
              }`}
            >
              {showResolvedOnly ? "Showing resolved" : "Show resolved"}
            </button>
          </div>
        </div>

        {countError && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <p className="text-red-700 dark:text-red-400">
              {sanitizeErrorMessage(countError)}
            </p>
            <button
              onClick={() => {
                refetchEventCount();
              }}
              className="mt-2 text-sm text-red-600 dark:text-red-400 underline"
            >
              Try again
            </button>
          </div>
        )}

        {isLoadingCount && (
          <div className="text-center py-12 text-gray-600 dark:text-gray-400">
            Loading event count...
          </div>
        )}

        {!isLoadingCount && !countError && (
          <>
            {isLoadingEvents && totalEvents > 0 && (
              <div className="text-center py-12 text-gray-600 dark:text-gray-400">
                Loading events...
              </div>
            )}

            {events.length === 0 && !isLoadingEvents ? (
              <div className="text-center py-12 text-gray-600 dark:text-gray-400">
                {totalEvents === 0 ? (
                  <div>
                    <p className="mb-2">No events yet. Create one to get started!</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Event count: {totalEvents}</p>
                  </div>
                ) : (
                  <div>
                    <p className="mb-2">No events match your filters.</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Total events: {totalEvents}</p>
                  </div>
                )}
              </div>
            ) : events.length > 0 ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              {events.map((event) => {
                const imageUrl = event.imageData && event.imageData !== "0x" 
                  ? bytesToDataUrl(hexToBytes(event.imageData))
                  : null;
                
                const outcomePercentages = event.outcomes.map((_, idx) => {
                  const pool = Number(event.pools[idx]);
                  const total = Number(event.totalPool);
                  return total > 0 ? (pool / total) * 100 : 0;
                });
                
                const topOutcomes = event.outcomes
                  .map((outcome, idx) => ({
                    outcome,
                    percentage: outcomePercentages[idx],
                    pool: Number(event.pools[idx]),
                  }))
                  .sort((a, b) => b.percentage - a.percentage)
                  .slice(0, 2);

                const chosenOutcome = quickBetOutcome[event.id] ?? 0;
                const isBetting = activeBetEvent === event.id && (isQuickBetting || isQuickBetConfirming);
                const winningLabel = event.resolved ? event.outcomes[Number(event.winningOutcome)] : null;
                const isHidden = hiddenList.includes(event.id);
                const cardSpacing = event.resolved ? "p-4 space-y-3" : "p-5 space-y-4";
                
                return (
                  <div
                    key={event.id}
                    className="relative overflow-hidden rounded-2xl border border-orange-200 dark:border-orange-900/60 bg-gradient-to-br from-orange-500/10 via-purple-500/10 to-blue-500/10 shadow-md hover:shadow-xl transition-all"
                  >
                    <div className="absolute inset-0 pointer-events-none opacity-50 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.35),transparent_35%)]" />
                    <div className={`relative ${cardSpacing}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {imageUrl && (
                            <div className="w-24 h-24 md:w-28 md:h-28 rounded-xl overflow-hidden border border-white/60 dark:border-gray-800 shadow-lg flex-shrink-0">
                              <img src={imageUrl} alt={event.title} className="w-full h-full object-cover" />
                            </div>
                          )}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/80 dark:bg-gray-900/60 text-orange-700 dark:text-orange-300 border border-orange-200/60 dark:border-orange-800/60">
                              {event.category}
                            </span>
                            <span className={`text-[11px] px-2 py-1 rounded-full border ${event.resolved ? "bg-green-100 text-green-800 border-green-200 dark:bg-green-900/40 dark:text-green-100 dark:border-green-700/60" : "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-100 dark:border-blue-700/60"}`}>
                              {event.resolved ? "Resolved" : "Live"}
                            </span>
                            {winningLabel && (
                              <span className="text-[11px] px-2 py-1 rounded-full bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-100 border border-green-200/60 dark:border-green-700/60">
                                🏁 {winningLabel}
                              </span>
                            )}
                            {isHidden && isOwner && (
                              <span className="text-[11px] px-2 py-1 rounded-full bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900 border border-gray-800">
                                Hidden from users
                              </span>
                            )}
                          </div>
                        </div>
                        {isOwner && (
                          <button
                            onClick={() => toggleHideEvent(event.id)}
                            className="text-xs px-3 py-1 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-900 hover:text-white dark:hover:bg-white dark:hover:text-gray-900 transition-colors"
                          >
                            {isHidden ? "Unhide" : "Hide"}
                          </button>
                        )}
                      </div>

                      <h3 className="text-sm md:text-base font-semibold font-heading text-gray-900 dark:text-gray-50 leading-snug h-[6rem] md:h-[6.5rem] overflow-y-auto pr-1">
                        <Link href={`/event/${event.id}`} className="hover:underline">
                          {event.title}
                        </Link>
                      </h3>
                      
                      <div className="space-y-3 min-h-[5.25rem]">
                        {topOutcomes.map((item, idx) => {
                          const barColors = ['from-orange-500 to-pink-500', 'from-blue-500 to-cyan-500', 'from-green-500 to-lime-500', 'from-purple-500 to-indigo-500'];
                          return (
                            <div key={idx}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-xs text-gray-800 dark:text-gray-200 flex-1 truncate mr-2 font-medium">{item.outcome}</span>
                                <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                                  {item.percentage.toFixed(1)}%
                                </span>
                              </div>
                              <div className="w-full bg-gray-200/70 dark:bg-gray-800 rounded-full h-2.5 overflow-hidden">
                                <div
                                  className={`h-full bg-gradient-to-r ${barColors[idx % barColors.length]} transition-all duration-500 rounded-full`}
                                  style={{ width: `${item.percentage}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {event.outcomes.length > 2 ? (
                          <div className="text-[11px] text-gray-700 dark:text-gray-400 pt-1">
                            +{event.outcomes.length - 2} more outcome{event.outcomes.length - 2 > 1 ? 's' : ''}
                          </div>
                        ) : (
                          <div className="text-[11px] text-gray-700 dark:text-gray-400 pt-1 opacity-0">
                            placeholder
                          </div>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3 text-[11px] text-gray-700 dark:text-gray-300 pt-2">
                        <div className="flex items-center gap-1">
                          <span>💰</span>
                          {formatEther(event.totalPool)} POL pool
                        </div>
                        <div className="text-right">
                          Ends {format(new Date(Number(event.endTime) * 1000), "MMM d")}
                        </div>
                      </div>
                      {event.resolved && (
                        <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-300">
                          <Link href={`/event/${event.id}`} className="text-orange-700 dark:text-orange-300 hover:underline font-semibold">
                            View event →
                          </Link>
                          <span>Claim payouts</span>
                        </div>
                      )}

                      {!event.resolved && (
                        <div className="rounded-xl bg-white/80 dark:bg-gray-900/70 border border-orange-200/60 dark:border-orange-800/60 p-4 shadow-inner space-y-3 min-h-[10.5rem]">
                          <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-300">
                            <span>Quick stake</span>
                            <span className="text-[11px] px-2 py-1 rounded-full bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-100 border border-orange-200/60 dark:border-orange-700/60">
                              On-chain
                            </span>
                          </div>
                          <div className="flex gap-2 overflow-x-auto pb-1">
                            {event.outcomes.map((outcome, idx) => (
                              <button
                                key={idx}
                                onClick={() => setQuickBetOutcome((prev) => ({ ...prev, [event.id]: idx }))}
                                className={`px-3 py-2 rounded-lg text-sm border transition-all ${
                                  chosenOutcome === idx
                                    ? "bg-orange-600 text-white border-orange-600 shadow-md"
                                    : "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-orange-400"
                                }`}
                              >
                                {outcome}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              value={quickBetAmount[event.id] || ""}
                              onChange={(e) => setQuickBetAmount((prev) => ({ ...prev, [event.id]: e.target.value }))}
                              placeholder="Amount (POL)"
                              className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                            <button
                              onClick={() => handleQuickBet(event)}
                              disabled={isBetting}
                              className="px-4 py-2 rounded-lg bg-gradient-to-r from-orange-500 to-pink-500 text-white font-semibold shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              {isBetting ? "Staking..." : "Stake"}
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-300">
                            <Link href={`/event/${event.id}`} className="text-orange-700 dark:text-orange-300 hover:underline font-semibold">
                              View event →
                            </Link>
                            <span>{format(new Date(Number(event.endTime) * 1000), "MMM d, HH:mm")}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Previous
                </button>
                <span className="text-gray-600">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Next
                </button>
              </div>
            )}
          </>
            ) : null}
          </>
        )}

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

