// Publishes the Gameweek board from live CoinGecko data into lib/board.json. Needs an Analyst key.
// Usage: npm run board -- [lookbackDays=28] [maxStocks=60]
import { dailyCloses, quotes } from "../lib/coingecko.ts";
import { boardIsPlayable, isCompanyStock, MIN_LIQUIDITY, plausible, tiers } from "../lib/pricing.ts";
import { read, write, type BoardStock, type Candidate } from "./files.ts";

const lookback = Number(process.argv[2] ?? 28);
const max = Number(process.argv[3] ?? 300);
const catalog = read<Candidate[]>("data/catalog.json");

const live = await quotes(catalog.map((c) => c.mint));
const dayAgo = Date.now() / 1000 - 86_400 * 4; // covers a weekend
const traded = catalog
  .filter((c) => isCompanyStock(c.ticker) && live[c.mint] && live[c.mint].lastTrade >= dayAgo
    && (live[c.mint].liquidity ?? 0) >= MIN_LIQUIDITY)
  .sort((a, b) => (live[b.mint].liquidity ?? 0) - (live[a.mint].liquidity ?? 0));
console.log(`Catalog ${catalog.length}, priced ${Object.keys(live).length}, tradable ${traded.length}.`);

const eligible: (Candidate & { price: number; change: number; spark: number[] })[] = [];
for (const c of traded) {
  if (eligible.length >= max) break;
  const closes = await dailyCloses(c.mint, lookback + 1);
  // Require history reaching back to (nearly) the start of the lookback.
  if (!closes.length || closes[0][0] > Date.now() / 1000 - (lookback - 3) * 86_400) continue;
  if (!plausible(closes.map(([, v]) => v), live[c.mint].price)) {
    console.log(`Skipped ${c.ticker}: implausible price history.`);
    continue;
  }
  const first = closes[0][1];
  eligible.push({
    ...c,
    price: live[c.mint].price,
    change: (closes.at(-1)![1] / first - 1) * 100,
    spark: closes.map(([, v]) => +((v / first - 1) * 100).toFixed(2)),
  });
}

const cost = tiers(eligible.map((s) => ({ mint: s.mint, ret: s.change })));
const stocks: BoardStock[] = eligible.map((s) => ({ ...s, cost: cost[s.mint] }));
if (!boardIsPlayable(stocks.map((s) => s.cost))) {
  throw new Error(`Board stays in draft: ${stocks.length} eligible stocks cannot satisfy the budget checks.`);
}
write("lib/board.json", { publishedAt: new Date().toISOString(), lookbackDays: lookback, stocks });
console.log(`Published ${stocks.length} stocks (${lookback}-day lookback). Rebuild the app to show them.`);
await import("./board-assets.ts"); // the other asset classes, from lib/assets.json
