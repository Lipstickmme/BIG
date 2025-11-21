"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useReadContract } from "wagmi";
import { readContract } from "wagmi/actions";
import { useConfig } from "wagmi";
import { Navbar } from "@/components/Navbar";
import { ContractWarning } from "@/components/ContractWarning";
import { CONTRACT_ADDRESS, CATEGORIES, type Category, type EventData, formatEther, isValidContractAddress } from "@/lib/contract";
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


  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <Navbar />
      <main className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
        <ContractWarning />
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
          </div>
        </div>

        {countError && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <p className="text-red-700 dark:text-red-400">
              Error loading event count: {countError.message}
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
                    className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden hover:border-orange-400 dark:hover:border-orange-600 hover:shadow-lg transition-all shadow-md dark:shadow-gray-900/50"
                  >
                    {imageUrl && (
                      <div className="flex items-center gap-3 p-4 border-b border-gray-200 dark:border-gray-700">
                        <div className="w-24 h-24 rounded-lg bg-gray-100 dark:bg-gray-700 overflow-hidden flex-shrink-0">
                          <img
                            src={imageUrl}
                            alt={event.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs px-2 py-1 bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 rounded">
                            {event.category}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="p-5">
                      {!imageUrl && (
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs px-2 py-1 bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 rounded">
                            {event.category}
                          </span>
                          <span className={`text-xs px-2 py-1 rounded ${
                            event.resolved ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400" : "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
                          }`}>
                            {event.resolved ? "Resolved" : "Active"}
                          </span>
                        </div>
                      )}
                      <h3 className="text-lg font-bold mb-3 font-heading text-gray-900 dark:text-gray-100 leading-tight">{event.title}</h3>
                      
                      {/* Outcome probabilities with progress bars */}
                      <div className="space-y-3 mb-4">
                        {topOutcomes.map((item, idx) => {
                          const colors = ['bg-blue-500', 'bg-purple-500', 'bg-green-500', 'bg-orange-500', 'bg-pink-500'];
                          const colorClasses = ['bg-blue-100 text-blue-700', 'bg-purple-100 text-purple-700', 'bg-green-100 text-green-700', 'bg-orange-100 text-orange-700', 'bg-pink-100 text-pink-700'];
                          return (
                            <div key={idx}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-sm text-gray-700 dark:text-gray-300 flex-1 truncate mr-2 font-medium">{item.outcome}</span>
                                <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                                  {item.percentage.toFixed(1)}%
                                </span>
                              </div>
                              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden">
                                <div
                                  className={`h-full ${colors[idx % colors.length]} transition-all duration-300 rounded-full`}
                                  style={{ width: `${item.percentage}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {event.outcomes.length > 2 && (
                          <div className="text-xs text-gray-500 dark:text-gray-400 pt-1">
                            +{event.outcomes.length - 2} more outcome{event.outcomes.length - 2 > 1 ? 's' : ''}
                          </div>
                        )}
                      </div>
                      
                      <div className="flex items-center justify-between text-xs pt-3 border-t border-gray-200 dark:border-gray-700">
                        <span className="text-gray-600 dark:text-gray-400 flex items-center gap-1">
                          <span className="text-orange-600 dark:text-orange-400">💰</span>
                          {formatEther(event.totalPool)} POL
                        </span>
                        <span className="text-gray-500 dark:text-gray-400">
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
      </main>
    </div>
  );
}

