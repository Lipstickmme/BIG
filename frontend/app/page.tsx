"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useReadContract, useReadContracts } from "wagmi";
import { readContract } from "wagmi/actions";
import { useConfig } from "wagmi";
import { Navbar } from "@/components/Navbar";
import { ContractWarning } from "@/components/ContractWarning";
import { CONTRACT_ADDRESS, CATEGORIES, type Category, type EventData, formatEther, formatAddress, isValidContractAddress } from "@/lib/contract";
import { bytesToDataUrl, hexToBytes } from "@/lib/imageCompression";
import { format } from "date-fns";
import { BIG_MARKET_ABI } from "@/lib/abi";

const EVENTS_PER_PAGE = 10;

export default function HomePage() {
  const [selectedCategory, setSelectedCategory] = useState<Category>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [eventsData, setEventsData] = useState<(EventData & { id: number })[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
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
      return true;
    })
    .reverse();

  // Debug logging (after events is defined)
  useEffect(() => {
    if (totalEvents > 0) {
      console.log("=== Homepage Debug ===");
      console.log("Event Count:", eventCount?.toString(), "Total:", totalEvents);
      console.log("Event IDs to fetch:", eventIds);
      console.log("Events Data Length:", eventsData.length);
      console.log("Final Events Count:", events.length);
      console.log("Contract Address:", CONTRACT_ADDRESS);
      console.log("Is Valid Address:", isValidContractAddress());
      console.log("Is Loading:", isLoadingEvents);
      console.log("Filtered Events:", events.map(e => ({ 
        id: e.id, 
        title: e.title, 
        category: e.category,
        creator: e.creator,
      })));
      console.log("=====================");
    }
  }, [eventCount, totalEvents, eventIds, eventsData, events, isLoadingEvents]);

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <ContractWarning />
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-4xl font-semibold tracking-tight">Prediction Markets</h1>
            <button
              onClick={() => {
                refetchEventCount();
                if (totalEvents > 0) {
                  refetchEvents();
                }
              }}
              className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-sm font-medium transition-colors"
            >
              🔄 Refresh
            </button>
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
              className="flex-1 px-4 py-2.5 bg-gray-900/50 border border-gray-800/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all"
            />
            
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value as Category);
                setCurrentPage(1);
              }}
              className="px-4 py-2.5 bg-gray-900/50 border border-gray-800/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {countError && (
          <div className="mb-6 p-4 bg-red-600/20 border border-red-600/50 rounded-lg">
            <p className="text-red-400">
              Error loading event count: {countError.message}
            </p>
            <button
              onClick={() => {
                refetchEventCount();
              }}
              className="mt-2 text-sm text-red-300 underline"
            >
              Try again
            </button>
          </div>
        )}

        {isLoadingCount && (
          <div className="text-center py-12 text-gray-400">
            Loading event count...
          </div>
        )}

        {!isLoadingCount && !countError && (
          <>
            {isLoadingEvents && totalEvents > 0 && (
              <div className="text-center py-12 text-gray-400">
                Loading events...
              </div>
            )}

            {events.length === 0 && !isLoadingEvents ? (
              <div className="text-center py-12 text-gray-400">
                {totalEvents === 0 ? (
                  <div>
                    <p className="mb-2">No events yet. Create one to get started!</p>
                    <p className="text-sm text-gray-500">Event count: {totalEvents}</p>
                  </div>
                ) : (
                  <div>
                    <p className="mb-2">No events match your filters or events are still loading.</p>
                    <p className="text-sm text-gray-500 mb-4">Total events: {totalEvents}</p>
                    <div className="text-left max-w-2xl mx-auto space-y-2">
                      <p className="text-xs text-gray-600">Event IDs being fetched: [{eventIds.join(', ')}]</p>
                      <p className="text-xs text-gray-600">Events data received: {eventsData?.length || 0} of {eventIds.length}</p>
                      <button
                        onClick={() => {
                          refetchEventCount();
                          setEventsData([]); // Clear to trigger refetch
                        }}
                        className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm"
                      >
                        Retry Loading Events
                      </button>
                    </div>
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
                
                // Calculate outcome percentages
                const outcomePercentages = event.outcomes.map((_, idx) => {
                  const pool = Number(event.pools[idx]);
                  const total = Number(event.totalPool);
                  return total > 0 ? (pool / total) * 100 : 0;
                });
                
                // Get top 2 outcomes for display
                const topOutcomes = event.outcomes
                  .map((outcome, idx) => ({
                    outcome,
                    percentage: outcomePercentages[idx],
                    pool: Number(event.pools[idx]),
                  }))
                  .sort((a, b) => b.percentage - a.percentage)
                  .slice(0, 2);
                
                return (
                  <Link
                    key={event.id}
                    href={`/event/${event.id}`}
                    className="bg-gray-900/80 border border-gray-800/50 rounded-xl overflow-hidden hover:border-purple-500/50 hover:bg-gray-900/90 transition-all backdrop-blur-sm shadow-lg"
                  >
                    {imageUrl && (
                      <div className="flex items-center gap-3 p-4 border-b border-gray-800/50">
                        <div className="w-12 h-12 rounded-full bg-gray-800 overflow-hidden flex-shrink-0">
                          <img
                            src={imageUrl}
                            alt={event.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs px-2 py-1 bg-purple-600/20 text-purple-400 rounded">
                            {event.category}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="p-5">
                      {!imageUrl && (
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs px-2 py-1 bg-purple-600/20 text-purple-400 rounded">
                            {event.category}
                          </span>
                          <span className={`text-xs px-2 py-1 rounded ${
                            event.resolved ? "bg-green-600/20 text-green-400" : "bg-blue-600/20 text-blue-400"
                          }`}>
                            {event.resolved ? "Resolved" : "Active"}
                          </span>
                        </div>
                      )}
                      <h3 className="text-lg font-bold mb-3 line-clamp-2 text-white leading-tight">{event.title}</h3>
                      
                      {/* Outcome probabilities */}
                      <div className="space-y-2 mb-4">
                        {topOutcomes.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between">
                            <span className="text-sm text-gray-300 flex-1 truncate mr-2">{item.outcome}</span>
                            <span className="text-sm font-semibold text-white">
                              {item.percentage.toFixed(1)}%
                            </span>
                          </div>
                        ))}
                        {event.outcomes.length > 2 && (
                          <div className="text-xs text-gray-500">
                            +{event.outcomes.length - 2} more outcome{event.outcomes.length - 2 > 1 ? 's' : ''}
                          </div>
                        )}
                      </div>
                      
                      <div className="flex items-center justify-between text-xs pt-3 border-t border-gray-800/50">
                        <span className="text-gray-400 flex items-center gap-1">
                          <span className="text-purple-400">💰</span>
                          {formatEther(event.totalPool)} MATIC
                        </span>
                        <span className="text-gray-500">
                          {format(new Date(Number(event.endTime) * 1000), "MMM d")}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-800"
                >
                  Previous
                </button>
                <span className="text-gray-400">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 bg-gray-900 border border-gray-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-800"
                >
                  Next
                </button>
              </div>
            )}
          </>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}

