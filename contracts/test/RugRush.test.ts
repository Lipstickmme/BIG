import { expect } from "chai";
import { ethers, upgrades } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

import { deriveLimits } from "../scripts/table-limits";

const ONE = 10n ** 18n;
const GROWTH_PER_TICK = 1011619440000000000n;
const TICK_MS = 100n;
const MAX_TICKS = 1200n;
const INSTANT_RUG_DIVISOR = 101n;

/** The reference implementation the frontend also ships — see lib/games/crash/fairness.ts. */
const pow = (base: bigint, exponent: bigint): bigint => {
  let result = ONE;
  let b = base;
  let e = exponent;

  while (e > 0n) {
    if (e & 1n) {
      result = (result * b) / ONE;
    }

    e >>= 1n;

    if (e > 0n) {
      b = (b * b) / ONE;
    }
  }

  return result;
};

const multiplierAt = (elapsedMs: bigint): bigint => {
  let ticks = elapsedMs / TICK_MS;

  if (ticks > MAX_TICKS) {
    ticks = MAX_TICKS;
  }

  return pow(GROWTH_PER_TICK, ticks);
};

const rugMultiplier = (serverSeed: string, clientSeed: string, nonce: bigint): bigint => {
  const packed = ethers.solidityPacked(
    ["bytes32", "string", "uint256"],
    [serverSeed, clientSeed, nonce],
  );
  const hash = BigInt(ethers.keccak256(packed));

  if (hash % INSTANT_RUG_DIVISOR === 0n) {
    return ONE;
  }

  const e = 1n << 52n;
  const h = hash >> 204n;

  return ((100n * e - h) / (e - h)) * 10n ** 16n;
};

const deploy = async () => {
  const [owner, alice, bob] = await ethers.getSigners();
  const RugRush = await ethers.getContractFactory("RugRush");
  const rugRush = await upgrades.deployProxy(RugRush, [owner.address], {
    kind: "uups",
    initializer: "initialize",
  });
  await rugRush.waitForDeployment();
  await rugRush.deposit({ value: ethers.parseEther("500") });

  return { rugRush, owner, alice, bob };
};

/** Commit a seed chosen so the round rugs above `minimum`. */
const seedRuggingAbove = (clientSeed: string, nonce: bigint, minimum: number): string => {
  for (let index = 0; index < 20_000; index++) {
    const seed = ethers.zeroPadValue(ethers.toBeHex(index + 1), 32);

    if (rugMultiplier(seed, clientSeed, nonce) >= BigInt(Math.round(minimum * 100)) * 10n ** 16n) {
      return seed;
    }
  }

  throw new Error(`No seed found rugging above ${minimum}`);
};

describe("RugRush", () => {
  describe("curve", () => {
    it("matches the reference implementation the client uses", async () => {
      const { rugRush } = await deploy();

      for (const elapsed of [0n, 50n, 100n, 600n, 6_000n, 30_000n, 120_000n, 999_999n]) {
        expect(await rugRush.multiplierAt(elapsed)).to.equal(
          multiplierAt(elapsed),
          `mismatch at ${elapsed}ms`,
        );
      }
    });

    it("doubles roughly every six seconds", async () => {
      const { rugRush } = await deploy();
      const at6s = await rugRush.multiplierAt(6_000);

      // 2^(1/60) per 100ms tick, 60 ticks in 6s.
      expect(Number(at6s) / 1e18).to.be.closeTo(2, 0.001);
    });

    it("is clamped at the tick ceiling", async () => {
      const { rugRush } = await deploy();

      expect(await rugRush.multiplierAt(120_000)).to.equal(
        await rugRush.multiplierAt(10_000_000),
      );
    });
  });

  describe("rug derivation", () => {
    it("matches the reference implementation", async () => {
      const { rugRush } = await deploy();

      for (let nonce = 0n; nonce < 25n; nonce++) {
        const seed = ethers.zeroPadValue(ethers.toBeHex(nonce + 1n), 32);
        expect(await rugRush.rugMultiplier(seed, "client", nonce)).to.equal(
          rugMultiplier(seed, "client", nonce),
          `mismatch at nonce ${nonce}`,
        );
      }
    });

    it("never rugs below 1.00x", async () => {
      const { rugRush } = await deploy();

      for (let nonce = 0n; nonce < 50n; nonce++) {
        const seed = ethers.zeroPadValue(ethers.toBeHex(nonce + 7n), 32);
        expect(await rugRush.rugMultiplier(seed, "c", nonce)).to.be.gte(ONE);
      }
    });
  });

  describe("round lifecycle", () => {
    it("pays a player who sold below the rug", async () => {
      const { rugRush, alice } = await deploy();
      const clientSeed = "seed-a";
      const roundId = 0n;
      // Needs to survive past the sell, which lands a few seconds in.
      const serverSeed = seedRuggingAbove(clientSeed, roundId, 50);

      await rugRush.commitRound(ethers.keccak256(serverSeed), clientSeed);
      await rugRush.connect(alice).buyIn(roundId, 0, { value: ethers.parseEther("1") });
      await rugRush.startRound(roundId);

      await time.increase(3);
      await rugRush.connect(alice).sell(roundId);

      const position = await rugRush.getPosition(roundId, alice.address);
      expect(position.soldAtX18).to.be.gt(ONE);

      await rugRush.revealRound(roundId, serverSeed);

      const before = await ethers.provider.getBalance(alice.address);
      const tx = await rugRush.connect(alice).settle(roundId);
      const receipt = await tx.wait();
      const gas = receipt!.gasUsed * receipt!.gasPrice;
      const after = await ethers.provider.getBalance(alice.address);

      const expected = (ethers.parseEther("1") * position.soldAtX18) / ONE;
      expect(after - before + gas).to.equal(expected);
    });

    it("pays nothing to a player still holding at the rug", async () => {
      const { rugRush, alice } = await deploy();
      const clientSeed = "seed-b";
      const roundId = 0n;
      const serverSeed = seedRuggingAbove(clientSeed, roundId, 1.0);

      await rugRush.commitRound(ethers.keccak256(serverSeed), clientSeed);
      // Auto-sell far above where this round rugs.
      await rugRush.connect(alice).buyIn(roundId, ethers.parseEther("100000"), {
        value: ethers.parseEther("1"),
      });
      await rugRush.startRound(roundId);
      await rugRush.revealRound(roundId, serverSeed);

      await expect(rugRush.connect(alice).settle(roundId))
        .to.emit(rugRush, "Settled")
        .withArgs(roundId, alice.address, 0, false);
    });

    it("honours an auto-sell that the rug reached", async () => {
      const { rugRush, alice } = await deploy();
      const clientSeed = "seed-c";
      const roundId = 0n;
      const serverSeed = seedRuggingAbove(clientSeed, roundId, 5);
      const target = ethers.parseEther("2");

      await rugRush.commitRound(ethers.keccak256(serverSeed), clientSeed);
      await rugRush.connect(alice).buyIn(roundId, target, { value: ethers.parseEther("1") });
      await rugRush.startRound(roundId);
      await rugRush.revealRound(roundId, serverSeed);

      await expect(rugRush.connect(alice).settle(roundId))
        .to.emit(rugRush, "Settled")
        .withArgs(roundId, alice.address, ethers.parseEther("2"), true);
    });

    it("rejects a reveal that does not match the commit", async () => {
      const { rugRush } = await deploy();

      await rugRush.commitRound(ethers.keccak256(ethers.zeroPadValue("0x01", 32)), "c");
      await rugRush.startRound(0);

      await expect(
        rugRush.revealRound(0, ethers.zeroPadValue("0x02", 32)),
      ).to.be.revertedWith("Seed mismatch");
    });

    it("refuses bets once the curve has started", async () => {
      const { rugRush, alice } = await deploy();

      await rugRush.commitRound(ethers.keccak256(ethers.zeroPadValue("0x03", 32)), "c");
      await rugRush.startRound(0);

      await expect(
        rugRush.connect(alice).buyIn(0, 0, { value: ethers.parseEther("1") }),
      ).to.be.revertedWith("Betting closed");
    });
  });

  describe("operator failure", () => {
    it("lets anyone void a round the operator never revealed, and refunds in full", async () => {
      const { rugRush, alice, bob } = await deploy();
      const stake = ethers.parseEther("2");

      await rugRush.commitRound(ethers.keccak256(ethers.zeroPadValue("0x04", 32)), "c");
      await rugRush.connect(alice).buyIn(0, 0, { value: stake });
      await rugRush.startRound(0);

      await expect(rugRush.connect(bob).voidRound(0)).to.be.revertedWith(
        "Reveal window still open",
      );

      await time.increase(16 * 60);
      await rugRush.connect(bob).voidRound(0);

      const before = await ethers.provider.getBalance(alice.address);
      const tx = await rugRush.connect(alice).settle(0);
      const receipt = await tx.wait();
      const gas = receipt!.gasUsed * receipt!.gasPrice;
      const after = await ethers.provider.getBalance(alice.address);

      expect(after - before + gas).to.equal(stake);
    });
  });

  describe("bankroll", () => {
    it("rejects a stake the bankroll cannot cover", async () => {
      const [owner, alice] = await ethers.getSigners();
      const RugRush = await ethers.getContractFactory("RugRush");
      const rugRush = await upgrades.deployProxy(RugRush, [owner.address], {
        kind: "uups",
        initializer: "initialize",
      });
      await rugRush.waitForDeployment();
      await rugRush.deposit({ value: ethers.parseEther("1") });

      await rugRush.commitRound(ethers.keccak256(ethers.zeroPadValue("0x05", 32)), "c");

      // The live ceiling is min(maxPayout, 20% of bankroll) = 0.2 ETH, which cannot even
      // return a 1 ETH stake, so the table refuses the bet.
      await expect(
        rugRush.connect(alice).buyIn(0, ethers.parseEther("10"), {
          value: ethers.parseEther("1"),
        }),
      ).to.be.revertedWith("Stake exceeds table limit");
    });
  });
  describe("table sizing", () => {
    /**
     * Regression guard for a defect the unit tests could not see.
     *
     * The contract reserves a manual-sell player's worst case — the full table ceiling —
     * as exposure the moment they buy in. With the contract's own default `maxPayout`
     * against a modest bankroll, the first such player consumes the entire round budget
     * and everyone after them is turned away with "Round is full". The game looks
     * deployed and is silently single-player.
     *
     * `deriveLimits` is what the deploy script uses to size the table instead. These
     * assert it actually seats the number of players it claims to.
     */
    const seatPlayers = async (rugRush: any, signers: any[], stake: bigint) => {
      await rugRush.commitRound(ethers.keccak256(ethers.zeroPadValue("0x77", 32)), "seats");
      const roundId = (await rugRush.roundCount()) - 1n;
      let seated = 0;

      for (const signer of signers) {
        try {
          // No auto-sell target: the worst case for exposure.
          await rugRush.connect(signer).buyIn(roundId, 0, { value: stake });
          seated++;
        } catch {
          break;
        }
      }

      return seated;
    };

    it("seats only one player when the ceiling exceeds the round's exposure budget", async () => {
      // The failure needs maxPayout >= 20% of bankroll, which is the shape the deploy
      // script produced: a 1 ETH bankroll against the contract's 10 ETH default ceiling.
      const [owner] = await ethers.getSigners();
      const RugRush = await ethers.getContractFactory("RugRush");
      const rugRush = await upgrades.deployProxy(RugRush, [owner.address], {
        kind: "uups",
        initializer: "initialize",
      });
      await rugRush.waitForDeployment();
      await rugRush.deposit({ value: ethers.parseEther("1") });

      // tableMaxPayout collapses onto the exposure cap, so one player consumes all of it.
      expect(await rugRush.tableMaxPayout()).to.equal(ethers.parseEther("0.2"));

      const signers = (await ethers.getSigners()).slice(1, 12);
      const seated = await seatPlayers(rugRush, signers, ethers.parseEther("0.01"));

      expect(seated).to.equal(1, "this is the degenerate case the deploy script must avoid");
    });

    it("seats many players on the same bankroll once limits are derived", async () => {
      const [owner] = await ethers.getSigners();
      const RugRush = await ethers.getContractFactory("RugRush");
      const rugRush = await upgrades.deployProxy(RugRush, [owner.address], {
        kind: "uups",
        initializer: "initialize",
      });
      await rugRush.waitForDeployment();
      await rugRush.deposit({ value: ethers.parseEther("1") });

      // Same 1 ETH bankroll as above — only the limits differ.
      const limits = deriveLimits(await rugRush.bankroll(), 8);
      await rugRush.setLimits(limits.minStake, limits.maxStake, limits.maxPayout);

      const signers = (await ethers.getSigners()).slice(1, 12);
      const seated = await seatPlayers(rugRush, signers, limits.maxStake);

      expect(seated).to.be.gte(8, `expected at least 8 seats, got ${seated}`);
    });

    it("keeps the derived limits internally consistent", () => {
      for (const bankroll of [1n, 10n, 500n].map((n) => n * 10n ** 18n)) {
        for (const seats of [1, 4, 8, 25]) {
          const limits = deriveLimits(bankroll, seats);

          // setLimits enforces exactly these invariants.
          expect(limits.minStake).to.be.gt(0n);
          expect(limits.maxStake).to.be.gte(limits.minStake);
          expect(limits.maxPayout).to.be.gte(limits.maxStake);
        }
      }
    });
  });
  describe("liquidity pool", () => {
    /**
     * The bankroll is a shared pool, not the operator's float. These pin the properties
     * that makes true — including two the previous owner-only bankroll got wrong: money
     * put in was unrecoverable, and the owner could take all of it.
     */
    const freshTable = async () => {
      const [owner, alice, bob] = await ethers.getSigners();
      const RugRush = await ethers.getContractFactory("RugRush");
      const rugRush = await upgrades.deployProxy(RugRush, [owner.address], {
        kind: "uups",
        initializer: "initialize",
      });
      await rugRush.waitForDeployment();

      return { rugRush, owner, alice, bob };
    };

    it("returns a provider's deposit when nothing has been played", async () => {
      const { rugRush, alice } = await freshTable();
      const amount = ethers.parseEther("10");

      await rugRush.connect(alice).deposit({ value: amount });
      const minted = await rugRush.shares(alice.address);
      expect(minted).to.be.gt(0n);

      const before = await ethers.provider.getBalance(alice.address);
      const tx = await rugRush.connect(alice).withdraw(minted);
      const receipt = await tx.wait();
      const after = await ethers.provider.getBalance(alice.address);

      // Rounding from the virtual share/wei offset costs at most a wei.
      const returned = after - before + receipt!.gasUsed * receipt!.gasPrice;
      expect(amount - returned).to.be.lte(1n);
    });

    it("splits winnings and losses between providers in proportion", async () => {
      const { rugRush, alice, bob } = await freshTable();

      await rugRush.connect(alice).deposit({ value: ethers.parseEther("30") });
      await rugRush.connect(bob).deposit({ value: ethers.parseEther("10") });

      // The house wins: a player buys in and rides past the rug.
      const clientSeed = "lp";
      const roundId = 0n;
      const serverSeed = seedRuggingAbove(clientSeed, roundId, 1.0);
      const [, , , player] = await ethers.getSigners();

      await rugRush.commitRound(ethers.keccak256(serverSeed), clientSeed);
      await rugRush
        .connect(player)
        .buyIn(roundId, ethers.parseEther("1000000"), { value: ethers.parseEther("1") });
      await rugRush.startRound(roundId);
      await rugRush.revealRound(roundId, serverSeed);
      await rugRush.connect(player).settle(roundId);

      // The lost stake is now pool profit, split 3:1.
      expect(await rugRush.bankroll()).to.equal(ethers.parseEther("41"));

      const aliceShares = await rugRush.shares(alice.address);
      const bobShares = await rugRush.shares(bob.address);

      const aliceValue = (aliceShares * (await rugRush.bankroll())) / (await rugRush.totalShares());
      const bobValue = (bobShares * (await rugRush.bankroll())) / (await rugRush.totalShares());

      // Alice put in 3x what Bob did, so she takes 3x the profit.
      expect(aliceValue - ethers.parseEther("30")).to.be.closeTo(
        ethers.parseEther("0.75"),
        ethers.parseEther("0.01"),
      );
      expect(bobValue - ethers.parseEther("10")).to.be.closeTo(
        ethers.parseEther("0.25"),
        ethers.parseEther("0.01"),
      );
    });

    it("prices a later provider off the pool's current value", async () => {
      const { rugRush, alice, bob } = await freshTable();

      await rugRush.connect(alice).deposit({ value: ethers.parseEther("10") });
      // The pool doubles through a donation.
      await rugRush.connect(alice).donate({ value: ethers.parseEther("10") });

      await rugRush.connect(bob).deposit({ value: ethers.parseEther("10") });

      // Bob paid double the price per share, so he owns a third of the pool, not half.
      const total = await rugRush.totalShares();
      const bobShares = await rugRush.shares(bob.address);

      expect(Number(bobShares) / Number(total)).to.be.closeTo(1 / 3, 0.01);
    });

    it("refuses to withdraw liquidity locked by an open round", async () => {
      const { rugRush, alice } = await freshTable();
      await rugRush.connect(alice).deposit({ value: ethers.parseEther("1") });

      const limits = deriveLimits(await rugRush.bankroll(), 8);
      await rugRush.setLimits(limits.minStake, limits.maxStake, limits.maxPayout);

      const [, , , player] = await ethers.getSigners();
      await rugRush.commitRound(ethers.keccak256(ethers.zeroPadValue("0x99", 32)), "lock");
      await rugRush.connect(player).buyIn(0, 0, { value: limits.maxStake });

      expect(await rugRush.totalLocked()).to.be.gt(0n);
      expect(await rugRush.availableLiquidity()).to.be.lt(await rugRush.bankroll());

      // The whole stake is no longer free, so a full exit must fail.
      await expect(
        rugRush.connect(alice).withdraw(await rugRush.shares(alice.address)),
      ).to.be.revertedWith("Liquidity is locked by open rounds");
    });

    it("frees the locked liquidity once the round is settled", async () => {
      const { rugRush, alice } = await freshTable();
      await rugRush.connect(alice).deposit({ value: ethers.parseEther("1") });

      const limits = deriveLimits(await rugRush.bankroll(), 8);
      await rugRush.setLimits(limits.minStake, limits.maxStake, limits.maxPayout);

      const [, , , player] = await ethers.getSigners();
      const serverSeed = seedRuggingAbove("free", 0n, 1.0);
      await rugRush.commitRound(ethers.keccak256(serverSeed), "free");
      await rugRush.connect(player).buyIn(0, 0, { value: limits.maxStake });
      await rugRush.startRound(0);
      await rugRush.revealRound(0, serverSeed);

      // Reveal alone must not free it — the pool may still owe a winner.
      expect(await rugRush.totalLocked()).to.be.gt(0n);

      await rugRush.connect(player).settle(0);

      expect(await rugRush.totalLocked()).to.equal(0n);
      expect(await rugRush.availableLiquidity()).to.equal(await rugRush.bankroll());
      await expect(rugRush.connect(alice).withdraw(await rugRush.shares(alice.address))).to.not
        .be.reverted;
    });

    it("gives the owner no way to take the pool", async () => {
      const { rugRush, owner, alice } = await freshTable();
      await rugRush.connect(alice).deposit({ value: ethers.parseEther("5") });

      // The owner holds no shares, so there is nothing for them to redeem.
      expect(await rugRush.shares(owner.address)).to.equal(0n);
      await expect(rugRush.connect(owner).withdraw(1n)).to.be.revertedWith(
        "Insufficient shares",
      );

      // And no owner-only drain exists any more.
      expect((rugRush as any).withdrawBankroll).to.equal(undefined);
    });

    it("rejects a bare transfer rather than silently swallowing it", async () => {
      const { rugRush, alice } = await freshTable();

      await expect(
        alice.sendTransaction({ to: await rugRush.getAddress(), value: 1n }),
      ).to.be.revertedWith("Use deposit or donate");
    });
  });
});
