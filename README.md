# SolGecko Draft

> **Rules v4 (3 Dec 2026):** scoring is now football-style points per starter (hat-trick +12, goal +8, assist +5, solid +2, quiet 0, yellow −2, red −5, own goal −8; beat the board average +2; best stock +3; captain ×2). Level points go to the higher average price change. Opening and closing prices are the first trade within 60 minutes of each target. See `web/lib/game.ts`; this replaces the average-return scoring described below.

A free fantasy league for tokenized stocks on Solana. See [PRD](PRD.md), [TRD](TRD.md) and the [plan](IMPLEMENTATION_PLAN.md).

## Run the app

From this folder:

```
npm --prefix web install
npm --prefix web run dev
```

Open http://localhost:3000. Without a published board the app shows labelled sample data.

## Gameweek pipeline

Run these inside `web/`. Copy `.env.example` to `.env` and add your CoinGecko Analyst key. Never commit `.env`.

| Step | Command | Needs |
|---|---|---|
| Test the Solana receipt | `npm run smoke:solana` | Devnet SOL |
| List Solana stock candidates | `npm run catalog` | Nothing |
| Publish the board | `npm run board` | Key |
| Lock saved squads and publish receipt (after cutoff) | `npm run lock` | Board, devnet SOL |
| Opening / closing prices | `npm run snapshot -- open` / `close` | Key, receipt |
| Score | `npm run settle` | Both snapshots |
| Pay staked leagues (after settle) | `npm run payout` | Funded escrow from stakes |
| Deploy the website (after lock or settle) | `npm run build:vinext` then `npx wrangler deploy --config dist/server/wrangler.json` | Cloudflare login |
| Update hosted tables | `npm run db:setup` | `.env.hosted` |
| Refresh Penalty Shootout past days | `npm run replay` | Key, board |
| Check a receipt | `npm run verify -- gw2` | Receipt |

- Gameweek dates live in `web/lib/week.json`.
- Squads are saved to the database. With the local one, stop the app before `lock`.
- Do not republish the board while drafting is open: saved squads may stop being valid.
- The fee payer is created in `web/.keys/` on first use. The devnet RPC faucet is closed, so fund its printed address at https://faucet.solana.com.
- Rebuild or restart the app after `board` or `lock`.

## Staked leagues

Devnet only. Stakes are held by the escrow program in `program/` (`7nnsdECv4bpnQ2fE17VG32q8s588JJSnzf7sRy5T8qMw`).

- The host's first stake opens the league on chain; each member then stakes once, up to 10.
- After the deadline the app's scoring authority (`web/.keys/escrow.json`) settles: it can only pay that league's stakers and must pay the whole pot. `npm run payout` does this after `settle`.
- If nothing is settled within 3 days of the closing prices, each player can reclaim their own stake.
- Players still trust the app for the scores. The program is unaudited and not for real money.

Check the deployed program with `node --env-file-if-exists=.env scripts/escrow-smoke.ts`.

## CoinGecko

Endpoints: coin list with platforms (catalog), on-chain token price (quotes), on-chain token OHLCV (fantasy price history). Data by Coingecko API.

## Solana

The lock publishes a Memo `solgecko-draft:v4:<weekId>:<sha256>` on devnet, covering the rules version, times, board with fantasy costs and every squad with a nonce. `verify` recomputes the hash and checks the confirmed transaction.

## Current limits

- Accounts use a team name; connecting a wallet is the only way back in on another device. There is no rate limiting yet.
- Staked leagues use devnet SOL only.
- Without `DATABASE_URL` the app uses an embedded database in `web/data/pg`, for local use only.
- Scripts are run by hand; there is no persistent worker.
- Catalog matching is by token name. Confirm mints against issuer lists and review for non-company assets.
- Sector data is not available yet.
- The leaderboard shows only the latest settled Gameweek (`web/lib/results.json`).
- Scoring uses JavaScript numbers, not the decimal arithmetic the TRD calls for.
