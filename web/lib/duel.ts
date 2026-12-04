// Server-side only: shootouts between two teams. The secret day and the other side's squad stay
// in the database until both squads are in. Friend matches are free and off the leaderboard,
// so extra teams cannot be used to farm points.
import { randomInt } from "node:crypto";
import { poolOf } from "./arcade.ts";
import type { Db } from "./db.ts";
import { Rejected, type Team } from "./service.ts";
import { check, match, play, shuffle, WINDOWS, type Day, type Match, type Window } from "./shootout.ts";

export const MAX_WAITING = 10; // challenges one team can have waiting for an opponent
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type Row = {
  code: string; host_id: string; guest_id: string | null; time_window: Window; data: Match;
  host_picks: string[] | null; guest_picks: string[] | null; listed: boolean; host: string; guest: string | null;
};

const SELECT = `SELECT d.*, h.alias AS host, g.alias AS guest FROM duels d
  JOIN teams h ON h.id = d.host_id LEFT JOIN teams g ON g.id = d.guest_id`;

async function find(db: Db, code: unknown) {
  const [row] = await db.query<Row>(`${SELECT} WHERE d.code = $1`, [String(code).trim().toUpperCase()]);
  if (!row) throw new Rejected("Challenge not found.", 404);
  return row;
}

/** What one team may see of a challenge. */
function view(r: Row, team: Team) {
  const role = r.host_id === team.id ? "host" as const : r.guest_id === team.id ? "guest" as const : "visitor" as const;
  const done = !!r.guest_picks;
  if (done && role === "visitor") throw new Rejected("This challenge already has two players.", 409);
  const needsPicks = (role === "host" && !r.host_picks) || (role === "visitor" && !!r.host_picks);
  const mine = role === "guest" ? r.guest_picks! : r.host_picks;
  const theirs = role === "guest" ? r.host_picks! : r.guest_picks;
  return {
    code: r.code, window: r.time_window, role, listed: r.listed, done,
    host: r.host, opponent: role === "host" ? r.guest : r.host,
    ready: !!r.host_picks,
    pool: needsPicks ? poolOf(r.data) : [],
    picks: role === "visitor" ? [] : mine ?? [],
    shots: done ? play(r.data, mine!, theirs!) : [],
    date: done ? r.data.date : null,
  };
}
export type DuelView = ReturnType<typeof view>;

export const show = async (db: Db, team: Team, code: unknown) => view(await find(db, code), team);

export async function create(db: Db, team: Team, days: Day[], window: unknown, listed: unknown, random: () => number = Math.random) {
  if (!WINDOWS.includes(window as Window)) throw new Rejected("Choose a listed part of the day.");
  const playable = days.filter((d) => Object.keys(d.moves[window as Window]).length);
  if (!playable.length) throw new Rejected("No past days are available for that time.", 409);
  await db.query(`DELETE FROM duels WHERE host_id = $1 AND host_picks IS NULL`, [team.id]);
  const [{ waiting }] = await db.query<{ waiting: number }>(
    `SELECT count(*)::int AS waiting FROM duels WHERE host_id = $1 AND guest_id IS NULL`, [team.id]);
  if (waiting >= MAX_WAITING) throw new Rejected(`You already have ${MAX_WAITING} challenges waiting for an opponent.`, 409);
  const code = Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
  await db.query(`INSERT INTO duels (code, host_id, time_window, data, listed) VALUES ($1, $2, $3, $4, $5)`,
    [code, team.id, window, JSON.stringify(match(shuffle(playable, random)[0], window as Window)), listed === true]);
  return show(db, team, code);
}

/** The host's squad opens the challenge; the first other team to send one takes it. */
export async function pick(db: Db, team: Team, code: unknown, picks: unknown) {
  const row = await find(db, code);
  if (!Array.isArray(picks) || !picks.every((p): p is string => typeof p === "string")) throw new Rejected("Choose your squad.");
  try {
    check(row.data, picks);
  } catch (e) {
    throw new Rejected((e as Error).message);
  }
  const host = row.host_id === team.id;
  if (!host && !row.host_picks) throw new Rejected("The challenger has not picked their squad yet.", 409);
  const saved = host
    ? await db.query(`UPDATE duels SET host_picks = $2 WHERE code = $1 AND host_picks IS NULL RETURNING code`, [row.code, JSON.stringify(picks)])
    : await db.query(`UPDATE duels SET guest_id = $2, guest_picks = $3 WHERE code = $1 AND guest_id IS NULL RETURNING code`, [row.code, team.id, JSON.stringify(picks)]);
  if (!saved.length) throw new Rejected(host ? "Your squad is already in." : "Someone else took this challenge first.", 409);
  return show(db, team, row.code);
}

/** This team's recent challenges, and listed ones from others that still need an opponent. */
export async function lobby(db: Db, team: Team) {
  const mine = await db.query<Row>(
    `${SELECT} WHERE (d.host_id = $1 OR d.guest_id = $1) AND d.host_picks IS NOT NULL ORDER BY d.created_at DESC LIMIT 15`, [team.id]);
  const waiting = await db.query<Row>(
    `${SELECT} WHERE d.listed AND d.host_id <> $1 AND d.host_picks IS NOT NULL AND d.guest_id IS NULL ORDER BY d.created_at DESC LIMIT 10`, [team.id]);
  return {
    mine: mine.map((r) => {
      const host = r.host_id === team.id;
      // The score is shown only after this team opens the match, so the list does not spoil it.
      return { code: r.code, window: r.time_window, opponent: host ? r.guest : r.host, done: !!r.guest_picks, host };
    }),
    open: waiting.map((r) => ({ code: r.code, window: r.time_window, host: r.host })),
  };
}
export type Lobby = Awaited<ReturnType<typeof lobby>>;
