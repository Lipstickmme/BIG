import { expect } from "chai";
import { ethers, upgrades } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

/**
 * The upgrade path, tested against a proxy that already holds real state.
 *
 * V5 claims to be storage-append-only on V4. That claim is the whole risk of this
 * change: if it is wrong, upgrading a live proxy silently reinterprets every existing
 * slot and every market's pool, bet and payout is corrupted. Unit-testing V5 on a fresh
 * proxy would never catch it, because a fresh proxy has no prior layout to clash with.
 *
 * So this populates a V4 proxy the way a live one would be — multiple events, bets from
 * several accounts across outcomes, a resolved event, referrals, points, admins, an
 * authorized creator, accrued fees — snapshots all of it, upgrades, and asserts every
 * value survives byte-for-byte.
 *
 * `upgrades.upgradeProxy` also runs OpenZeppelin's own layout validation and reverts on
 * an incompatible change, so this covers both the mechanical check and the observable one.
 */

const HOUR = 3600;

type Snapshot = Record<string, string>;

describe("BigMarketV4 -> V5 upgrade", () => {
  const setup = async () => {
    const [owner, alice, bob, carol, creator, admin, referrer] = await ethers.getSigners();

    const V4 = await ethers.getContractFactory("BigMarketV4");
    const proxy = await upgrades.deployProxy(V4, [owner.address], {
      kind: "uups",
      initializer: "initialize",
    });
    await proxy.waitForDeployment();

    // Populate it the way a live deployment would look.
    await proxy.grantAdmin(admin.address);
    await proxy.authorizeCreator(creator.address);

    const endTime = (await time.latest()) + 2 * HOUR;
    await proxy
      .connect(creator)
      .createEvent("Resolved market", "Politics", "0x", "ctx", endTime, ["Yes", "No"]);
    await proxy
      .connect(creator)
      .createEvent("Open market", "Sports", "0x", "ctx", endTime + HOUR, [
        "Home",
        "Draw",
        "Away",
      ]);

    // Event 0: bets on both sides, plus a referred bettor so referral state is populated.
    await proxy.connect(alice).placeBet(0, 0, { value: ethers.parseEther("3") });
    await proxy.connect(bob).placeBet(0, 1, { value: ethers.parseEther("2") });
    await proxy
      .connect(carol)
      .placeBetWithReferrer(0, 0, referrer.address, { value: ethers.parseEther("1") });

    // Event 1 stays open across the upgrade.
    await proxy.connect(alice).placeBet(1, 2, { value: ethers.parseEther("1.5") });
    await proxy.connect(bob).placeBet(1, 0, { value: ethers.parseEther("0.5") });

    // Resolve event 0 the V4 way — one instant owner call.
    await time.increaseTo(endTime + 1);
    await proxy.resolveEvent(0, 0);

    return { proxy, owner, alice, bob, carol, creator, admin, referrer };
  };

  /** Everything a live proxy would hate to lose. */
  const snapshot = async (contract: any, actors: Record<string, string>): Promise<Snapshot> => {
    const out: Snapshot = {};

    out.eventCount = String(await contract.eventCount());
    out.totalPlatformFees = String(await contract.totalPlatformFees());
    out.paused = String(await contract.paused());
    out.owner = String(await contract.owner());

    for (const [label, address] of Object.entries(actors)) {
      out[`admin:${label}`] = String(await contract.admins(address));
      out[`creator:${label}`] = String(await contract.authorizedCreators(address));
      out[`referrerOf:${label}`] = String(await contract.referrerOf(address));
      out[`referralVolume:${label}`] = String(await contract.referralVolume(address));
      out[`referralPoints:${label}`] = String(await contract.referralPoints(address));
      out[`referredUsers:${label}`] = String(await contract.referredUsersCount(address));
      out[`userVolume:${label}`] = String(await contract.userVolume(address));
      out[`userPoints:${label}`] = String(await contract.userPoints(address));
    }

    const count = Number(await contract.eventCount());

    for (let eventId = 0; eventId < count; eventId++) {
      // `getEvent` collides with ethers' own Contract.getEvent(name).
      const data = await contract.getFunction("getEvent")(eventId);
      out[`event:${eventId}:title`] = data.title;
      out[`event:${eventId}:category`] = data.category;
      out[`event:${eventId}:endTime`] = String(data.endTime);
      out[`event:${eventId}:totalPool`] = String(data.totalPool);
      out[`event:${eventId}:resolved`] = String(data.resolved);
      out[`event:${eventId}:winningOutcome`] = String(data.winningOutcome);
      out[`event:${eventId}:creator`] = String(data.creator);
      out[`event:${eventId}:outcomes`] = data.outcomes.join("|");
      out[`event:${eventId}:pools`] = data.pools.map(String).join("|");

      for (const [label, address] of Object.entries(actors)) {
        for (let outcome = 0; outcome < data.outcomes.length; outcome++) {
          out[`bet:${eventId}:${label}:${outcome}`] = String(
            await contract.getUserBet(eventId, address, outcome),
          );
        }

        out[`claimed:${eventId}:${label}`] = String(await contract.claimed(eventId, address));
      }
    }

    return out;
  };

  it("preserves every slot of live V4 state across the upgrade", async () => {
    const { proxy, owner, alice, bob, carol, creator, admin, referrer } = await setup();

    const actors = {
      owner: owner.address,
      alice: alice.address,
      bob: bob.address,
      carol: carol.address,
      creator: creator.address,
      admin: admin.address,
      referrer: referrer.address,
    };

    const before = await snapshot(proxy, actors);
    const proxyAddress = await proxy.getAddress();

    // OpenZeppelin validates the storage layout here and reverts if V5 is not compatible.
    const V5 = await ethers.getContractFactory("BigMarketV5");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, V5);
    await upgraded.waitForDeployment();

    expect(await upgraded.getAddress()).to.equal(proxyAddress, "proxy address must not move");

    const after = await snapshot(upgraded, actors);

    // Compare key by key so a failure names the slot that moved.
    for (const key of Object.keys(before)) {
      expect(after[key]).to.equal(before[key], `state changed at ${key}`);
    }

    expect(Object.keys(after).length).to.equal(Object.keys(before).length);
  });

  it("keeps a V4-resolved market payable under V5", async () => {
    const { proxy, alice, carol } = await setup();
    const proxyAddress = await proxy.getAddress();

    const V5 = await ethers.getContractFactory("BigMarketV5");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, V5);
    await upgraded.initializeV5();

    // Event 0 resolved to outcome 0 before the upgrade. Alice staked 3, Carol 1, Bob 2 on
    // the loser — so the winners split the whole pool pro rata.
    const eventData = await upgraded.getFunction("getEvent")(0);
    const aliceBet = await upgraded.getUserBet(0, alice.address, 0);
    const expected = (eventData.totalPool * aliceBet) / eventData.pools[0];

    expect(await upgraded.previewPayout(0, alice.address)).to.equal(expected);

    const before = await ethers.provider.getBalance(alice.address);
    const tx = await upgraded.connect(alice).claimPayout(0);
    const receipt = await tx.wait();
    const after = await ethers.provider.getBalance(alice.address);

    expect(after - before + receipt!.gasUsed * receipt!.gasPrice).to.equal(expected);

    // And the other winner is still paid correctly afterwards.
    await expect(upgraded.connect(carol).claimPayout(0)).to.emit(upgraded, "PayoutClaimed");
  });

  it("leaves an open market bettable and settleable through the new flow", async () => {
    const { proxy, owner, alice, bob } = await setup();
    const proxyAddress = await proxy.getAddress();

    const V5 = await ethers.getContractFactory("BigMarketV5");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, V5);
    await upgraded.initializeV5();

    // Event 1 was still open at upgrade time; a new bet joins the existing pool.
    const poolBefore = (await upgraded.getFunction("getEvent")(1)).pools[2];
    await upgraded.connect(owner).placeBet(1, 2, { value: ethers.parseEther("1") });
    const poolAfter = (await upgraded.getFunction("getEvent")(1)).pools[2];

    expect(poolAfter).to.be.gt(poolBefore);

    const eventData = await upgraded.getFunction("getEvent")(1);
    await time.increaseTo(Number(eventData.endTime) + 1);

    await upgraded.proposeResolution(1, 2);
    await time.increase(6 * HOUR);
    await upgraded.finalizeResolution(1);

    // Alice backed outcome 2 pre-upgrade and is paid from the merged pool.
    await expect(upgraded.connect(alice).claimPayout(1)).to.emit(upgraded, "PayoutClaimed");
    // Bob backed outcome 0 and gets nothing, without reverting.
    await expect(upgraded.connect(bob).claimPayout(1)).to.emit(upgraded, "PayoutClaimed");
  });

  it("initializeV5 sets parameters once and refuses a second run", async () => {
    const { proxy } = await setup();
    const proxyAddress = await proxy.getAddress();

    const V5 = await ethers.getContractFactory("BigMarketV5");
    const upgraded = await upgrades.upgradeProxy(proxyAddress, V5);

    // Fresh from an upgrade the V5 parameters are all zero — that is why the deploy
    // script has to call initializeV5 rather than relying on the constructor.
    expect(await upgraded.disputeWindow()).to.equal(0n);

    await upgraded.initializeV5();

    expect(await upgraded.disputeWindow()).to.equal(6n * 3600n);
    expect(await upgraded.exitFeeBps()).to.equal(500n);
    expect(await upgraded.creatorFeeShareBps()).to.equal(2500n);

    await expect(upgraded.initializeV5()).to.be.revertedWith("V5 already initialized");
  });

  it("rejects an upgrade that reorders storage", async () => {
    // Guards the guard: if OZ validation were somehow not running, the assertions above
    // would pass vacuously. A deliberately incompatible layout must be refused.
    const { proxy } = await setup();
    const proxyAddress = await proxy.getAddress();

    const Bad = await ethers.getContractFactory("StorageBreakingV5");

    await expect(upgrades.upgradeProxy(proxyAddress, Bad)).to.be.rejected;
  });
});
