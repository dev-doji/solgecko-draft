export const BUDGET = 65;
export const STARTERS = 5;
export const BENCH = 5;
export const SQUAD = STARTERS + BENCH;

export type Lineup = { starters: string[]; bench: string[]; captain?: string };
export const EMPTY: Lineup = { starters: [], bench: [] };

type Priced = Record<string, { cost: number }>;
type Quoted = Record<string, { open: number | null; close: number | null }>;

export const picks = (l: Lineup) => [...l.starters, ...l.bench];
export const spent = (l: Lineup, stocks: Priced) => picks(l).reduce((n, id) => n + stocks[id].cost, 0);

/** The armband stays with its player while they start; otherwise it is taken off. */
function armband({ captain, ...l }: Lineup): Lineup {
  return captain && l.starters.includes(captain) ? { ...l, captain } : l;
}

export const setCaptain = (l: Lineup, id: string): Lineup => (l.starters.includes(id) ? { ...l, captain: id } : l);

export function addPick(l: Lineup, id: string): Lineup {
  const all = picks(l);
  if (all.includes(id) || all.length >= SQUAD) return l;
  return l.starters.length < STARTERS
    ? { ...l, starters: [...l.starters, id] }
    : { ...l, bench: [...l.bench, id] };
}

export const removePick = (l: Lineup, id: string): Lineup =>
  armband({
    ...l,
    starters: l.starters.filter((x) => x !== id),
    bench: l.bench.filter((x) => x !== id),
  });

export function toggleRole(l: Lineup, id: string): Lineup {
  if (l.starters.includes(id)) return armband({ ...l, starters: l.starters.filter((x) => x !== id), bench: [...l.bench, id] });
  if (l.bench.includes(id)) return { ...l, starters: [...l.starters, id], bench: l.bench.filter((x) => x !== id) };
  return l;
}

/** Exchange two picks' places, wherever each one sits. */
export function swap(l: Lineup, a: string, b: string): Lineup {
  const f = (x: string) => (x === a ? b : x === b ? a : x);
  return armband({ ...l, starters: l.starters.map(f), bench: l.bench.map(f) });
}

/** Everything that blocks submission, in plain words. Empty means valid. */
export function problems(l: Lineup, stocks: Priced): string[] {
  const out: string[] = [];
  const total = picks(l).length;
  const cost = spent(l, stocks);
  const s = (n: number) => (n === 1 ? "" : "s");
  if (total < SQUAD) out.push(`Add ${SQUAD - total} more pick${s(SQUAD - total)} (${total} of ${SQUAD}).`);
  if (total > SQUAD) out.push(`Remove ${total - SQUAD} pick${s(total - SQUAD)}.`);
  if (cost > BUDGET) out.push(`You are $${cost - BUDGET} over the $${BUDGET} budget. Swap in cheaper picks.`);
  if (l.starters.length !== STARTERS) out.push(`The starting five needs exactly ${STARTERS} (now ${l.starters.length}).`);
  if (l.bench.length !== BENCH) out.push(`The bench needs exactly ${BENCH} (now ${l.bench.length}).`);
  if (l.starters.length === STARTERS && !(l.captain && l.starters.includes(l.captain))) {
    out.push("Choose a captain from your starting five on My Squad.");
  }
  if (new Set(picks(l)).size !== total) out.push("Each stock can only be picked once.");
  return out;
}

const ret = (id: string, q: Quoted) => {
  const { open, close } = q[id];
  return open && close && open > 0 && close > 0 ? close / open - 1 : null;
};

export type Event = { label: string; points: number; card?: "yellow" | "red" };

/** Points for one stock's weekly move, best first. A move exactly on a line counts in the bigger band. */
export const BANDS: (Event & { range: string; applies: (pct: number) => boolean })[] = [
  { label: "Hat-trick", points: 12, range: "Up 10% or more", applies: (p) => p >= 10 },
  { label: "Goal", points: 8, range: "Up 5% to 10%", applies: (p) => p >= 5 },
  { label: "Assist", points: 5, range: "Up 2% to 5%", applies: (p) => p >= 2 },
  { label: "Solid game", points: 2, range: "Flat, or up under 2%", applies: (p) => p >= 0 },
  { label: "Quiet game", points: 0, range: "Down under 2%", applies: (p) => p > -2 },
  { label: "Yellow card", points: -2, card: "yellow", range: "Down 2% to 5%", applies: (p) => p > -5 },
  { label: "Red card", points: -5, card: "red", range: "Down 5% to 10%", applies: (p) => p > -10 },
  { label: "Own goal", points: -8, range: "Down 10% or more", applies: () => true },
];
export const BEAT_MARKET = 2;
export const MAN_OF_MATCH = 3;

// Rounded so that float noise cannot move a price off a band line.
export const band = (r: number) => BANDS.find((b) => b.applies(Math.round(r * 1e8) / 1e6))!;

export type Counted = {
  id: string; ret: number; replaced?: string;
  points: number; event: string; beat: boolean; star: boolean; captain: boolean;
};
export type Score = { points: number | null; bps: number | null; counted: Counted[] };

/**
 * Missing starters are replaced by the next eligible, unused bench pick, who also takes over the
 * armband. `quotes` is the whole board: its average and its best stock decide the bonuses.
 */
export function score(l: Lineup, quotes: Quoted): Score {
  const all = Object.keys(quotes).map((id) => ret(id, quotes)).filter((r): r is number => r !== null);
  const market = all.reduce((n, r) => n + r, 0) / all.length;
  const best = Math.max(...all);

  const count = (id: string, captain: boolean, replaced?: string): Counted => {
    const r = ret(id, quotes)!;
    const event = band(r);
    const beat = r - market > 1e-9;
    const star = r === best;
    const base = event.points + (beat ? BEAT_MARKET : 0) + (star ? MAN_OF_MATCH : 0);
    return { id, ret: r, ...(replaced ? { replaced } : {}), points: captain ? base * 2 : base, event: event.label, beat, star, captain };
  };

  const bench = l.bench.filter((id) => ret(id, quotes) !== null);
  const counted: Counted[] = [];
  for (const id of l.starters) {
    if (ret(id, quotes) !== null) counted.push(count(id, id === l.captain));
    else {
      const sub = bench.shift();
      if (sub) counted.push(count(sub, id === l.captain, id));
    }
  }
  if (counted.length < STARTERS) return { points: null, bps: null, counted };
  return {
    points: counted.reduce((n, c) => n + c.points, 0),
    bps: Math.round((counted.reduce((n, c) => n + c.ret, 0) / STARTERS) * 10_000),
    counted,
  };
}

type Ranked = { points: number | null; bps: number | null };

/** Positive when `a` finished above `b`: most points, then the higher average price change. */
export const compare = (a: Ranked, b: Ranked) =>
  (a.points ?? -Infinity) - (b.points ?? -Infinity) || (a.bps ?? 0) - (b.bps ?? 0) || 0;

/** Competition ranking (1, 2, 2, 4). Unscored entries sort last with no rank. */
export function rank<T extends Ranked>(rows: T[]): (T & { rank: number | null })[] {
  const sorted = [...rows].sort((a, b) => compare(b, a));
  return sorted.map((row) => ({
    ...row,
    rank: row.points === null ? null : 1 + sorted.filter((o) => o.points !== null && compare(o, row) > 0).length,
  }));
}
