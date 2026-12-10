# SolGecko Draft: submission pack

## Submission text

**Name:** SolGecko Draft
**Track:** Consumer Apps
**Live app:** https://draft.stacka.xyz
**Code:** https://github.com/dev-doji/solgecko-draft
**Demo video:** (add the link)

**One line:** Fantasy football where your players are assets that trade as tokens on Solana.

**What it is:** Pick a five-a-side squad from tokenized stocks, ETFs and gold, pre-IPO tokens and meme coins, and score points from the week's real price moves: goals for rises, cards for falls, with a captain who counts double. Between gameweeks, play a Penalty Shootout against the computer on a secret past day, with ten picks mixed from all four classes, at four difficulty levels or against a friend, and climb the leaderboard. It installs on a phone like an app. Friends can run private leagues, free or staked in devnet SOL.

**Why it matters:** Millions of tokens sit beyond the top 100, including tokenized stocks, funds and commodities. A game gives people a reason to look at them and learn how they move, without buying any.

**How CoinGecko is used:** Every price comes from the CoinGecko API: on-chain token prices score the week, daily candles set fantasy costs and charts, hourly candles replay past days, and category lists build the ETF, pre-IPO and meme coin groups.

**How Solana is used:** Assets are identified by their Solana mints. Wallets sign in with a message. Each locked gameweek is fingerprinted in a Memo transaction. A deployed escrow program holds league stakes. Match packs and season passes are verified devnet transfers.

**How it could earn:** Free daily matches bring players in; match packs, a season pass and sponsored shootouts pay for it. Players buy play and extras, never cash winnings against the computer. Prices are untested ideas.

**Honest limits:** Devnet only. The escrow program is unaudited. Players trust the app for scores. Many tokens trade rarely, so some picks go unpriced and are replaced from the bench.

## Demo video script (about 2 minutes 40 seconds)

| Time | Show | Say |
|---|---|---|
| 0:00–0:15 | Home page top | "SolGecko Draft is fantasy football for assets on Solana. Every price comes from CoinGecko." |
| 0:15–0:45 | Market tabs; open one stock chart, then ETFs, pre-IPO, meme coins | "Tokenized stocks, ETFs and gold, pre-IPO companies and the long tail of meme coins." |
| 0:45–1:15 | Draft, My Squad, choose captain, save | "Mix any of the four classes: five starters, five on the bench, a budget and a captain. Rises are goals, big falls are cards." |
| 1:15–1:50 | Shootout: pick ten, take kicks, final score | "Between gameweeks, play the computer on a secret past day. The better move scores." |
| 1:50–2:00 | Shootout leaderboard | "Every finished match counts on the table." |
| 2:00–2:25 | Leagues: connect wallet, create staked league, sign the stake, open it in Solana Explorer | "Private leagues stake devnet SOL in our escrow program." |
| 2:25–2:40 | Gameweek receipt in Explorer, or the shootout leaderboard | "Squads are fingerprinted on Solana before prices are known. Data by CoinGecko API." |

Recording tips:
- Record on https://draft.stacka.xyz with the wallet set to devnet and some test SOL in it.
- Never show `.env` files, API keys, the RPC address or a wallet's recovery phrase.
- Gameweek 4 stays open until 22 December, so record drafting and saving a squad; there are no weekly results to show.
- Upload so that anyone with the link can watch.

## Checklist before 15 December, 23:59 UTC

- [x] Public GitHub repository, with no keys in it
- [x] Newest features deployed to draft.stacka.xyz
- [ ] A real wallet tested on the live site (purchase and stake)
- [ ] After judging: Gameweek 4 locked (22 December, 14:25 UTC), priced and settled
- [ ] Demo video under 3 minutes, viewable by anyone
- [ ] Posts on X tagging @coingecko_api and @superteam
- [ ] Submitted through the Consumer Apps listing on Superteam Earn
