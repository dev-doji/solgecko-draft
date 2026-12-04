# SolGecko Draft

Fantasy football, played with assets that trade as tokens on Solana.

**Live:** https://draft.stacka.xyz · Built for the Long Tail Solana hackathon, Consumer Apps track · Data by Coingecko API · Devnet only, no real money.

## What you can do

- **Weekly game.** Draft five starters and five substitutes within a fantasy budget, mixing tokenized stocks, ETFs, gold and commodities, pre-IPO tokens and meme coins, pick a captain, and score football-style points from the week's price moves.
- **Penalty Shootout.** Your ten against the computer's ten on a secret past day, mixed from all four asset classes: five kicks, then sudden death. Four difficulty levels, five free matches a day, with a leaderboard.
- **Play a friend.** Send a challenge link or take an open one; each side picks ten without seeing the other's.
- **Private leagues.** Free, or staked in devnet SOL through an escrow program.
- **Market home page.** Prices, four-week charts and breakdowns for each asset class.
- **Asset pages.** A table of every asset; each has up to a year of price history, performance by period, and a link to its CoinGecko page.

## Install it on a phone

SolGecko is a web app you can install. Android (Chrome): menu → **Install app**. iPhone (Safari): Share → **Add to Home Screen**. It needs a connection to play.

## Setup

Needs **Node.js 24** or newer.

```
cd web
npm install
cp .env.example .env      # then add your CoinGecko API key to .env
npm run dev
```

Open http://localhost:3000.

- No database to install: without `DATABASE_URL` the app uses an embedded Postgres in `web/data/pg`.
- The published board and the shootout's past days are included, so the app runs without a key. Latest prices need `COINGECKO_API_KEY`.
- A wallet (Phantom, Solflare or Backpack, set to devnet) is only needed for staked leagues and purchases. Free test SOL: https://faucet.solana.com.
- `npm test` runs the tests.

### Settings (`web/.env.example`)

| Name | Purpose |
|---|---|
| `COINGECKO_API_KEY` | CoinGecko API key, used by the server and scripts only |
| `SOLANA_RPC_URL` | Devnet RPC address. Empty uses the public endpoint |
| `DATABASE_URL` | Postgres connection string. Empty uses the embedded database |
| `COOKIE_INSECURE` | Set to `1` to test a production build over plain http |
| `ESCROW_SECRET_KEY`, `TREASURY_SECRET_KEY`, `HOSTED` | Hosting only |

Never commit `.env`, `.env.hosted`, `.dev.vars` or `web/.keys/`. They are in `.gitignore`.

## A two-minute tour for judges

1. **Home:** switch between the four asset classes, then open one asset's chart.
2. **Shootout:** create a team (a name is enough), pick ten within $60 and take the kicks.
3. **Leaderboard → Penalty shootout:** your result is ranked.
4. **Draft** and **My Squad:** build a weekly squad and choose a captain.
5. Optional, with a devnet wallet: buy a match pack, or create and stake in a private league.

## How Coingecko API is used

CoinGecko is the source of every price in the game. Calls use the Pro base URL and run on the server or in scripts, never with the key in the browser. Code: [`web/lib/coingecko.ts`](web/lib/coingecko.ts).

| Endpoint | Used for |
|---|---|
| `/coins/list?include_platform=true` | Finding Solana mint addresses |
| `/coins/markets?category=…` | Listing meme coins, tokenized ETFs, gold, commodities and pre-IPO tokens |
| `/onchain/simple/networks/solana/token_price/{mints}` | Latest prices on the home page; opening and closing prices that score the week; pool liquidity and last-trade time |
| `/onchain/networks/solana/tokens/{mint}/ohlcv/day` | Fantasy costs, four-week charts and recent form |
| `/onchain/networks/solana/tokens/{mint}/ohlcv/hour` | Replaying past days in the Penalty Shootout |
| `/coins/solana/contract/{mint}` and `/market_chart` | Asset pages: description, market value, volume and a year of daily prices |

How the data is kept honest:

- A weekly price counts only if the token traded within 60 minutes after the target time. A starter without one is replaced from the bench.
- Pools that are too small, and price series with implausible jumps, are left out.
- "Data by Coingecko API" is shown where the data appears.

## How Solana is used

| Use | Detail |
|---|---|
| Tokenized assets | Every playable asset is a Solana token, identified by its mint |
| Wallet sign-in | The wallet signs a one-time message; no fee |
| Gameweek receipt | Locking publishes a Memo `solgecko-draft:v4:<weekId>:<sha256>` covering the rules version, times, board with costs and every squad. `npm run verify` recomputes it |
| Escrow program | [`program/`](program/), deployed to devnet at `7nnsdECv4bpnQ2fE17VG32q8s588JJSnzf7sRy5T8qMw`. Holds league stakes, pays only that league's stakers and the whole pot, and lets players reclaim stakes if nothing settles within 3 days of closing prices |
| Purchases | Match packs and season passes are devnet transfers, checked on chain and usable once |

Players still trust the app for the scores. The program is unaudited and not for real money.

## Running a Gameweek

Run inside `web/`. Gameweek dates are in `lib/week.json`.

| Step | Command | Needs |
|---|---|---|
| Test the Solana receipt | `npm run smoke:solana` | Devnet SOL |
| List Solana stock candidates | `npm run catalog` | Nothing |
| Publish the board | `npm run board` | Key |
| Add the other asset classes to the board | `npm run board:assets` (also run by `board`) | `lib/assets.json` |
| Lock squads and publish the receipt (after cutoff) | `npm run lock` | Board, devnet SOL |
| Opening / closing prices | `npm run snapshot -- open` / `close` | Key, receipt |
| Score | `npm run settle` | Both snapshots |
| Pay staked leagues | `npm run payout` | Stakes |
| Check a receipt | `npm run verify -- gw2` | Receipt |
| Rehearse a whole round quickly (about two hours) | `npm run rehearse` | Key, devnet SOL |
| Refresh shootout days and the other asset markets | `npm run replay` | Key, board |

- Do not republish the board while drafting is open: saved squads may stop being valid.
- With the embedded database, stop the app before `lock` or `payout`.
- The fee payer is created in `web/.keys/` on first use.
- `lock` and `payout` also read `.env.hosted` if present, so they act on the hosted database.

## Hosting (Cloudflare Workers + Neon)

```
cd web
npm run db:setup          # needs DATABASE_URL in .env.hosted
npm run build:vinext
npx wrangler deploy --config dist/server/wrangler.json
```

Set `COINGECKO_API_KEY`, `DATABASE_URL`, `SOLANA_RPC_URL`, `ESCROW_SECRET_KEY` and `TREASURY_SECRET_KEY` with `npx wrangler secret put`. The public devnet RPC refuses Cloudflare, so use a provider's devnet address. Change the domain in `wrangler.jsonc`.

## Current limits

- No rate limiting. A new team gets a new set of free matches.
- Paid shootout matches count towards the shootout leaderboard.
- Accounts use a team name; a connected wallet is the only way back in on another device.
- Gameweek scripts are run by hand; there is no persistent worker, and the site is redeployed to show results.
- The weekly leaderboard shows only the latest settled Gameweek.
- Weekly bonuses compare with the whole board, so volatile meme coins weigh heavily on its average and best performer.
- ETF and pre-IPO groups are small because few of those tokens trade often.
- Pre-IPO tokens are not shares in those companies.
- Catalog matching is by token name; sector data is not available.

## Planning documents

[PRD](PRD.md), [TRD](TRD.md) and the [plan](IMPLEMENTATION_PLAN.md) record the original design. This README describes what is built.
