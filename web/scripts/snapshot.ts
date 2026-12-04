// Captures the opening or closing prices. Start it at or before the target time.
// Usage: npm run snapshot -- open|close
import { quotes, type Quote } from "../lib/coingecko.ts";
import { observe, RETRY_WINDOW } from "../lib/pricing.ts";
import type { Commitment } from "../lib/receipt.ts";
import { has, read, write, type Week } from "./files.ts";

const side = process.argv[2];
if (side !== "open" && side !== "close") throw new Error("Usage: npm run snapshot -- open|close");
const { weekId } = read<Week>("lib/week.json");
const dir = `data/weeks/${weekId}`;
if (!has(dir, "receipt.json")) throw new Error("No confirmed receipt. Lock the Gameweek first.");
const commitment = read<Commitment>(dir, "commitment.json");
const target = Date.parse(side === "open" ? commitment.openTarget : commitment.closeTarget) / 1000;
const mints = commitment.board.map((b) => b.mint);
const file = `${dir}/${side}.json`;
let kept: Record<string, Quote> = has(file) ? read(file) : {};

const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
if (Date.now() / 1000 < target) await sleep(target - Date.now() / 1000);

while (Date.now() / 1000 <= target + RETRY_WINDOW) {
  const missing = mints.filter((m) => !kept[m]);
  if (!missing.length) break;
  try {
    kept = observe(kept, await quotes(missing), target);
    write(file, kept);
  } catch (e) {
    console.error((e as Error).message);
  }
  await sleep(30);
}
console.log(`${side}: ${Object.keys(kept).length}/${mints.length} stocks observed.`);
