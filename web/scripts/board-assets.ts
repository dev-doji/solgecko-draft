// Adds ETFs, gold, commodities, pre-IPO tokens and meme coins (lib/assets.json, written by
// `npm run replay`) to the weekly board. Tokenized stocks keep their costs, so saved squads stay valid.
// Usage: npm run board:assets   (not after the Gameweek has locked)
import { tiers } from "../lib/pricing.ts";
import { read, write, type BoardStock } from "./files.ts";

const board = read<{ stocks: BoardStock[] }>("lib/board.json");
const assets = read<Record<string, Omit<BoardStock, "cost" | "issuer">[]>>("lib/assets.json");
const stocks = board.stocks.filter((s) => !s.asset);
const taken = new Set(stocks.map((s) => s.ticker));

for (const asset of ["etfs", "preipo", "memes"] as const) {
  const rows = assets[asset].filter((r) => !taken.has(r.ticker));
  const cost = tiers(rows.map((r) => ({ mint: r.mint, ret: r.change }))); // ranked inside the class
  for (const r of rows) {
    taken.add(r.ticker);
    stocks.push({ ...r, issuer: "", asset, cost: cost[r.mint] });
  }
  console.log(`${asset}: added ${rows.length}`);
}
write("lib/board.json", { ...board, stocks });
console.log(`Board now holds ${stocks.length} assets.`);
