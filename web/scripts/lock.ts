// Freezes the board and entries and publishes the receipt on devnet.
// Needs lib/week.json, lib/board.json and saved squads.
// With the local database, stop the app first: only one process can open it.
import { randomBytes } from "node:crypto";
import { db } from "../lib/db.ts";
import { entries } from "../lib/service.ts";
import { picks, problems } from "../lib/game.ts";
import { digest, memoText, type Commitment } from "../lib/receipt.ts";
import { has, read, write, type BoardStock, type Week } from "./files.ts";
import { publishMemo, signer } from "./solana.ts";

const week = read<Week>("lib/week.json");
if (!/^[a-z0-9-]+$/i.test(week.weekId)) throw new Error("weekId may only use letters, numbers and dashes.");
const dir = `data/weeks/${week.weekId}`;

// A saved commitment is reused on rerun, so the nonces and digest stay the same.
let commitment: Commitment;
if (has(dir, "commitment.json")) {
  commitment = read<Commitment>(dir, "commitment.json");
} else {
  if (Date.now() >= Date.parse(week.openTarget)) throw new Error("The opening observation has passed. Cancel this Gameweek.");
  const board = read<{ stocks: BoardStock[] } | null>("lib/board.json");
  if (!board) throw new Error("No published board. Run: npm run board");
  const byTicker = Object.fromEntries(board.stocks.map((s) => [s.ticker, s]));
  if (Date.now() < Date.parse(week.cutoff)) throw new Error("Drafting is still open. Lock after the cutoff.");
  const squads = (await entries(await db(), week.weekId)).flatMap(({ alias, lineup }) => {
    const unknown = picks(lineup).filter((t) => !byTicker[t]);
    // Squads saved before captains existed give the armband to the first starter.
    const captain = lineup.captain ?? lineup.starters[0];
    const issues = unknown.length ? [`Not on the board: ${unknown.join(", ")}`] : problems({ ...lineup, captain }, byTicker);
    if (issues.length) {
      console.warn(`Left out ${alias}: ${issues.join(" ")}`);
      return [];
    }
    return [{ alias, nonce: randomBytes(16).toString("hex"), picks: picks(lineup).map((t) => byTicker[t].mint), captain: byTicker[captain].mint }];
  });
  if (!squads.length) throw new Error("No valid entries for this Gameweek.");
  commitment = {
    rulesVersion: "v4", ...week,
    board: board.stocks.map((s) => ({ mint: s.mint, cost: s.cost })),
    squads,
  };
  write(`${dir}/tickers.json`, Object.fromEntries(board.stocks.map((s) => [s.mint, s.ticker])));
  write(`${dir}/commitment.json`, commitment);
}

const signature = await publishMemo(memoText(commitment), `${dir}/pending.json`);
const receipt = { weekId: week.weekId, digest: digest(commitment), signature, signer: signer().publicKey.toBase58() };
write(`${dir}/receipt.json`, receipt);
write("lib/receipt.json", receipt);
console.log(`Locked ${commitment.squads.length} squads. https://explorer.solana.com/tx/${signature}?cluster=devnet`);
// The open database would otherwise keep this process running.
process.exit(0);
