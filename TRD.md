# SolGecko Draft · Technical requirements

> **Rules v4 (3 Dec 2026):** scoring is now football-style points per starter (hat-trick +12, goal +8, assist +5, solid +2, quiet 0, yellow −2, red −5, own goal −8; beat the board average +2; best stock +3; captain ×2). Level points go to the higher average price change. See `web/lib/game.ts`; this replaces the average-return scoring described below.

[PRD](PRD.md) · [Implementation plan](IMPLEMENTATION_PLAN.md)

*3 December 2026: squads are now 10 picks (5 starters, 5 bench) within $65, rules version v3. This overrides the 15-pick, $100 figures below.*

## Architecture and lifecycle

Use Next.js and TypeScript, PostgreSQL, and a persistent Node worker. The web API handles accounts, squads and league membership. The worker publishes Gameweeks, locks entries, captures CoinGecko prices and settles the leaderboard. The CoinGecko API key and Solana fee-payer signer stay server-side.

```mermaid
flowchart LR
    A["Join public Gameweek"] --> B["Draft 15 stocks for $100 or less"]
    B --> C["Choose 11 starters and order four bench stocks"]
    C --> D["Freeze entries at cutoff and publish Solana receipt"]
    D --> E["Capture opening and closing CoinGecko prices"]
    E --> F["Apply eligible bench replacements and score"]
    F --> G["Publish global and private league ranks"]
    G --> B
```

## Asset board and fantasy cost

Target a tracked catalog of roughly 900–1,000 distinct underlying company stocks across verified Solana issuers, including xStocks and Ondo where covered. Keep one canonical mint per underlying for a Gameweek, selected before drafting based on historical coverage, quote freshness and liquidity. Exclude ETFs and keep observed catalog counts separate from Gameweek eligibility. Measure coverage before setting launch expectations. Price eligible assets by Solana mint with CoinGecko's on-chain simple price endpoint, using batches of up to 100 addresses on Analyst and respecting provider rate limits. Retain the USD quote, last-trade timestamp and available liquidity metrics. Publish source attribution on every data display. [CoinGecko on-chain prices](https://docs.coingecko.com/reference/onchain-simple-price)

Rank candidates by percentage return across the last four completed weeks using valid historical snapshots. Use opening and closing snapshots from the same documented data source and omit candidates with missing history from that ranking. Break ranking ties by mint. Assign fantasy prices of $10 to the top 20%, $7 to the next 30%, $4 to the next 30%, and $3 to the bottom 20%. For the first Gameweek, use CoinGecko historical data or collect a history before launch. For a demo without four weeks of valid history, disclose a shorter lookback and lock it in the rules. Store prices as integer cents.

Before opening a Gameweek, validate that the cheapest 15 fit within $100 and the most expensive 15 exceed it. Return the board to draft if either check fails. Also track pick concentration per Gameweek, including median shared picks across teams and the most-selected stocks. Use these observations to tune tier cutoffs and discovery filters. A roster combining five $10 picks, four $7 picks, four $4 picks and two $3 picks costs exactly $100.

## Data and API

- `assets` identifies chain, mint, underlying, issuer and display name. `gameweeks` stores deadlines, rules version, state, commit digest and receipt. `gameweek_assets` stores the fixed board and fantasy prices, unique by Gameweek and mint.
- `teams`, `sessions`, `squads` and `squad_picks` store one squad per team per Gameweek, with distinct mint and slot constraints. Slots 1–11 start. Slots 12–15 are bench priority. Keep a stable opaque public alias per team and keep credentials private.
- `leagues` and `memberships` map invite-only groups to teams. Group rankings query the same settled scores as the global leaderboard. `snapshots` and `results` store immutable scoring inputs and outputs.
- Expose Gameweek and board reads, authenticated squad upserts, invite creation and join, leaderboard reads and receipt verification. Scope private ranks to members. Validate membership and the entire squad server-side. Lock the Gameweek row during save and use database wall-clock time to reject requests at or after cutoff.

## Lock and scoring contract

1. Close drafting before the scheduled opening observation. Freeze the board and squad versions atomically. Hash compact canonical UTF-8 JSON containing rules version, cutoff and observation targets, board sorted by mint with fantasy costs, and squads sorted by alias with nonce and picks in slot order. Use SHA-256 and an application-signed Memo containing `solgecko-draft:v2:<weekId>:<digest>`. Require successful confirmation before opening. If the lock deadline expires, cancel the Gameweek. Reveal the commitment payload and link after settlement. [Solana Memo Program](https://solana.com/developers/cookbook/transactions/add-memo)
2. Use an exchange calendar for the first and last sessions, including holidays and early closes. For both boundaries, choose observation targets during market hours, leaving a 60-minute retry window (widened from five minutes on 3 Dec 2026: most board tokens trade too rarely for that). The closing window may run past market close, since the tokens trade around the clock. Fetch deterministic batches with bounded concurrency and retry only missing or invalid observations within the scoring window. For each asset and boundary, keep the first positive quote with a last-trade timestamp at or after the target and within the retry window. Persist timestamps and use decimal arithmetic. Store missing observations explicitly.
3. Compute each eligible asset's return as `close / open - 1`. Walk starting slots in order and use the next eligible, unused bench asset where a starter is missing data. Flat and negative returns remain eligible. Mark incomplete teams unranked. Average the 11 counted returns, round once to integer basis points, and sort descending. Ties share competition rank. Mark provider-wide failures as cancelled.
4. Guard worker transitions with database leases and unique keys. Persist signed transaction bytes and signature before broadcast. Reconcile by signature before retrying. Write results and terminal state atomically. Index leaderboard reads by Gameweek and score and paginate. Share price snapshots and one receipt per Gameweek across all leagues. Paginate and search the board server-side by name or ticker. Support sorting and filtering by fantasy cost, USD price, and sector where available.
