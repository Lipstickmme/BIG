# Can RugRush run on Azuro's contracts and liquidity?

Short answer: **the sportsbook already does. The crash game cannot, and the blocker is
governance, not engineering.** What we did instead was give RugRush the same *liquidity
design*, so third parties can back the game and earn its edge.

This is read from the protocol source, not from the marketing. Azuro describes itself as
permissionless, and for building a **front end** it genuinely is. For deploying **new game
logic against their pool**, it is not, and the distinction is a single `onlyOwner`.

---

## 1. The architecture

Azuro splits a pool into a **LiquidityPool** (the money) and one or more **Cores** (the
game logic). Cores plug into an LP and are the only contracts allowed to move its funds.
That is genuinely modular — `PrematchCore` and `BetExpress` are two cores sharing one
pool — and it is exactly the shape a crash game would want.

In v3 (what Chiliz runs) liquidity moved into a separate `Vault` with ERC-721 LP
positions, and bets arrive through a `Relayer`, but the core model is unchanged. From the
v3 ABIs in `@azuro-org/toolkit@6.4.0`:

- `LP`: `addCore`, `updateCoreSettings`, `checkCore`, `factory`, `vault`, `relayer`
- `Vault`: `addLiquidity`, `lockLiquidity`, `unlockLiquidity`, `withdrawLiquidityFor`
- `Core`: `putOrder`, `conditions`, `isOutcomeWinning`, `resolveConditions`, `resolvePayout`

## 2. Where it closes

Only the Factory can register a core with an LP, and only the Factory **owner** can
register a core *type*.

`Azuro-v2-public/contracts/LP.sol`:

```solidity
function addCore(address core) external override onlyFactory { ... }
```

`Azuro-v2-public/contracts/Factory.sol`:

```solidity
function updateCoreType(
    string calldata coreType,
    address coreBeacon,
    address azuroBetBeacon
) external onlyOwner { coreBeacons[coreType] = CoreBeacons(coreBeacon, azuroBetBeacon); }

function _getBeacons(string calldata coreType) internal view returns (CoreBeacons storage beacons) {
    beacons = coreBeacons[coreType];
    if (beacons.core == address(0)) revert UnknownCoreType();
}
```

`createPool` and `plugCore` are open to anyone — but both route through `_getBeacons`,
which reverts unless the Factory owner has already registered that core type. So:

| | Possible? |
| --- | --- |
| Build a front end on Azuro's odds and liquidity | **Yes** — this is what "permissionless" refers to, and what our sportsbook does |
| Create your own LP with your own liquidity via `createPool` | **Yes**, but only with Azuro's whitelisted core types — i.e. sports betting |
| Deploy a custom `RugRushCore` against any LP | **No.** Requires the Azuro DAO to register a core beacon |
| Draw on **Azuro's own** liquidity for a custom game | **No**, and this is the real ask |

Getting a `RugRushCore` whitelisted is a partnership conversation with Azuro governance —
a legitimate thing to pursue, but not a code change, and not something to plan a launch
around.

## 3. Even with permission, the model does not fit

Worth knowing before anyone opens that conversation. Azuro's Core is built around
**discrete outcomes of a condition, priced by the pool**:

```
putOrder -> conditions -> isOutcomeWinning -> resolveConditions -> resolvePayout
```

Odds come from Azuro's vAMM against pool liquidity and bet distribution. A crash game is
a different shape: the payout multiplier is chosen by the *player* — by when they sell, or
by an auto-sell target — along a continuum, and it is set by the curve, not by liquidity.

You could force it: one condition per round with outcomes as multiplier buckets ("rugs
above 2x", "above 5x"). But then the pool prices those buckets by its own margin, not by
the 1/x crash distribution, and the house edge becomes Azuro's rather than the game's
stated ~0.99%. That is a different game wearing a crash game's chart.

**Verdict: RugRush should keep its own contract.** Not a workaround — the right call.

## 4. Chiliz specifically

Azuro's toolkit tags Chiliz `@deprecated Chiliz is discontinued`, while Chiliz's own
developer docs still list Azuro as an ecosystem tool and the Azuro–Chiliz grant programme
is still published. Those disagree.

**I could not resolve it from here.** `rpc.chiliz.com`, `rpc.ankr.com/chiliz` and
`spicy-rpc.chiliz.com` are all blocked by this environment's egress policy, so the Chiliz
LP's actual liquidity is unverified. Before committing to Chiliz mainnet, read
`getReserve()` on the Vault at `0x32696E01c979E3F542EC49D95729f011eF8F3c28` — an empty
pool means the sportsbook has nothing to quote regardless of what the docs say.

The prediction market and RugRush do not depend on Azuro at all, so they run on Chiliz
either way.

## 5. What we changed

We cannot use Azuro's liquidity. We can use its **design** — and doing so fixed two real
defects in the process.

Before, RugRush's bankroll was the operator's float:

```solidity
function fundBankroll() external payable { bankroll += msg.value; }        // anyone
function withdrawBankroll(uint256 amount) external onlyOwner { ... }       // owner only
```

Anyone could fund it. **Only the owner could ever take it back.** So a third party backing
the table was making an irrevocable gift, and the operator could withdraw the whole pool
including other people's money at any moment.

RugRush now has a proper shared pool:

- **`deposit()`** mints shares priced off the pool's current value, so nobody buys into
  profits they were not exposed to. **`withdraw(shares)`** redeems them. Providers earn the
  house edge in proportion to their stake.
- **`donate()`** adds to the pool without minting — for an operator seeding or topping up a
  table without diluting anyone. Explicitly one-way, and named so.
- **`totalLocked`** reserves exposure against rounds that have not fully settled, and
  withdrawals cannot touch it. A provider cannot exit mid-round and leave the pool unable
  to pay a win it already accepted the risk for. It is held until the last position
  settles, not merely until the reveal — between those two the pool still owes the winners.
- **`withdrawBankroll` is gone.** The owner is an LP like anyone else, with no path to
  other people's liquidity.
- `tableMaxPayout()` now measures against free liquidity rather than the headline bankroll,
  so the table never advertises a ceiling out of money it has already committed.

Verified end to end on a local chain: a third-party LP deposited 2 into a 1 pool, three
rounds were played, and it withdrew exactly 2/3 of the edge the game generated —
`2.025` back on `2.0` in, with exposure locked at `0.0375` during each round and released
to zero on settlement.

Seven tests pin the behaviour, including the two former defects: money in is recoverable,
and the owner has no way to take the pool.

## 6. If you do want Azuro liquidity

Two routes, in order of realism:

1. **Ship the sportsbook on Azuro** — already built, and the affiliate address earns GGR
   on every bet. This is the supported way to monetise their liquidity and needs nobody's
   permission.
2. **Apply for a core-type whitelist** via the Azuro–Chiliz grant programme
   (<https://azuro.typeform.com/to/aWAau6gT>). Go in knowing the shape problem in §3: a
   crash game does not map onto their condition/outcome pricing, so the honest pitch is a
   *new core type*, not a reuse of the existing ones.
