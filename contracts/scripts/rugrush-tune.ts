import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

import { deploymentDir, nativeSymbol, networkName } from "./networks";
import { deriveLimits } from "./table-limits";

/**
 * Re-size the RugRush table against its current bankroll.
 *
 * The deploy script sets limits once, from the bankroll funded that day. The table does
 * not widen on its own when the bankroll grows — and worse, it does not *narrow* when the
 * bankroll shrinks, which leaves `maxPayout` promising more than the house can cover.
 *
 * Run this after any bankroll change. It reports the seat count before and after so the
 * effect is visible rather than assumed.
 */
async function main() {
  const network = await ethers.provider.getNetwork();
  const name = networkName(network.chainId);
  const symbol = nativeSymbol(network.chainId);
  const file = path.join(deploymentDir(), `rugrush.${name}.json`);

  if (!fs.existsSync(file)) {
    throw new Error(`No RugRush deployment for ${name}. Run scripts/deploy-rugrush.ts first.`);
  }

  const { proxyAddress } = JSON.parse(fs.readFileSync(file, "utf8")) as { proxyAddress: string };
  const rugRush = await ethers.getContractAt("RugRush", proxyAddress);

  const bankroll = await rugRush.bankroll();

  if (bankroll === 0n) {
    throw new Error("Bankroll is empty. Fund it with fundBankroll() before tuning.");
  }

  const seats = Number(process.env.RUGRUSH_TARGET_SEATS ?? 8);
  const next = deriveLimits(bankroll, seats);

  const currentMaxPayout = await rugRush.maxPayout();
  const currentMinStake = await rugRush.minStake();
  const currentTableMax = await rugRush.tableMaxPayout();

  // Worst-case exposure is maxPayout - stake, so the minimum stake gives the tightest seat
  // count — which is the honest number to report.
  const seatsNow =
    currentTableMax > currentMinStake
      ? next.exposureCap / (currentTableMax - currentMinStake)
      : 0n;

  console.log("RugRush:", proxyAddress, `(${name})`);
  console.log("Bankroll:", ethers.formatEther(bankroll), symbol);
  console.log("\nBefore");
  console.log("  max win  ", ethers.formatEther(currentMaxPayout), symbol);
  console.log("  table max", ethers.formatEther(currentTableMax), symbol);
  console.log("  seats    ", seatsNow.toString());

  await (await rugRush.setLimits(next.minStake, next.maxStake, next.maxPayout)).wait();

  console.log("\nAfter");
  console.log("  max win  ", ethers.formatEther(next.maxPayout), symbol);
  console.log("  max stake", ethers.formatEther(next.maxStake), symbol);
  console.log("  min stake", ethers.formatEther(next.minStake), symbol);
  console.log("  seats    ", `~${seats}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
