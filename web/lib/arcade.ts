// Server-side only: shootout matches, the daily limit, history and devnet purchases.
// The secret day and the computer's picks stay in the database until they are revealed.
import { randomBytes } from "node:crypto";
import type { Db } from "./db.ts";
import { Rejected, type Team } from "./service.ts";
import {
  FREE_PER_DAY, LEVELS, match, over, pairs, POINTS, PRODUCTS, shoot, shuffle, tally, WINDOWS,
  type Asset, type Day, type Level, type Match, type Pair, type Product, type Shot, type Window,
} from "./shootout.ts";

const DAY_MS = 86_400_000;

type Row = {
  id: string; time_window: Window; level: Level | null; data: Match; picks: string[] | null;
  pairs: Pair[] | null; shots: Shot[]; slot: string | null; created_at: string;
};

export type View = {
  id: string; window: Window;
  pool: { ticker: string; kind: Asset; name: string | null; form: number; cost: number }[]; // empty once started
  level: Level | null; picks: string[]; shots: Shot[];
  next: string | null; // your stock for the next kick
  done: boolean;
  date: string | null; // revealed only when the match is over
};

function view(r: Row): View {
  const started = !!r.pairs;
  const done = started && over(r.shots, r.pairs!.length);
  return {
    id: r.id, window: r.time_window, level: r.level, picks: r.picks ?? [], shots: r.shots, done,
    pool: started ? [] : poolOf(r.data),
    next: started && !done ? r.pairs![r.shots.length].you : null,
    date: done ? r.data.date : null,
  };
}

export const poolOf = (m: Match) =>
  Object.keys(m.moves).map((ticker) => ({ ticker, kind: m.kinds?.[ticker] ?? "stocks", name: m.names?.[ticker] ?? null, form: m.form[ticker], cost: m.cost[ticker] }));

const own = async (db: Db, team: Team, id: unknown) => {
  const [row] = await db.query<Row>(`SELECT * FROM shootouts WHERE id = $1 AND team_id = $2`, [String(id), team.id]);
  if (!row) throw new Rejected("Match not found.", 404);
  return row;
};

export type Standing = { name: string; points: number; won: number; drawn: number; lost: number; goals: number };

/** Every team with a finished match, best first. */
export async function leaderboard(db: Db, limit = 100): Promise<Standing[]> {
  // ponytail: tallied in memory on each request; keep a running total in a table if matches reach the tens of thousands.
  const rows = await db.query<{ alias: string; pairs: Pair[]; shots: Shot[] }>(
    `SELECT t.alias, s.pairs, s.shots FROM shootouts s JOIN teams t ON t.id = s.team_id WHERE s.pairs IS NOT NULL`);
  const table = new Map<string, Standing>();
  for (const r of rows) {
    if (!over(r.shots, r.pairs.length)) continue;
    const { you, them } = tally(r.shots);
    const result = you > them ? "won" : you < them ? "lost" : "drawn";
    const line = table.get(r.alias) ?? { name: r.alias, points: 0, won: 0, drawn: 0, lost: 0, goals: 0 };
    line[result]++;
    line.points += POINTS[result];
    line.goals += you - them;
    table.set(r.alias, line);
  }
  return [...table.values()]
    .sort((a, b) => b.points - a.points || b.goals - a.goals || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export async function status(db: Db, team: Team, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const [used] = await db.query<{ free: number; pack: number }>(
    `SELECT count(*) FILTER (WHERE slot LIKE $2)::int AS free, count(*) FILTER (WHERE slot LIKE 'pack:%')::int AS pack
     FROM shootouts WHERE team_id = $1`, [team.id, `free:${today}:%`]);
  const bought = await db.query<{ product: Product; created_at: string }>(
    `SELECT product, created_at FROM purchases WHERE team_id = $1`, [team.id]);
  const ends = bought.filter((b) => b.product === "pass").map((b) => new Date(b.created_at).getTime() + 30 * DAY_MS);
  const until = Math.max(0, ...ends);
  const packs = bought.filter((b) => b.product === "pack").length;

  const rows = await db.query<Row>(
    `SELECT * FROM shootouts WHERE team_id = $1 AND pairs IS NOT NULL ORDER BY created_at DESC LIMIT 100`, [team.id]);
  const finished = rows.filter((r) => over(r.shots, r.pairs!.length)).map((r) => {
    const { you, them } = tally(r.shots);
    return { id: r.id, date: r.data.date, window: r.time_window, level: r.level!, you, them };
  });
  const open = rows.find((r) => !over(r.shots, r.pairs!.length));
  return {
    freeLeft: Math.max(0, FREE_PER_DAY - used.free),
    freeUsed: used.free,
    packLeft: Math.max(0, packs * PRODUCTS.pack.matches - used.pack),
    packUsed: used.pack,
    packTotal: packs * PRODUCTS.pack.matches,
    passUntil: until > now ? new Date(until).toISOString() : null,
    record: {
      won: finished.filter((m) => m.you > m.them).length,
      lost: finished.filter((m) => m.you < m.them).length,
      drawn: finished.filter((m) => m.you === m.them).length,
    },
    history: finished.slice(0, 10),
    unfinished: open ? view(open) : null,
  };
}

/** Picks a secret day. Costs nothing until the match starts. */
export async function deal(db: Db, team: Team, days: Day[], window: unknown, random: () => number = Math.random) {
  if (!WINDOWS.includes(window as Window)) throw new Rejected("Choose a listed part of the day.");
  const playable = days.filter((d) => Object.keys(d.moves[window as Window]).length);
  if (!playable.length) throw new Rejected("No past days are available for that time.", 409);
  await db.query(`DELETE FROM shootouts WHERE team_id = $1 AND pairs IS NULL`, [team.id]);
  const id = randomBytes(16).toString("hex");
  const data = match(shuffle(playable, random)[0], window as Window);
  await db.query(`INSERT INTO shootouts (id, team_id, time_window, data) VALUES ($1, $2, $3, $4)`,
    [id, team.id, window, JSON.stringify(data)]);
  return view(await own(db, team, id));
}

export async function start(db: Db, team: Team, id: unknown, picks: unknown, level: unknown, now = Date.now()) {
  const row = await own(db, team, id);
  if (row.pairs) throw new Rejected("That match has already started.", 409);
  if (typeof level !== "string" || !Object.hasOwn(LEVELS, level)) throw new Rejected("Choose an opponent.");
  const state = await status(db, team, now);
  if (LEVELS[level as Level].pass && !state.passUntil) throw new Rejected("The Pro opponent needs a season pass.", 402);
  if (!Array.isArray(picks) || !picks.every((p): p is string => typeof p === "string")) throw new Rejected("Choose your squad.");

  let list: Pair[];
  try {
    list = pairs(row.data, picks, level as Level);
  } catch (e) {
    throw new Rejected((e as Error).message);
  }
  // A slot is unique per team, so two requests at once cannot spend the same free match.
  const today = new Date(now).toISOString().slice(0, 10);
  const slot = state.passUntil ? `pass:${row.id}`
    : state.freeLeft ? `free:${today}:${state.freeUsed}`
    : state.packLeft ? `pack:${state.packUsed}`
    : null;
  if (!slot) throw new Rejected("No matches left today. Buy a match pack or a season pass.", 402);
  const saved = await db.query(
    `UPDATE shootouts SET picks = $2, pairs = $3, level = $4, slot = $5 WHERE id = $1 AND pairs IS NULL
     AND NOT EXISTS (SELECT 1 FROM shootouts WHERE team_id = $6 AND slot = $5) RETURNING id`,
    [row.id, JSON.stringify(picks), JSON.stringify(list), level, slot, team.id]);
  if (!saved.length) throw new Rejected("That match could not start. Try again.", 409);
  return view(await own(db, team, row.id));
}

export async function kick(db: Db, team: Team, id: unknown) {
  const row = await own(db, team, id);
  if (!row.pairs || over(row.shots, row.pairs.length)) throw new Rejected("There is no kick to take.", 409);
  const shots = [...row.shots, shoot(row.data, row.pairs[row.shots.length])];
  await db.query(`UPDATE shootouts SET shots = $2 WHERE id = $1 AND jsonb_array_length(shots) = $3`,
    [row.id, JSON.stringify(shots), row.shots.length]);
  return view(await own(db, team, row.id));
}

export type Payment = { ok: boolean; from: string; received: number }; // lamports the treasury gained

/** Grants a product once for a confirmed devnet transfer from the team's own wallet. */
export async function buy(db: Db, team: Team, signature: unknown, lookup: (signature: string) => Promise<Payment | null>) {
  if (!team.wallet) throw new Rejected("Connect a wallet to buy.");
  if (typeof signature !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) throw new Rejected("That is not a transaction signature.");
  const payment = await lookup(signature);
  if (!payment) throw new Rejected("Payment not found yet.", 404);
  if (!payment.ok || payment.from !== team.wallet) throw new Rejected("That payment did not come from your wallet.");
  const product = (Object.keys(PRODUCTS) as Product[]).find((p) => PRODUCTS[p].lamports === payment.received);
  if (!product) throw new Rejected("The amount does not match a product.");
  const saved = await db.query(
    `INSERT INTO purchases (signature, team_id, product, lamports) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING signature`,
    [signature, team.id, product, payment.received]);
  if (!saved.length) throw new Rejected("That payment has already been used.", 409);
  return product;
}
