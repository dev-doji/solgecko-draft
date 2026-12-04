// Turns a locked commitment and its two snapshots into the published leaderboard.
import { type Counted, rank, score, STARTERS } from "./game.ts";
import type { Commitment } from "./receipt.ts";

export type Row = {
  name: string;
  rank: number | null;
  points: number | null;
  bps: number | null; // average price change, the tie-break
  counted: Counted[]; // tickers
  bench: string[];
};

export type Published = {
  weekId: string;
  number: number;
  signature: string;
  rows: Row[];
  /** Revealed after settlement so anyone can recompute the receipt digest. */
  commitment: Commitment;
};

type Snapshot = Record<string, { price: number }>;

export function settle(
  commitment: Commitment,
  open: Snapshot,
  close: Snapshot,
  tickers: Record<string, string>,
): Row[] {
  if (!Object.keys(open).length || !Object.keys(close).length) {
    throw new Error("Provider-wide failure: cancel this Gameweek.");
  }
  const prices = Object.fromEntries(commitment.board.map(({ mint }) =>
    [mint, { open: open[mint]?.price ?? null, close: close[mint]?.price ?? null }]));
  const name = (mint: string) => tickers[mint] ?? mint;
  return rank(commitment.squads.map((s) => {
    const bench = s.picks.slice(STARTERS);
    const result = score({ starters: s.picks.slice(0, STARTERS), bench, captain: s.captain }, prices);
    return {
      name: s.alias,
      points: result.points,
      bps: result.bps,
      counted: result.counted.map((c) => ({
        ...c,
        id: name(c.id),
        ...(c.replaced ? { replaced: name(c.replaced) } : {}),
      })),
      bench: bench.map(name),
    };
  }));
}
