/**
 * RugRush table sizing.
 *
 * Kept in its own side-effect-free module so the deploy script, the tuning script and the
 * tests can all import it. The deploy scripts run `main()` at module load, so importing
 * from one of those would kick off a deployment as a side effect of a require.
 */

/** Mirrors RugRush.MAX_ROUND_EXPOSURE_BPS. */
export const MAX_ROUND_EXPOSURE_BPS = 2000n;

export type TableLimits = {
  exposureCap: bigint;
  maxPayout: bigint;
  maxStake: bigint;
  minStake: bigint;
};

/**
 * Limits that fit roughly `seats` manual-sell players into one round's exposure budget.
 *
 * A player with no auto-sell target could ride the curve to the table ceiling, so the
 * contract reserves `maxPayout - stake` of exposure the moment they buy in. Sizing
 * `maxPayout` at `exposureCap / seats` therefore seats at least that many players even
 * in the worst case where every one of them stakes the minimum.
 *
 * Getting this wrong is not subtle in effect but is silent in cause: leave `maxPayout` at
 * the contract default against a small bankroll and the first manual player eats the whole
 * round budget, so everyone after them is turned away with "Round is full".
 */
export const deriveLimits = (bankroll: bigint, seats: number): TableLimits => {
  const exposureCap = (bankroll * MAX_ROUND_EXPOSURE_BPS) / 10000n;
  const maxPayout = exposureCap / BigInt(Math.max(1, seats));
  // A player should be able to win a meaningful multiple of their largest allowed stake.
  const maxStake = maxPayout / 4n;
  const minStake = maxStake / 100n;

  return { exposureCap, maxPayout, maxStake, minStake: minStake > 0n ? minStake : 1n };
};
