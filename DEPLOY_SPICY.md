# Deploying to Chiliz Spicy (testnet)

Everything below has been rehearsed end-to-end against a local chain — the deploy scripts,
the V4→V5 upgrade, and the RugRush round loop all run clean. What has **not** happened is
a real deploy: that needs a funded key, which only you can hold.

Spicy is a good target for **the prediction market and RugRush** — free gas, and those are
our own contracts, so they behave identically anywhere.

> **The sportsbook will not work here.** Azuro tags Chiliz and Spicy discontinued in their
> own toolkit; only Polygon and Base still carry a live feed. The app now says so on a dead
> chain instead of showing an empty board. To exercise the Azuro half, use Polygon Amoy
> (`--network amoy`, `NEXT_PUBLIC_DEFAULT_CHAIN=polygon`). See
> [`CHAIN_STRATEGY.md`](./CHAIN_STRATEGY.md).

---

## 1. A key, and where it must not go

Generate a **fresh** key used for nothing else. This is a hot key sitting in a `.env` on a
build machine; it will end up owning the contracts, so give it nothing you would miss.

```bash
cd contracts
node -e "const w=require('ethers').Wallet.createRandom(); console.log('address:',w.address); console.log('key    :',w.privateKey)"
```

```bash
cp env.template .env
```

Set `PRIVATE_KEY` in `contracts/.env`. That file is gitignored — check before you commit
anything: `git status --short` should never list it.

> The account that deploys becomes `owner()` of both contracts, and owner can upgrade the
> implementation — which on a UUPS proxy means replacing the logic entirely. It cannot
> touch the RugRush liquidity pool; there is no owner drain. On mainnet the owner must be
> a multisig, not the key you deployed with. Transfer ownership immediately after
> deploying.

## 2. Fund it

Chiliz Spicy faucet: <https://spicy-faucet.chiliz.com> — paste the address, take the CHZ.

You need enough for gas plus whatever bankroll you want the crash game to hold. ~20 CHZ is
comfortable for a first pass.

```bash
npx hardhat run scripts/networks.ts --network spicy 2>/dev/null || true
# or just check the balance during deploy — the scripts print it and refuse to run at zero
```

## 3. Deploy the prediction market

New chain, so deploy V5 directly rather than walking V1→V5:

```bash
npm run compile
npm run deploy:market -- --network spicy
```

It writes `deployments/spicy.json`, copies the ABI into `frontend/lib/abi.json`, and
verifies the V5 parameters actually initialised rather than assuming so.

Then grant a resolver — the account allowed to propose market results. Deliberately
separate from admin, so keep them different accounts if you can:

```bash
npx hardhat console --network spicy
> const m = await ethers.getContractAt("BigMarketV5", "<proxy address>")
> await m.setResolver("<resolver address>", true)
> await m.authorizeCreator("<creator address>")
```

### If you already have a live V4 proxy

Do **not** use `deploy:market` — it refuses to run over an existing deployment. Upgrade:

```bash
npm run upgrade-v5 -- --network <network>
```

This runs OpenZeppelin's storage-layout validation and reverts if V5 is not compatible,
then calls `initializeV5()` to set parameters that are zero on a freshly upgraded proxy.
The upgrade is covered by `test/UpgradeV4toV5.test.ts`, which populates a V4 proxy with
markets, bets, referrals and a resolved event, upgrades it, and asserts every slot
survives.

## 4. Deploy RugRush

```bash
RUGRUSH_BANKROLL=10 RUGRUSH_TARGET_SEATS=8 npm run deploy:rugrush -- --network spicy
```

**The bankroll is not decoration and neither is the seat count.** A player with no
auto-sell target could ride the curve to the table ceiling, so the contract reserves that
whole amount as exposure the moment they buy in. Leave the ceiling at the contract default
against a small bankroll and the first such player eats the entire round budget — everyone
after them is turned away with `Round is full`, and the game is silently single-player.
That is exactly what the shipped defaults used to do.

`deploy:rugrush` now derives `maxPayout`, `maxStake` and `minStake` from the bankroll it
actually funded and the seats you asked for. It prints all four numbers; read them.

The bankroll is a shared pool. The deploy script's seed money is a real `deposit()`, so
the deployer holds LP shares and can withdraw them like anyone else — and anyone else can
`deposit()` to back the table and earn the edge. There is no owner drain. See
[`AZURO_LIQUIDITY.md`](./AZURO_LIQUIDITY.md).

Whenever liquidity changes, re-size the table — it does not track the pool on its own, and
after a drawdown it will keep promising a ceiling the house can no longer cover:

```bash
RUGRUSH_TARGET_SEATS=8 npm run rugrush:tune -- --network spicy
```

## 5. Run the round operator

The contract cannot drive itself. Nothing happens until this runs:

```bash
npm run rugrush:operate -- --network spicy
```

It commits a seed, opens betting, starts the curve, reveals, repeats. Cadence is tunable
via `RUGRUSH_BETTING_MS`, `RUGRUSH_RUN_MS`, `RUGRUSH_INTERMISSION_MS`.

**The seed store is a secret.** Unrevealed server seeds live in
`deployments/rugrush-seeds.json` (gitignored, mode 0600). Lose it mid-round and those
rounds cannot be settled — anyone can void them after the reveal window and every stake
refunds, which is the designed failure mode, but the house neither wins nor loses those
rounds. On restart the operator reveals anything it left hanging; that recovery path has
been exercised.

For anything beyond a testnet, put the seeds in a KMS rather than on the operator's disk.

## 6. Point the frontend at it

```bash
cd ../frontend
cp env.template .env.local
```

```
NEXT_PUBLIC_CONTRACT_ADDRESS=<market proxy from step 3>
NEXT_PUBLIC_RUGRUSH_ADDRESS=<rugrush proxy from step 4>
NEXT_PUBLIC_DEFAULT_CHAIN=chiliz
NEXT_PUBLIC_SHOW_TESTNETS=true
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=<your id>
NEXT_PUBLIC_AFFILIATE_ADDRESS=<your wallet>
```

`SHOW_TESTNETS=true` is what puts Spicy in the network picker at all.

```bash
npm run dev
```

Wallets hold native CHZ but the Azuro bet token is WCHZ, so `/wallet` wraps 1:1 — relevant
only if you later point at a chain with a live feed.

---

## What will break first, and why

_(Applies when you point at Polygon; on Spicy the book is off by design.)_

**The sportsbook, on its first real request.** This is the honest weak point. The Azuro
client was written from `Azuro-protocol/toolkit@6.4.0` source — endpoint paths, request
bodies and EIP-712 type definitions transcribed directly — but `api.onchainfeed.org` is
unreachable from the environment it was built in, so **no response has ever been
observed.** Field-level mismatches are likely, not hypothetical.

Work through it in this order, because each step tells you something different:

1. `/sports` empty → the feed request. Open the network tab; check the request against
   `lib/azuro/feed.ts` and confirm the right `environment` is going up (`PolygonUSDT`, or
   `PolygonAmoyUSDT` on the testnet).
2. Games listed but no prices → `getConditionsByGameIds`, or the grouping in
   `groupConditionsByMarket`. The API returns market and outcome titles directly, so if
   titles render and odds do not, it is the `outcome.odds` field name.
3. Odds shown but the bet is rejected → the relayer. `getRelayerFee` and the ERC-20
   approval are the usual causes: the approval must cover `stake + relayerFee` and go to
   the **Relayer** contract, not Core.
4. Signature rejected → the EIP-712 payload. Compare `getBetTypedData` against
   `CLIENT_DATA_TYPES` field order; typed-data hashing is order-sensitive.

None of that applies on Spicy, where the feed is discontinued outright — debug the Azuro
client against Polygon Amoy or Polygon mainnet, not here.

**RugRush should work immediately** — it depends on nothing external.

**The prediction market should work immediately.** Note the resolution flow changed:
propose → 6h dispute window → finalize. On testnet, shorten it so you can actually watch a
market settle:

```
> await m.setResolutionParams(3600, ethers.parseEther("0.01"))   // 1h window
```

## Before any of this touches mainnet

- Transfer ownership of both proxies to a multisig
- An audit. The contracts are unaudited and hold user funds
- Move responsible-gambling and KYC state server-side — they are `localStorage` today,
  which means a new wallet is a new profile
- Replace the in-memory ramp store (`lib/ramp/store.server.ts`) with something durable, or
  deposit webhooks are lost on restart
- Replace `RESTRICTED_COUNTRIES` in `lib/platform/kyc.ts` with the list your licence
  actually requires
