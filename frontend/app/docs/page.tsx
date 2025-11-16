"use client";

import { Navbar } from "@/components/Navbar";

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <Navbar />
      <main className="max-w-4xl mx-auto px-3 sm:px-4 lg:px-6 py-12">
        <article className="prose prose-lg max-w-none">
          <h1 className="text-5xl font-bold mb-8 text-gray-900">What are Prediction Markets?</h1>
          
          <div className="space-y-8 text-gray-700 leading-relaxed">
            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">Understanding Prediction Markets</h2>
              <p className="text-lg mb-4">
                Prediction markets are platforms where people can bet on the outcome of future events. Think of them as a way to "vote with your money" on what you think will happen. The more people bet on a particular outcome, the higher its probability becomes, creating a collective intelligence system.
              </p>
              <p className="text-lg mb-4">
                Unlike traditional betting, prediction markets aggregate information from many participants, creating more accurate forecasts than any single expert could provide. They've been used to predict everything from election results to weather patterns, and even the success of new products.
              </p>
            </section>

            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">Why Prediction Markets Matter</h2>
              <div className="bg-blue-50 border-l-4 border-blue-500 p-6 mb-6 rounded-r-lg">
                <h3 className="text-xl font-semibold mb-3 text-blue-900">Collective Intelligence</h3>
                <p className="mb-3">
                  When many people bet on outcomes, their combined knowledge creates surprisingly accurate predictions. This "wisdom of the crowd" often outperforms individual experts.
                </p>
                <h3 className="text-xl font-semibold mb-3 text-blue-900">Transparency & Decentralization</h3>
                <p className="mb-3">
                  Built on blockchain technology, prediction markets are transparent, immutable, and don't require a central authority. Every bet and outcome is recorded on-chain for everyone to see.
                </p>
                <h3 className="text-xl font-semibold mb-3 text-blue-900">Financial Incentives</h3>
                <p>
                  People have real money at stake, which motivates them to research and make informed predictions rather than random guesses.
                </p>
              </div>
            </section>

            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">The Math Made Simple</h2>
              <p className="text-lg mb-4">
                Don't worry - the math is simpler than it sounds! Here's how it works:
              </p>
              
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-6 mb-6">
                <h3 className="text-xl font-semibold mb-3 text-orange-900">Probability = Money Ratio</h3>
                <p className="mb-4">
                  The probability of an outcome is simply the percentage of total money bet on that outcome:
                </p>
                <div className="bg-white p-4 rounded-lg border border-orange-200 mb-4">
                  <code className="text-orange-700 font-mono text-lg">
                    Probability = (Money on Outcome / Total Money) × 100%
                  </code>
                </div>
                <p className="mb-4">
                  <strong>Example:</strong> If $60 is bet on "Yes" and $40 is bet on "No", then:
                </p>
                <ul className="list-disc list-inside space-y-2 mb-4 ml-4">
                  <li>"Yes" probability = (60 / 100) × 100% = <strong>60%</strong></li>
                  <li>"No" probability = (40 / 100) × 100% = <strong>40%</strong></li>
                </ul>
              </div>

              <div className="bg-green-50 border border-green-200 rounded-lg p-6 mb-6">
                <h3 className="text-xl font-semibold mb-3 text-green-900">How Payouts Work</h3>
                <p className="mb-4">
                  When you win, you get a proportional share of the total pool based on how much you bet:
                </p>
                <div className="bg-white p-4 rounded-lg border border-green-200 mb-4">
                  <code className="text-green-700 font-mono text-lg">
                    Your Payout = (Total Pool × Your Bet) / Total Bet on Winning Outcome
                  </code>
                </div>
                <p className="mb-4">
                  <strong>Example:</strong> Total pool is $100, you bet $10 on "Yes" (which wins), and total bet on "Yes" was $60:
                </p>
                <ul className="list-disc list-inside space-y-2 mb-4 ml-4">
                  <li>Your payout = (100 × 10) / 60 = <strong>$16.67</strong></li>
                  <li>You made a profit of $6.67 on your $10 bet! 🎉</li>
                </ul>
                <p className="text-sm text-gray-600">
                  Note: A 2% platform fee is deducted when you place a bet, so only 98% of your bet goes into the pool.
                </p>
              </div>
            </section>

            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">The Smart Contract</h2>
              <p className="text-lg mb-4">
                Our prediction market runs on a <strong>smart contract</strong> - a self-executing program stored on the blockchain. Think of it as a digital vending machine that automatically handles all bets and payouts.
              </p>
              
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-6 mb-6">
                <h3 className="text-xl font-semibold mb-3 text-purple-900">Key Features:</h3>
                <ul className="space-y-3">
                  <li className="flex items-start">
                    <span className="text-purple-600 mr-2">✓</span>
                    <span><strong>Transparent:</strong> All bets and outcomes are publicly visible on the blockchain</span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-purple-600 mr-2">✓</span>
                    <span><strong>Trustless:</strong> No need to trust a central authority - the code enforces the rules</span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-purple-600 mr-2">✓</span>
                    <span><strong>Automatic:</strong> Payouts are calculated and distributed automatically when events resolve</span>
                  </li>
                  <li className="flex items-start">
                    <span className="text-purple-600 mr-2">✓</span>
                    <span><strong>Upgradeable:</strong> The contract can be improved over time while maintaining security</span>
                  </li>
                </ul>
              </div>
            </section>

            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">What Can Be Predicted?</h2>
              <p className="text-lg mb-4">
                <strong>Almost anything!</strong> Prediction markets can be created for any future event with clear, verifiable outcomes. Here are some examples:
              </p>
              
              <div className="grid md:grid-cols-2 gap-4 mb-6">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-semibold mb-2">📊 Politics</h4>
                  <p className="text-sm">Election results, policy decisions, political events</p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-semibold mb-2">⚽ Sports</h4>
                  <p className="text-sm">Game outcomes, championship winners, player performance</p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-semibold mb-2">💻 Technology</h4>
                  <p className="text-sm">Product launches, stock prices, tech trends</p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-semibold mb-2">🎬 Entertainment</h4>
                  <p className="text-sm">Award winners, box office results, celebrity events</p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-semibold mb-2">🌍 World Events</h4>
                  <p className="text-sm">Economic indicators, natural disasters, global trends</p>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-semibold mb-2">📱 Social Media</h4>
                  <p className="text-sm">Viral trends, platform changes, influencer events</p>
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">How It Works / How to Play</h2>
              
              <div className="space-y-6">
                <div className="border-l-4 border-orange-500 pl-6">
                  <h3 className="text-xl font-semibold mb-2">Step 1: Connect Your Wallet</h3>
                  <p>
                    Click "Connect Wallet" in the top right corner. You'll need a crypto wallet like MetaMask with some MATIC tokens (on Polygon Amoy testnet) to get started.
                  </p>
                </div>

                <div className="border-l-4 border-blue-500 pl-6">
                  <h3 className="text-xl font-semibold mb-2">Step 2: Browse Events</h3>
                  <p>
                    Explore the homepage to see all available prediction markets. Use the category buttons to filter by topic, or search for specific events.
                  </p>
                </div>

                <div className="border-l-4 border-green-500 pl-6">
                  <h3 className="text-xl font-semibold mb-2">Step 3: Place Your Bet</h3>
                  <p>
                    Click on an event to see details and probabilities. Choose your outcome (Yes/No or multiple options), enter your bet amount, and confirm the transaction. Remember: a 2% platform fee applies.
                  </p>
                </div>

                <div className="border-l-4 border-purple-500 pl-6">
                  <h3 className="text-xl font-semibold mb-2">Step 4: Wait for Resolution</h3>
                  <p>
                    Once the event's end time passes, the owner can resolve it by selecting the winning outcome. This is done on-chain and is permanent.
                  </p>
                </div>

                <div className="border-l-4 border-yellow-500 pl-6">
                  <h3 className="text-xl font-semibold mb-2">Step 5: Claim Your Winnings</h3>
                  <p>
                    If you bet on the winning outcome, you can claim your proportional payout. Click "Claim Payout" and the funds will be automatically transferred to your wallet!
                  </p>
                </div>
              </div>
            </section>

            <section>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">Creating Events</h2>
              <p className="text-lg mb-4">
                Only authorized creators (the owner or whitelisted addresses) can create events. To create one:
              </p>
              <ol className="list-decimal list-inside space-y-3 ml-4">
                <li>Go to the "Create" page</li>
                <li>Fill in the event details: title, category, description, end time</li>
                <li>Add at least 2 possible outcomes (e.g., "Yes" and "No")</li>
                <li>Optionally upload an image (automatically compressed to 5KB)</li>
                <li>Submit and confirm the transaction</li>
              </ol>
            </section>

            <section className="bg-gradient-to-r from-orange-50 to-yellow-50 border border-orange-200 rounded-lg p-8">
              <h2 className="text-3xl font-bold mb-4 text-gray-900">Ready to Start?</h2>
              <p className="text-lg mb-6">
                Prediction markets are a powerful way to tap into collective intelligence and potentially profit from your insights. Start by exploring existing events, or if you're authorized, create your own market!
              </p>
              <div className="flex gap-4">
                <a
                  href="/"
                  className="px-6 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-semibold transition-colors"
                >
                  Browse Events
                </a>
                <a
                  href="/create"
                  className="px-6 py-3 bg-white border-2 border-orange-600 text-orange-600 hover:bg-orange-50 rounded-lg font-semibold transition-colors"
                >
                  Create Event
                </a>
              </div>
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}

