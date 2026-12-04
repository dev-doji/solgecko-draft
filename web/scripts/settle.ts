// Scores the locked squads and publishes the leaderboard to lib/results.json.
import type { Quote } from "../lib/coingecko.ts";
import { RETRY_WINDOW } from "../lib/pricing.ts";
import type { Commitment } from "../lib/receipt.ts";
import { settle, type Published } from "../lib/settle.ts";
import { read, write, type Week } from "./files.ts";

const week = read<Week>("lib/week.json");
const dir = `data/weeks/${week.weekId}`;
const commitment = read<Commitment>(dir, "commitment.json");
// Settling reveals every squad, so wait until the closing window is over.
if (Date.now() / 1000 <= Date.parse(commitment.closeTarget) / 1000 + RETRY_WINDOW) {
  throw new Error("The closing price window has not finished yet.");
}
const rows = settle(
  commitment,
  read<Record<string, Quote>>(dir, "open.json"),
  read<Record<string, Quote>>(dir, "close.json"),
  read<Record<string, string>>(dir, "tickers.json"),
);
const published: Published = {
  weekId: week.weekId,
  number: week.number,
  signature: read<{ signature: string }>(dir, "receipt.json").signature,
  rows,
  commitment,
};
write(`${dir}/results.json`, published);
write("lib/results.json", published);
for (const r of rows) console.log(r.rank ?? "-", r.name, r.points === null ? "unranked" : `${r.points} pts (${r.bps} bps)`);
console.log("Published. Rebuild or restart the app to show the leaderboard.");
