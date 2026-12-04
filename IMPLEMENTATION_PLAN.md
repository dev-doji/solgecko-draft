# SolGecko Draft · Implementation plan

Target **Consumer Apps** submission by **14 December 2026**. The organizer closes submissions on **15 December at 23:59 UTC**. [Long Tail Builder Kit](https://faint-thicket-5vqq.here.now/index.html)

## 2–4 December · Prove asset coverage and feasibility

- [ ] Claim CoinGecko Analyst access. Build a catalog import from verified Solana issuer mints with a target of roughly 900–1,000 distinct company stocks. Measure three counts separately: unique underlying stocks, CoinGecko-covered mints, and stocks that qualify for a Gameweek. Test batch pricing and historical coverage during regular U.S. hours.
- [ ] Check that the verified Gameweek board supports varied affordable squads and that premium picks force budget trade-offs. Publish the measured counts. Use the widest validated board for the demo and treat expansion toward the catalog target as coverage allows.
- [ ] Scaffold Next.js, PostgreSQL and the Node worker. Publish a test devnet Memo and confirm the environment against the event listing or organizers.

## 5–7 December · Build the fantasy squad builder

- [ ] Implement public Gameweeks, fantasy price tiers, teams and squad saves.
- [ ] Build a searchable mobile draft board with budget, live market quote, fantasy cost, 11 starting slots and four ordered bench slots. Add filters that surface eligible penny stocks and lesser-known picks.
- [ ] Test duplicates, exactly $100, $100.01, invalid roster sizes, ties in pricing inputs, and late changes.

## 8–10 December · Complete and score a Gameweek

- [ ] Implement lock and confirmed Solana receipt, batch snapshots, bench replacements and public weekly rankings. Add free private invite leagues using the same squads and results.
- [ ] Test missing starter and bench quotes, valid losses, pricing failure, restart during receipt submission and tied scores.
- [ ] Run a compressed round during U.S. market hours and retain a completed round with real prices and a verifiable receipt. Start a market-session pilot if time permits.

## 11–14 December · Deploy, rehearse and submit

- [ ] Deploy web, worker and PostgreSQL. Verify an independent player can draft on mobile and inspect the public results.
- [ ] Produce a public GitHub repo with README, setup steps, `.env.example`, CoinGecko and Solana sections, and two to four screenshots or GIFs. Keep credentials out of the repository and show CoinGecko attribution wherever its data appears.
- [ ] Record a public demo of up to three minutes. Show the $100 trade-off, the starting 11 and ordered bench, a verified receipt, and a finished leaderboard. Label any previously completed round.
- [ ] Submit the live app, source and demo under Consumer Apps after checking the exact form. If time is tight, prioritize the public draft-to-leaderboard flow.
