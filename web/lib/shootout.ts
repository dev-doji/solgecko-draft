// Penalty Shootout: five stocks against the computer's five, replayed over one past trading day.
// No money is involved. Pure functions, so the rules can be tested.
import { tiers } from "./pricing.ts";

export const KICKS = 5;
export const BUDGET = 30;
export const FREE_PER_DAY = 5;
export const POINTS = { won: 3, drawn: 1, lost: 0 } as const; // shootout leaderboard
export const TIPS = 3; // how many of the Pro computer's five come from the day's better half

/** Paid in devnet SOL, which is test money. */
export const PRODUCTS = {
  pack: { name: "Match pack", lamports: 10_000_000, matches: 20 },
  pass: { name: "Season pass", lamports: 30_000_000, matches: 0 }, // 30 days, unlimited
} as const;
export type Product = keyof typeof PRODUCTS;
export type Level = "easy" | "pro";

export const WINDOWS = ["day", "open", "mid", "close"] as const;
export type Window = (typeof WINDOWS)[number];

export const ASSETS = ["stocks", "etfs", "preipo", "memes"] as const;
export type Asset = (typeof ASSETS)[number];
export const ASSET_NAMES: Record<Asset, string> = {
  stocks: "Tokenized stocks",
  etfs: "ETFs, gold and commodities",
  preipo: "Pre-IPO companies",
  memes: "Meme coins",
};

export type Day = {
  date: string;
  asset?: Asset; // absent means stocks
  names?: Record<string, string>;
  /** What was known going into the day: last close, 5-day change and the closes behind it. */
  stocks: Record<string, { price: number; form: number; spark: number[] }>;
  moves: Record<Window, Record<string, number>>; // percentage moves inside each window
};
/** A day narrowed to one window: who traded, what they cost, and how they moved. */
export type Match = { date: string; asset?: Asset; names?: Record<string, string>; moves: Record<string, number>; form: Record<string, number>; cost: Record<string, number> };
export type Pair = { you: string; them: string };
export type Shot = Pair & {
  yours: number; theirs: number;
  winner: "you" | "them" | null; // whose stock did better; null when exactly level
};

type Random = () => number;

export function shuffle<T>(list: T[], random: Random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function match(day: Day, window: Window): Match {
  const moves = day.moves[window];
  const form = Object.fromEntries(Object.keys(moves).map((t) => [t, day.stocks[t].form]));
  const cost = tiers(Object.entries(form).map(([mint, ret]) => ({ mint, ret })));
  return { date: day.date, asset: day.asset, names: day.names, moves, form, cost };
}

export const spent = (m: Match, picks: string[]) => picks.reduce((n, t) => n + m.cost[t], 0);

/** Whether this pick still leaves enough budget for the cheapest remaining places. */
export function affordable(m: Match, picks: string[], ticker: string, taken: string[] = []): boolean {
  const chosen = [...picks, ticker];
  const cheapest = Object.keys(m.cost).filter((t) => !chosen.includes(t) && !taken.includes(t)).map((t) => m.cost[t]).sort((a, b) => a - b);
  const rest = cheapest.slice(0, KICKS - chosen.length).reduce((a, b) => a + b, 0);
  return chosen.length <= KICKS && spent(m, chosen) + rest <= BUDGET;
}

/**
 * The computer takes five stocks you did not pick, inside the same budget. Easy picks at random.
 * Pro is tipped off: up to TIPS of its five come from the stocks that did better than most that day.
 * Unused stocks form sudden-death pairs.
 */
export function pairs(m: Match, picks: string[], level: Level = "easy", random: Random = Math.random): Pair[] {
  if (picks.length !== KICKS || new Set(picks).size !== KICKS || picks.some((p) => !(p in m.moves))) {
    throw new Error(`Pick ${KICKS} different stocks that traded then.`);
  }
  if (spent(m, picks) > BUDGET) throw new Error("Over budget.");
  const free = shuffle(Object.keys(m.moves).filter((t) => !picks.includes(t)), random);
  const theirs: string[] = [];
  const take = (from: string[], upTo: number) => {
    for (const t of from) if (theirs.length < upTo && !theirs.includes(t) && affordable(m, theirs, t, picks)) theirs.push(t);
  };
  if (level === "pro") {
    const half = Object.values(m.moves).sort((a, b) => b - a)[Math.floor(Object.keys(m.moves).length / 2)];
    take(free.filter((t) => m.moves[t] > half), TIPS);
  }
  take(free, KICKS);
  // A small pool may leave nothing that fits the budget. Then the computer takes the cheapest left.
  for (const t of [...free].sort((a, b) => m.cost[a] - m.cost[b])) {
    if (theirs.length < KICKS && !theirs.includes(t)) theirs.push(t);
  }
  if (theirs.length < KICKS) throw new Error("Not enough stocks traded then.");

  const order = shuffle(theirs, random); // so tipped picks do not always kick first
  const out = picks.map((you, i) => ({ you, them: order[i] }));
  const spare = shuffle(free.filter((t) => !theirs.includes(t)), random);
  for (let i = 0; i + 1 < spare.length; i += 2) out.push({ you: spare[i], them: spare[i + 1] });
  return out;
}

/** The stock that did better scores. */
export function shoot(m: Match, pair: Pair): Shot {
  const yours = m.moves[pair.you];
  const theirs = m.moves[pair.them];
  return { ...pair, yours, theirs, winner: yours > theirs ? "you" : theirs > yours ? "them" : null };
}

export function tally(shots: Shot[]) {
  return {
    you: shots.filter((s) => s.winner === "you").length,
    them: shots.filter((s) => s.winner === "them").length,
  };
}

/** Over after five kicks once someone leads, or when there are no pairs left (a draw). */
export function over(shots: Shot[], total: number): boolean {
  const { you, them } = tally(shots);
  return shots.length >= total || (shots.length >= KICKS && you !== them);
}
