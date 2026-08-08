import { ethers } from "hardhat";
import * as fs from "fs";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A third-party LP backs the table, players play, the LP exits with its share. */
async function main() {
  const { proxyAddress } = JSON.parse(fs.readFileSync("deployments/rugrush.chain-31337.json", "utf8"));
  const g = await ethers.getContractAt("RugRush", proxyAddress);
  const s = await ethers.getSigners();
  const lp = s[9];

  const stake = ethers.parseEther("2");
  await (await g.connect(lp).deposit({ value: stake })).wait();
  const lpShares = await g.shares(lp.address);
  console.log(`LP deposited ${ethers.formatEther(stake)}, holds ${lpShares} shares`);
  console.log(`pool: ${ethers.formatEther(await g.bankroll())}, share price ${ethers.formatEther(await g.sharePrice())}`);

  const maxStake = await g.maxStake();
  const deadline = Date.now() + 90_000;
  let played = 0;

  while (Date.now() < deadline && played < 3) {
    const roundId = (await g.roundCount()) - 1n;
    if (roundId < 0n) { await sleep(800); continue; }
    const r = await g.getRound(roundId);

    if (Number(r.state) === 1) {
      played++;
      // Two players who never sell — the house should win these.
      for (const p of [s[1], s[2]]) {
        await (await g.connect(p).buyIn(roundId, ethers.parseEther("1000000"), { value: maxStake })).wait();
      }
      console.log(`round ${roundId}: 2 players in, locked ${ethers.formatEther(await g.totalLocked())}`);

      while (Number((await g.getRound(roundId)).state) !== 3) await sleep(500);
      for (const p of [s[1], s[2]]) await (await g.connect(p).settle(roundId)).wait();
      console.log(`round ${roundId}: settled, pool ${ethers.formatEther(await g.bankroll())}, locked ${ethers.formatEther(await g.totalLocked())}`);
    }
    await sleep(600);
  }

  const before = await ethers.provider.getBalance(lp.address);
  const tx = await g.connect(lp).withdraw(lpShares);
  const rc = await tx.wait();
  const after = await ethers.provider.getBalance(lp.address);
  const out = after - before + rc!.gasUsed * rc!.gasPrice;

  console.log(`\nLP withdrew ${ethers.formatEther(out)} (put in ${ethers.formatEther(stake)})`);
  console.log(`LP P&L: ${ethers.formatEther(out - stake)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
