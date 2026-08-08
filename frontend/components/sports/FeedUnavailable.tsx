"use client";

import { useSwitchChain } from "wagmi";

import { CHAINS_DATA, type AzuroChainId, LIVE_FEED_CHAINS } from "@/lib/azuro";

/**
 * Shown instead of an empty board when the connected chain has no Azuro feed.
 *
 * The alternative is worse than it sounds: an empty list is indistinguishable from "no
 * fixtures tonight", so a bettor on Chiliz would sit waiting for markets that are never
 * coming. Name the reason and offer the way out.
 */
export function FeedUnavailable({ chainId }: { chainId: number }) {
  const { switchChain, isPending } = useSwitchChain();
  const chainName = CHAINS_DATA[chainId as AzuroChainId]?.chain.name ?? `chain ${chainId}`;

  const alternatives = LIVE_FEED_CHAINS.filter(
    (id) => !CHAINS_DATA[id].isTestnet,
  );

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-6">
      <h2 className="text-sm font-semibold text-amber-600 dark:text-amber-400">
        No sportsbook on {chainName}
      </h2>
      <p className="mt-2 text-sm text-gray-600 dark:text-neutral-400">
        Azuro has discontinued its feed here, so there are no odds to show — this is not a
        quiet night. The prediction markets and RugRush still work on {chainName}.
      </p>

      {alternatives.length > 0 && (
        <>
          <p className="mt-4 text-xs text-gray-500 dark:text-neutral-500">
            Switch to a network with a live book:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {alternatives.map((id) => {
              const data = CHAINS_DATA[id];

              return (
                <button
                  key={id}
                  type="button"
                  disabled={isPending}
                  onClick={() => switchChain({ chainId: id })}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm transition-colors hover:border-orange-400 disabled:opacity-40 dark:border-white/10"
                >
                  {data.chain.name}
                  <span className="ml-2 text-xs text-gray-400">
                    bets in {data.betToken.symbol}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
