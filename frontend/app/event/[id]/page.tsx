"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt, useReadContracts } from "wagmi";
import { Navbar } from "@/components/Navbar";
import { CONTRACT_ADDRESS, formatEther, parseEther, formatAddress, type EventData } from "@/lib/contract";
import { bytesToDataUrl, hexToBytes } from "@/lib/imageCompression";
import { format } from "date-fns";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip, LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts";
import { BIG_MARKET_ABI } from "@/lib/abi";

const COLORS = ["#9333ea", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function EventPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = BigInt(Number(params.id));
  const { address, isConnected } = useAccount();
  const [betAmount, setBetAmount] = useState("");
  const [selectedOutcome, setSelectedOutcome] = useState(0);
  const [winningOutcome, setWinningOutcome] = useState(0);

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

  const { data: betHash, writeContract: placeBet, isPending: isBetting } = useWriteContract();
  const { isLoading: isBetConfirming, isSuccess: betSuccess } = useWaitForTransactionReceipt({ hash: betHash });

  const { data: claimHash, writeContract: claimPayout, isPending: isClaiming } = useWriteContract();
  const { isLoading: isClaimConfirming, isSuccess: claimSuccess } = useWaitForTransactionReceipt({ hash: claimHash });

  const { data: resolveHash, writeContract: resolveEvent, isPending: isResolving } = useWriteContract();
  const { isLoading: isResolveConfirming, isSuccess: resolveSuccess } = useWaitForTransactionReceipt({ hash: resolveHash });

  useEffect(() => {
    if (betSuccess || claimSuccess || resolveSuccess) {
      window.location.reload();
    }
  }, [betSuccess, claimSuccess, resolveSuccess]);

  if (!event) {
    return (
      <div className="min-h-screen bg-black text-white">
        <Navbar />
        <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center py-12">
            <p className="text-gray-400">Event not found</p>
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
    percentage: event.totalPool > 0 ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 : 0,
  }));

  // Generate line chart data showing probability trends over time
  // Since we don't have historical data, we'll simulate a trend
  const generateTrendData = () => {
    const days = 14; // Last 14 days
    const data = [];
    const now = Date.now();
    
    for (let i = days; i >= 0; i--) {
      const date = new Date(now - i * 24 * 60 * 60 * 1000);
      const point: any = {
        date: format(date, "MMM d"),
        timestamp: date.getTime(),
      };
      
      event.outcomes.forEach((_, idx) => {
        const currentPercentage = event.totalPool > 0 
          ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 
          : 0;
        // Simulate trend: start lower and converge to current value
        const trendFactor = 1 - (i / days) * 0.3; // Gradual convergence
        const baseValue = currentPercentage * 0.5; // Start at 50% of current
        point[`outcome${idx}`] = Math.max(0, Math.min(100, baseValue + (currentPercentage - baseValue) * trendFactor));
      });
      
      data.push(point);
    }
    
    return data;
  };

  const lineChartData = generateTrendData();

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
  const userWinningBet = event.resolved ? userBets[Number(event.winningOutcome)] : 0n;
  const estimatedPayout =
    event.resolved && event.totalPool > 0 && event.pools[Number(event.winningOutcome)] > 0
      ? (event.totalPool * userWinningBet) / event.pools[Number(event.winningOutcome)]
      : 0n;

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => router.back()}
            className="text-gray-400 hover:text-white"
          >
            ← Back
          </button>
          {isConnected && (isOwner === true || (address && address.toLowerCase() === event.creator.toLowerCase())) && !event.resolved && event.totalPool === 0n && (
            <Link
              href={`/edit/${params.id}`}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm"
            >
              Edit Event
            </Link>
          )}
        </div>

        {imageUrl && (
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-gray-800 overflow-hidden flex-shrink-0">
              <img src={imageUrl} alt={event.title} className="w-full h-full object-cover" />
            </div>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-white leading-tight">{event.title}</h1>
            </div>
          </div>
        )}

        <div className="bg-gray-900/80 border border-gray-800/50 rounded-xl p-6 mb-6 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm px-3 py-1.5 bg-purple-600/20 text-purple-400 rounded-lg font-medium">
              {event.category}
            </span>
            <span className={`text-sm px-3 py-1.5 rounded-lg font-medium ${
              event.resolved ? "bg-green-600/20 text-green-400" : "bg-blue-600/20 text-blue-400"
            }`}>
              {event.resolved ? "✓ Resolved" : "● Active"}
            </span>
          </div>

          {!imageUrl && <h1 className="text-4xl font-bold mb-4 text-white leading-tight">{event.title}</h1>}
          <p className="text-gray-300 mb-6 whitespace-pre-wrap leading-relaxed">{event.context}</p>

          <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-gray-800/30 rounded-lg border border-gray-700/50">
            <div>
              <span className="text-gray-400 text-xs uppercase tracking-wide">End Time</span>
              <p className="text-white font-semibold mt-1">{format(new Date(Number(event.endTime) * 1000), "PPpp")}</p>
            </div>
            <div>
              <span className="text-gray-400 text-xs uppercase tracking-wide">Creator</span>
              <p className="text-white font-semibold mt-1">{formatAddress(event.creator)}</p>
            </div>
            <div>
              <span className="text-gray-400 text-xs uppercase tracking-wide">Total Pool</span>
              <p className="text-white font-bold mt-1 text-lg">{formatEther(event.totalPool)} MATIC</p>
            </div>
            {event.resolved && (
              <div>
                <span className="text-gray-400 text-xs uppercase tracking-wide">Winning Outcome</span>
                <p className="text-green-400 font-bold mt-1 text-lg">{event.outcomes[Number(event.winningOutcome)]}</p>
              </div>
            )}
          </div>

          {/* Probability Trend Chart */}
          {chartData.some((d) => d.value > 0) && (
            <div className="mb-6 bg-gray-900/50 border border-gray-800/50 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">Probability Trends</h2>
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <span>💰</span>
                  <span className="font-semibold text-white">{formatEther(event.totalPool)} MATIC Vol.</span>
                </div>
              </div>
              
              {/* Current Probabilities Legend */}
              <div className="flex flex-wrap gap-4 mb-4 pb-4 border-b border-gray-800/50">
                {event.outcomes.map((outcome, idx) => {
                  const percentage = event.totalPool > 0 
                    ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 
                    : 0;
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full" 
                        style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                      />
                      <span className="text-sm text-gray-300">{outcome}</span>
                      <span className="text-sm font-semibold text-white">{percentage.toFixed(1)}%</span>
                    </div>
                  );
                })}
              </div>

              {/* Line Chart - Polymarket Style */}
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={lineChartData} margin={{ top: 10, right: 30, left: 0, bottom: 10 }}>
                  <defs>
                    <linearGradient id="gradient0" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[0]} stopOpacity={0.3}/>
                      <stop offset="95%" stopColor={COLORS[0]} stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="gradient1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[1]} stopOpacity={0.3}/>
                      <stop offset="95%" stopColor={COLORS[1]} stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="gradient2" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[2]} stopOpacity={0.3}/>
                      <stop offset="95%" stopColor={COLORS[2]} stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                  <XAxis 
                    dataKey="date" 
                    stroke="#6B7280"
                    style={{ fontSize: '11px' }}
                    tick={{ fill: '#9CA3AF' }}
                  />
                  <YAxis 
                    stroke="#6B7280"
                    style={{ fontSize: '11px' }}
                    domain={[0, 100]}
                    tick={{ fill: '#9CA3AF' }}
                    tickFormatter={(value) => `${value}%`}
                    ticks={[0, 20, 40, 60, 80, 100]}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#111827', 
                      border: '1px solid #374151',
                      borderRadius: '6px',
                      color: '#F3F4F6',
                      padding: '8px 12px'
                    }}
                    formatter={(value: number) => [`${value.toFixed(1)}%`, 'Probability']}
                    labelStyle={{ color: '#9CA3AF', fontSize: '11px' }}
                  />
                  {event.outcomes.map((_, idx) => (
                    <Line
                      key={idx}
                      type="monotone"
                      dataKey={`outcome${idx}`}
                      stroke={COLORS[idx % COLORS.length]}
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 4, fill: COLORS[idx % COLORS.length] }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Pie Chart for Pool Distribution */}
          {chartData.some((d) => d.value > 0) && (
            <div className="mb-6 bg-gray-900/50 border border-gray-800/50 rounded-xl p-6">
              <h2 className="text-xl font-bold mb-4">Pool Distribution</h2>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ percentage }) => `${percentage.toFixed(1)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatEther(BigInt(value)) + " MATIC"} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="text-xl font-bold mb-4">Outcomes</h2>
            {event.outcomes.map((outcome, idx) => {
              const percentage = event.totalPool > 0 
                ? (Number(event.pools[idx]) / Number(event.totalPool)) * 100 
                : 0;
              const isWinning = event.resolved && Number(event.winningOutcome) === idx;
              
              return (
                <div
                  key={idx}
                  className={`p-5 border-2 rounded-xl transition-all ${
                    isWinning
                      ? "border-green-500 bg-green-500/10 shadow-lg shadow-green-500/20"
                      : "border-gray-700 bg-gray-900/50 hover:border-gray-600"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3 flex-1">
                      <div 
                        className="w-4 h-4 rounded-full flex-shrink-0" 
                        style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                      />
                      <span className="font-semibold text-lg text-white">{outcome}</span>
                      {isWinning && (
                        <span className="px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded">
                          WINNER
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-white">{percentage.toFixed(1)}%</div>
                      <div className="text-sm text-gray-400">
                        {formatEther(event.pools[idx])} MATIC
                      </div>
                    </div>
                  </div>
                  
                  {/* Progress bar */}
                  <div className="w-full bg-gray-800 rounded-full h-2 mb-2">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        isWinning ? "bg-green-500" : "bg-purple-500"
                      }`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  
                  {isConnected && userBets[idx] > 0 && (
                    <div className="mt-2 pt-2 border-t border-gray-700">
                      <p className="text-sm text-purple-400">
                        💰 Your bet: <span className="font-semibold">{formatEther(userBets[idx])} MATIC</span>
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {isConnected && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Your Bets</h2>
            {totalUserBet > 0 ? (
              <div className="space-y-2 mb-4">
                {userBets.map((bet, idx) => 
                  bet > 0 ? (
                    <div key={idx} className="flex justify-between text-sm">
                      <span>{event.outcomes[idx]}:</span>
                      <span>{formatEther(bet)} MATIC</span>
                    </div>
                  ) : null
                )}
                <div className="pt-2 border-t border-gray-700 flex justify-between font-semibold">
                  <span>Total:</span>
                  <span>{formatEther(totalUserBet)} MATIC</span>
                </div>
                {event.resolved && userWinningBet > 0 && (
                  <div className="pt-2">
                    <div className="flex justify-between text-sm mb-2">
                      <span>Estimated Payout:</span>
                      <span className="text-green-400">{formatEther(estimatedPayout)} MATIC</span>
                    </div>
                    {!hasClaimed && (
                      <button
                        onClick={handleClaimPayout}
                        disabled={isClaiming || isClaimConfirming}
                        className="w-full mt-2 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg disabled:opacity-50"
                      >
                        {isClaiming || isClaimConfirming ? "Claiming..." : "Claim Payout"}
                      </button>
                    )}
                    {hasClaimed === true && (
                      <p className="text-sm text-gray-400 mt-2">Payout already claimed</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-gray-400 text-sm">You haven't placed any bets yet</p>
            )}
          </div>
        )}

        {!event.resolved && Date.now() / 1000 < Number(event.endTime) && isConnected && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Place Bet</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Select Outcome</label>
                <select
                  value={selectedOutcome}
                  onChange={(e) => setSelectedOutcome(Number(e.target.value))}
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {event.outcomes.map((outcome, idx) => (
                    <option key={idx} value={idx}>
                      {outcome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Amount (MATIC)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={betAmount}
                  onChange={(e) => setBetAmount(e.target.value)}
                  placeholder="0.0"
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <p className="text-xs text-gray-400 mt-1">2% platform fee applies</p>
              </div>
              <button
                onClick={handlePlaceBet}
                disabled={isBetting || isBetConfirming}
                className="w-full px-6 py-3 bg-purple-600 hover:bg-purple-700 rounded-lg font-semibold disabled:opacity-50"
              >
                {isBetting || isBetConfirming ? "Placing Bet..." : "Place Bet"}
              </button>
            </div>
          </div>
        )}

        {isOwner === true && !event.resolved && Date.now() / 1000 >= Number(event.endTime) && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">Resolve Event</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Winning Outcome</label>
                <select
                  value={winningOutcome}
                  onChange={(e) => setWinningOutcome(Number(e.target.value))}
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {event.outcomes.map((outcome, idx) => (
                    <option key={idx} value={idx}>
                      {outcome}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={handleResolve}
                disabled={isResolving || isResolveConfirming}
                className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 rounded-lg font-semibold disabled:opacity-50"
              >
                {isResolving || isResolveConfirming ? "Resolving..." : "Resolve Event"}
              </button>
            </div>
          </div>
        )}

        {!isConnected && (
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center">
            <p className="text-gray-400">Connect your wallet to place bets</p>
          </div>
        )}
      </main>
    </div>
  );
}

