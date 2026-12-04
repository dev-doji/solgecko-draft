// Penalty Shootout: ten assets against the computer's ten, replayed over one past day.
// No money is involved. Pure functions, so the rules can be tested.
import { tiers } from "./pricing.ts";

export const KICKS = 5;
export const TAKERS = 10; // five for the kicks, five more for sudden death
export const BUDGET = 60;
export const FREE_PER_DAY = 5;
export const POINTS = { won: 3, drawn: 1, lost: 0 } as const; // shootout leaderboard

/** Paid in devnet SOL, which is test money. */
export const PRODUCTS = {
  pack: { name: "Match pack", lamports: 10_000_000, matches: 20 },
  pass: { name: "Season pass", lamports: 30_000_000, matches: 0 }, // 30 days, unlimited
} as const;
export type Product = keyof typeof PRODUCTS;
/** `tips`: how many of the computer's first five it takes from those that did better than most that day. */
export const LEVELS = {
  easy: { name: "Easy", tips: 0, pass: false },
  medium: { name: "Medium", tips: 3, pass: false },
  hard: { name: "Hard", tips: 4, pass: false },
  pro: { name: "Pro", tips: 5, pass: true }, // needs a season pass
} as const;
export type Level = keyof typeof LEVELS;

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
  asset?: Asset; // set on single-class days
  kinds?: Record<string, Asset>; // set on mixed days
  names?: Record<string, string>;
  /** What was known going into the day: last close, 5-day change and the closes behind it. */
  stocks: Record<string, { price: number; form: number; spark: number[] }>;
  moves: Record<Window, Record<string, number>>; // percentage moves inside each window
};
/** A day narrowed to one window: who traded, what they cost, and how they moved. */
export type Match = { date: string; kinds?: Record<string, Asset>; names?: Record<string, string>; moves: Record<string, number>; form: Record<string, number>; cost: Record<string, number> };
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

/** One pool per date from every asset class, so a squad can mix them. */
export function mix(sets: Record<Asset, Day[]>): Day[] {
  return sets.stocks.flatMap((first) => {
    const parts = ASSETS.map((a) => [a, sets[a].find((d) => d.date === first.date)] as const);
    if (parts.some(([, d]) => !d)) return [];
    const day: Day = { date: first.date, kinds: {}, names: {}, stocks: {}, moves: { day: {}, open: {}, mid: {}, close: {} } };
    for (const [asset, part] of parts) {
      Object.assign(day.stocks, part!.stocks);
      Object.assign(day.names!, part!.names);
      for (const ticker of Object.keys(part!.stocks)) day.kinds![ticker] = asset;
    }
    for (const w of WINDOWS) {
      // A window is playable only when every class traded in it.
      if (parts.every(([, d]) => Object.keys(d!.moves[w]).length)) Object.assign(day.moves[w], ...parts.map(([, d]) => d!.moves[w]));
    }
    return [day];
  });
}

/** Costs are ranked inside each class, so every class has cheap and dear picks. */
export function match(day: Day, window: Window): Match {
  const moves = day.moves[window];
  const form = Object.fromEntries(Object.keys(moves).map((t) => [t, day.stocks[t].form]));
  const cost: Record<string, number> = {};
  for (const kind of new Set(Object.keys(form).map((t) => day.kinds?.[t]))) {
    Object.assign(cost, tiers(Object.entries(form).filter(([t]) => day.kinds?.[t] === kind).map(([mint, ret]) => ({ mint, ret }))));
  }
  return { date: day.date, kinds: day.kinds, names: day.names, moves, form, cost };
}

export const spent = (m: Match, picks: string[]) => picks.reduce((n, t) => n + m.cost[t], 0);

/** Whether this pick still leaves enough budget for the cheapest remaining places. */
export function affordable(m: Match, picks: string[], ticker: string, taken: string[] = []): boolean {
  const chosen = [...picks, ticker];
  const cheapest = Object.keys(m.cost).filter((t) => !chosen.includes(t) && !taken.includes(t)).map((t) => m.cost[t]).sort((a, b) => a - b);
  const rest = cheapest.slice(0, TAKERS - chosen.length).reduce((a, b) => a + b, 0);
  return chosen.length <= TAKERS && spent(m, chosen) + rest <= BUDGET;
}

/** A squad is ten different assets that traded then, inside the budget. */
export function check(m: Match, picks: string[]) {
  if (picks.length !== TAKERS || new Set(picks).size !== TAKERS || picks.some((p) => !Object.hasOwn(m.moves, p))) {
    throw new Error(`Pick ${TAKERS} different assets that traded then.`);
  }
  if (spent(m, picks) > BUDGET) throw new Error("Over budget.");
}

/** Two people's squads, kick by kick in order. Both may hold the same asset; that kick is level. */
export function play(m: Match, mine: string[], theirs: string[]): Shot[] {
  const shots: Shot[] = [];
  while (!over(shots, mine.length)) shots.push(shoot(m, { you: mine[shots.length], them: theirs[shots.length] }));
  return shots;
}

/**
 * The computer takes ten you did not pick, inside the same budget. Easy picks at random.
 * Higher levels are tipped off, as set in LEVELS.
 * Both sides kick in order; places six to ten are sudden death.
 */
export function pairs(m: Match, picks: string[], level: Level = "easy", random: Random = Math.random): Pair[] {
  check(m, picks);
  const free = shuffle(Object.keys(m.moves).filter((t) => !picks.includes(t)), random);
  const theirs: string[] = [];
  const take = (from: string[], upTo: number) => {
    for (const t of from) if (theirs.length < upTo && !theirs.includes(t) && affordable(m, theirs, t, picks)) theirs.push(t);
  };
  const { tips } = LEVELS[level];
  if (tips) {
    const half = Object.values(m.moves).sort((a, b) => b - a)[Math.floor(Object.keys(m.moves).length / 2)];
    take(free.filter((t) => m.moves[t] > half), tips);
  }
  take(free, TAKERS);
  // A small pool may leave nothing that fits the budget. Then the computer takes the cheapest left.
  for (const t of [...free].sort((a, b) => m.cost[a] - m.cost[b])) {
    if (theirs.length < TAKERS && !theirs.includes(t)) theirs.push(t);
  }
  if (theirs.length < TAKERS) throw new Error("Not enough assets traded then.");

  // Shuffled within each half, so tipped picks stay in the first five but do not always kick first.
  const order = [...shuffle(theirs.slice(0, KICKS), random), ...shuffle(theirs.slice(KICKS), random)];
  return picks.map((you, i) => ({ you, them: order[i] }));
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
