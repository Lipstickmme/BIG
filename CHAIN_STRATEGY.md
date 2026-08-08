# Which chain to launch on

Chiliz was the plan. Azuro's feed is discontinued there, so it can't carry the sportsbook.
This is what's actually left, and the recommendation.

**Launch the sportsbook on Polygon.** Keep Base as the second network. Keep Chiliz for the
prediction market and RugRush only, and say so in the UI.

---

## 1. The shortlist is two

Azuro has deployed to more chains than it maintains. From their own toolkit
(`@azuro-org/toolkit@6.4.0`, `src/config.ts` and `src/envs.ts`):

| Chain | Bet token | Azuro status |
| --- | --- | --- |
| **Polygon** | USDT (6dp) | **live** |
| **Base** | WETH (18dp) | **live** |
| Gnosis | WXDAI | `@deprecated Gnosis is discontinued` |
| Chiliz | WCHZ | `@deprecated Chiliz is discontinued` |
| BSC | USDT | `@deprecated BSC is discontinued` |

The deprecation tags are Azuro's, not ours. The contracts remain deployed on every one of
these — which is the trap, because a discontinued chain is indistinguishable from a working
one until the feed answers with nothing.

So the real choice is Polygon or Base.

## 2. Polygon, because bets settle in a stablecoin

This is the argument that decides it, and it is not about TVL.

**On Base, Azuro's bet token is WETH.** A bettor staking 0.1 WETH at 2.00 is not only
betting on the match — they are long ETH for the duration. If ETH falls 6% overnight, a
winning bet can still be worth less than the stake. The house has the mirror problem: the
RugRush bankroll and the market's pools would be ETH-denominated, so the operator carries
price risk on liquidity that is supposed to be neutral.

**On Polygon it is USDT.** A 10 USDT stake at 2.00 returns 20 USDT. That is what a bettor
expects, and it is what makes the VIP/rakeback maths in `lib/platform/vip.ts` mean anything
— a "share of house edge" is incoherent if the unit of account moves.

For a sportsbook this is close to decisive. Books quote in money.

## 3. The secondary arguments, and their limits

**Liquidity.** Azuro's TVL has historically concentrated on Polygon — around 90%+ of it
per Messari's overview. But their total TVL has fallen a long way (a mid-2026 snapshot puts
it near $1M against $9.8M earlier), so this argues for Polygon *relative to Base* while
also being a reason to check the pool before committing to either. See §5.

**Users vs liquidity.** Base leads L2 stablecoin liquidity (~$4.7B vs Polygon's ~$3.4B),
but Polygon has roughly twice the stablecoin *users* (~7M vs ~3.3M). For a consumer betting
product, users matter more than depth — we are not moving size, we are taking many small
stakes.

**Audience fit.** Base is the strongest consumer/social chain and would be the better story
for the RugRush half. That is a genuine point for Base, and the reason to keep it as
network two rather than dropping it.

**Ramps.** All three configured providers (Transak, MoonPay, Mercuryo) cover Polygon and
Base. Chiliz is covered by Transak and Mercuryo but not MoonPay — already encoded in
`lib/ramp/providers.ts`.

**Gas.** Both are cheap enough that it doesn't decide anything. RugRush is the gas-heavy
part — a manual sell is a transaction per player per round — and Base is marginally
cheaper, but not enough to outweigh §2.

## 4. So what happens to Chiliz

Keep it, scoped honestly.

The prediction market and RugRush are our contracts. They touch nothing of Azuro's and run
on Chiliz exactly as well as anywhere else. Chiliz is still the right home for a fan-token
audience, and a crash game plus fan-token prediction markets is a coherent product there.

What is **not** available on Chiliz is the Azuro sportsbook. That is now encoded rather
than implied: every chain carries a `feedStatus`, and on a discontinued chain the book
renders an explicit notice with a switch-network prompt instead of an empty fixture list.
Before this, a bettor on Chiliz saw a blank page and no reason.

If Azuro revives Chiliz, it is a one-word change in `lib/azuro/config.ts`.

## 5. Verify before you commit

Two things I could not check from here, both worth doing first — this environment's egress
policy blocks Azuro's API, its subgraphs, and every Chiliz RPC.

1. **Is the Polygon pool actually deep?** Read `getReserve()` on the Vault at
   `0x1a0612FE7D0Def35559a1f71Ff155e344Ae69d2C`. A thin pool caps `maxBet` and the book
   will refuse real stakes no matter how good the UI is.
2. **Does the feed return games?** `GET https://api.onchainfeed.org/api/v1/public/market-manager/games-by-filters?environment=PolygonUSDT&gameState=Prematch`.
   If that is empty, nothing downstream matters.

Do both before writing another line of sportsbook code. They take a minute and they decide
whether the Azuro integration is worth shipping at all.

## 6. If Azuro turns out to be dead everywhere

Worth naming, because §5 might come back empty and the TVL trend is not encouraging.

The platform does not fall over. The prediction market and RugRush are self-contained, and
`BigMarketV5` can list sports questions as ordinary parimutuel markets — no oracle feed
required beyond resolving them, which the propose/dispute/finalize flow already handles.
What would be lost is live odds, in-play betting and cashout, which are the things a pooled
protocol buys you.

The alternative feeds worth pricing at that point are SX Network and Overtime/Thales, both
of which run their own liquidity. That is a larger piece of work than swapping a config
value: their market models differ, so `lib/azuro/` would need a sibling rather than an
edit. The feed layer is already isolated behind `lib/azuro/feed.ts`, which is the seam.

---

## Configuration

```
# Polygon (recommended)
NEXT_PUBLIC_DEFAULT_CHAIN=polygon

# Base
NEXT_PUBLIC_DEFAULT_CHAIN=base

# Chiliz — prediction market and RugRush only, no sportsbook
NEXT_PUBLIC_DEFAULT_CHAIN=chiliz
```

Polygon is the default when unset. Testnets appear only with
`NEXT_PUBLIC_SHOW_TESTNETS=true`.
