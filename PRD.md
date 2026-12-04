# SolGecko Draft · Product requirements

> **Rules v4 (3 Dec 2026):** scoring is now football-style points per starter (hat-trick +12, goal +8, assist +5, solid +2, quiet 0, yellow −2, red −5, own goal −8; beat the board average +2; best stock +3; captain ×2). Level points go to the higher average price change. Opening and closing prices are the first trade within 60 minutes of each target. See `web/lib/game.ts`; this replaces the average-return scoring described below.

**Five-a-side: build a squad of 10 tokenized stocks with $65 in fantasy credits. Start five, bench five, and see where you finish each Gameweek.**

*Format changed on 3 December 2026 from 15 picks ($100, 11 starters) because too few stocks trade. Where the text below still says otherwise, this line wins.*

## Game format

- Anyone can create a team for free and compete on the public Gameweek leaderboard. Each team enters one squad per Gameweek. Friends can also join free invite-only leagues that rank their existing public entries.
- Target a tracked catalog of roughly 900–1,000 distinct underlying companies with stock tokens on Solana, subject to verified CoinGecko coverage. Each Gameweek publishes the subset with adequate pricing history and recent trading. Include eligible penny stocks and lesser-known companies. Managers can search by company or ticker, filter by sector, fantasy cost and market price, and sort with clear labels.
- The draft board contains only tokenized stocks on Solana. Multiple managers can select the same asset. A squad must contain 15 distinct assets, split into 11 starters and an ordered bench of four. All 15 count toward the $100 budget.
- Each stock has a fantasy cost, displayed separately from its live USD market quote. Better past performers generally cost more. The fantasy price list is published before drafting and stays fixed for that Gameweek. The $100 is a team-building constraint, and scores weight each eligible starter equally regardless of its draft price.
- Managers may rebuild within the weekly budget or carry forward their previous squad if it still fits the new prices. Changes end at the published deadline.
- Each Gameweek scores the percentage price changes from the first scheduled U.S. equities session to the last. A stock with valid prices at both boundaries counts even if its price was flat or fell. If a starter lacks valid data, the first eligible bench stock replaces it. If a team still cannot field 11 scorable positions, it is shown as unranked that week.
- A confirmed Solana receipt commits the Gameweek rules and frozen squads before the price window. Results show prices, scores, substitutions and the verification link.

## User stories and acceptance

| As a… | I want to… | Acceptance |
|---|---|---|
| Manager | Build a squad with $100 | The builder shows 15 slots, each fantasy price, and budget remaining. I can find low-cost or lesser-known stocks without scrolling the entire board. The server rejects duplicates, ineligible picks, or any squad over $100. |
| Manager | Set my starters and bench | I can assign exactly 11 starters, order four substitutes, and edit before cutoff. The server rejects late edits. |
| Competitor | Compare my Gameweek result | The public leaderboard shows team aliases, weekly points and rank. The score detail explains each counted asset and any substitution. |
| League host | Compete with friends | I can create a private league and share an invite. Its leaderboard ranks members' existing Gameweek entries. |
| Competitor | Verify the lineup lock | A results link opens the Solana receipt and exposes the data needed to verify the revealed lineup. |

## Hackathon

Submit under **Consumer Apps**. The product is a public fantasy competition. CoinGecko powers draft prices and settlement, and Solana makes the lock verifiable. The demo uses a compressed session during regular U.S. market hours. The pilot uses weekly rounds. Private leagues with real-money stakes are a future product decision. The hackathon build supports free private leagues. Captain multipliers, formations, and transfer penalties are outside the MVP.

The event closes **15 December 2026 at 23:59 UTC**, or **16 December at 00:59 in Lagos**. [Superteam Earn](https://superteam.fun/earn/hackathon/long-tail/) · [Long Tail Builder Kit](https://faint-thicket-5vqq.here.now/index.html)

FPL provides the reference for the squad budget, 15 selections, starting 11 and ordered substitutes. SolGecko Draft uses stock returns for its weekly fantasy prices. FPL's official in-season price changes are based on transfer activity. [Fantasy Premier League guide](https://fantasy.premierleague.com/ar/help) · [Official price-change FAQ](https://fantasy.premierleague.com/help/faqs)
