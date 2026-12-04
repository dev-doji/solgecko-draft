// Accounts, squads, leagues and stakes. Server-side only; every rule is enforced here.
import { createHash, createPublicKey, randomBytes, randomInt, verify } from "node:crypto";
import type { Db } from "./db.ts";
import { type Lineup, picks, problems, SQUAD } from "./game.ts";
import { checkStake, LAMPORTS, type OnChainStake, STAKE_OPTIONS, type StakeTerms, type Staker } from "./stake-rules.ts";

export class Rejected extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type Team = { id: string; alias: string; wallet: string | null };
export type Week = { id: string; deadline: string; close?: string };

/** Mirrors REFUND_DELAY in escrow-program.ts. */
const REFUND_DELAY = 3 * 86_400;
export const MAX_STAKERS = 10;
const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);
export type League = {
  code: string;
  name: string;
  host: boolean;
  stake: number; // lamports, 0 for a free league
  weekId: string | null;
  payout: string | null; // transaction signature once paid out
  paid: boolean; // whether the viewer has paid their stake
  stakeTx: string | null; // the viewer's own stake transaction
  members: { alias: string; entered: boolean; paid: boolean }[];
};

export const SESSION_DAYS = 30;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(16).toString("hex");

async function startSession(db: Db, teamId: string) {
  const token = secret();
  await db.query(
    `INSERT INTO sessions (token_hash, team_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hash(token), teamId, SESSION_DAYS],
  );
  return token;
}

/** No email or password. Connecting a wallet later is how a team is reached from another device. */
export async function createTeam(db: Db, rawAlias: unknown) {
  const alias = typeof rawAlias === "string" ? rawAlias.trim().replace(/\s+/g, " ") : "";
  if (alias.length < 2 || alias.length > 30) throw new Rejected("Team name must be 2 to 30 characters.");
  const id = secret();
  const rows = await db.query(
    // recovery_hash is an unused legacy column, filled with an unguessable value.
    `INSERT INTO teams (id, alias, recovery_hash) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id`,
    [id, alias, hash(secret())],
  );
  if (!rows.length) throw new Rejected("That team name is taken.", 409);
  const team: Team = { id, alias, wallet: null };
  return { team, token: await startSession(db, id) };
}

export async function teamFor(db: Db, token: string | undefined): Promise<Team | null> {
  if (!token) return null;
  const [team] = await db.query<Team>(
    `SELECT t.id, t.alias, t.wallet FROM sessions s JOIN teams t ON t.id = s.team_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`, [hash(token)]);
  return team ?? null;
}

export const signOut = (db: Db, token: string) => db.query(`DELETE FROM sessions WHERE token_hash = $1`, [hash(token)]);

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function publicKeyBytes(address: unknown): Buffer {
  const text = typeof address === "string" && address.length <= 44 ? address : "";
  let n = 0n;
  for (const c of text) {
    const i = BASE58.indexOf(c);
    if (i < 0) throw new Rejected("That is not a Solana address.");
    n = n * 58n + BigInt(i);
  }
  const zeros = text.length - text.replace(/^1+/, "").length;
  const hex = n ? n.toString(16) : "";
  const bytes = Buffer.concat([Buffer.alloc(zeros), Buffer.from(hex.length % 2 ? `0${hex}` : hex, "hex")]);
  if (bytes.length !== 32) throw new Rejected("That is not a Solana address.");
  return bytes;
}

/** A one-time message for the wallet to sign, bound to this site. */
export async function walletChallenge(db: Db, address: unknown, host: string) {
  publicKeyBytes(address);
  const message = `Sign in to SolGecko Draft at ${host}\nWallet: ${address}\nNonce: ${secret()}\nThis does not send a transaction.`;
  await db.query(
    `INSERT INTO wallet_nonces (wallet, message, expires_at) VALUES ($1, $2, now() + interval '5 minutes')
     ON CONFLICT (wallet) DO UPDATE SET message = excluded.message, expires_at = excluded.expires_at`,
    [address, message]);
  return message;
}

/**
 * Proves control of a wallet. A known wallet signs in to its team; a new one is attached to the
 * signed-in team.
 */
export async function walletSignIn(db: Db, address: unknown, signature: unknown, current: Team | null) {
  const key = createPublicKey({
    key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), publicKeyBytes(address)]),
    format: "der",
    type: "spki",
  });
  const [nonce] = await db.query<{ message: string }>(
    `DELETE FROM wallet_nonces WHERE wallet = $1 AND expires_at > now() RETURNING message`, [address]);
  if (!nonce) throw new Rejected("The sign-in request expired. Connect again.", 401);
  if (!verify(null, Buffer.from(nonce.message), key, Buffer.from(String(signature), "base64"))) {
    throw new Rejected("Wallet signature did not match.", 401);
  }
  const [owner] = await db.query<Team>(`SELECT id, alias, wallet FROM teams WHERE wallet = $1`, [address]);
  if (owner) return { team: owner, token: await startSession(db, owner.id) };
  if (!current) throw new Rejected("No team uses this wallet yet. Create your team, then connect.", 404);
  if (current.wallet) throw new Rejected("This team already has a different wallet.", 409);
  await db.query(`UPDATE teams SET wallet = $1 WHERE id = $2`, [address, current.id]);
  return { team: { ...current, wallet: address as string }, token: null };
}

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.length <= SQUAD && v.every((x) => typeof x === "string");

export async function saveSquad(
  db: Db,
  team: Team,
  week: Week,
  stocks: Record<string, { cost: number }>,
  body: unknown,
) {
  const { starters, bench, captain } = (body ?? {}) as Partial<Lineup>;
  if (!strings(starters) || !strings(bench)) throw new Rejected("Squad is malformed.");
  const lineup: Lineup = { starters, bench, ...(typeof captain === "string" ? { captain } : {}) };
  if (picks(lineup).some((id) => !Object.hasOwn(stocks, id))) throw new Rejected("Squad has a stock that is not on this board.");
  const issues = problems(lineup, stocks);
  if (issues.length) throw new Rejected(issues.join(" "));
  // The database clock decides the cutoff, in the same statement as the write.
  const rows = await db.query(
    `INSERT INTO squads (team_id, week_id, lineup)
     SELECT $1::text, $2::text, $3::jsonb WHERE clock_timestamp() < $4::timestamptz
     ON CONFLICT (team_id, week_id) DO UPDATE SET lineup = excluded.lineup, updated_at = now()
     RETURNING team_id`,
    [team.id, week.id, JSON.stringify(lineup), week.deadline],
  );
  if (!rows.length) throw new Rejected("Lineup locked. The deadline has passed.", 409);
  return lineup;
}

export async function squadFor(db: Db, teamId: string, weekId: string): Promise<Lineup | null> {
  const [row] = await db.query<{ lineup: Lineup }>(
    `SELECT lineup FROM squads WHERE team_id = $1 AND week_id = $2`, [teamId, weekId]);
  return row?.lineup ?? null;
}

/** Every entry for a week, for the lock. */
export const entries = (db: Db, weekId: string) =>
  db.query<{ alias: string; lineup: Lineup }>(
    `SELECT t.alias, s.lineup FROM squads s JOIN teams t ON t.id = s.team_id WHERE s.week_id = $1 ORDER BY t.alias`,
    [weekId]);

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const open = (week: Week) => Date.now() < Date.parse(week.deadline);

/** A staked league covers one Gameweek. A free one carries on every week. */
export async function createLeague(db: Db, team: Team, rawName: unknown, rawStake: unknown, week: Week) {
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!name || name.length > 40) throw new Rejected("League name must be 1 to 40 characters.");
  const sol = Number(rawStake ?? 0);
  if (!STAKE_OPTIONS.includes(sol)) throw new Rejected("Choose one of the listed stakes.");
  if (sol && !team.wallet) throw new Rejected("Connect a wallet to host a staked league.");
  if (sol && !open(week)) throw new Rejected("The deadline has passed for this Gameweek.", 409);
  const code = Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
  await db.query(
    `INSERT INTO leagues (code, name, host_id, stake_lamports, week_id) VALUES ($1, $2, $3, $4, $5)`,
    [code, name, team.id, Math.round(sol * LAMPORTS), sol ? week.id : null]);
  await db.query(`INSERT INTO memberships (code, team_id) VALUES ($1, $2)`, [code, team.id]);
  return code;
}

type LeagueRow = { code: string; name: string; stake: number; week_id: string | null };
async function findLeague(db: Db, rawCode: unknown) {
  const code = String(rawCode ?? "").trim().toUpperCase();
  const [league] = await db.query<LeagueRow>(
    `SELECT code, name, stake_lamports::int AS stake, week_id FROM leagues WHERE code = $1`, [code]);
  if (!league) throw new Rejected("Invite code not found.", 404);
  return league;
}

export async function joinLeague(db: Db, team: Team, rawCode: unknown, week: Week) {
  const league = await findLeague(db, rawCode);
  if (league.stake && (league.week_id !== week.id || !open(week))) {
    throw new Rejected("This staked league has closed.", 409);
  }
  if (league.stake) {
    const [{ others }] = await db.query<{ others: number }>(
      `SELECT count(*)::int AS others FROM memberships WHERE code = $1 AND team_id <> $2`, [league.code, team.id]);
    if (others >= MAX_STAKERS) throw new Rejected("This staked league is full.", 409);
  }
  await db.query(`INSERT INTO memberships (code, team_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [league.code, team.id]);
  return league.name;
}

/** Checks that this team may stake here, and returns the terms the chain must show. */
export async function stakeTerms(db: Db, team: Team, rawCode: unknown, week: Week, authority: string) {
  const league = await findLeague(db, rawCode);
  const [member] = await db.query<{ host: boolean }>(
    `SELECT l.host_id = m.team_id AS host FROM memberships m JOIN leagues l ON l.code = m.code
     WHERE m.code = $1 AND m.team_id = $2`, [league.code, team.id]);
  if (!member) throw new Rejected("Join the league first.", 403);
  if (!league.stake) throw new Rejected("This league is free.");
  if (league.week_id !== week.id || !week.close) throw new Rejected("This staked league has closed.", 409);
  if (!team.wallet) throw new Rejected("Connect your wallet first.");
  const terms: StakeTerms = {
    authority,
    stake: league.stake,
    deadline: unix(week.deadline),
    refundAfter: unix(week.close) + REFUND_DELAY,
  };
  return { code: league.code, host: member.host, wallet: team.wallet, terms };
}

/** Records a stake only after the escrow program shows it. */
export async function recordStake(
  db: Db,
  team: Team,
  rawCode: unknown,
  signature: unknown,
  week: Week,
  authority: string,
  fetchStake: (code: string, wallet: string, signature: string) => Promise<OnChainStake>,
) {
  const { code, wallet, terms } = await stakeTerms(db, team, rawCode, week, authority);
  if (typeof signature !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) {
    throw new Rejected("That is not a transaction signature.");
  }
  const problem = checkStake(await fetchStake(code, wallet, signature), terms);
  if (problem) throw new Rejected(problem, 409);
  await db.query(
    `INSERT INTO stakes (code, team_id, wallet, signature) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    [code, team.id, wallet, signature]);
}

/** Only leagues the team belongs to. Squads are never exposed here. */
export async function leaguesFor(db: Db, teamId: string, weekId: string): Promise<League[]> {
  const rows = await db.query<{
    code: string; name: string; host_id: string; stake: number; week_id: string | null; payout: string | null;
    team_id: string; alias: string; entered: boolean; paid: boolean; signature: string | null;
  }>(
    `SELECT l.code, l.name, l.host_id, l.stake_lamports::int AS stake, l.week_id,
       p.signature AS payout, t.id AS team_id, t.alias,
       (s.team_id IS NOT NULL) AS entered, (k.team_id IS NOT NULL) AS paid, k.signature
     FROM memberships mine
     JOIN leagues l ON l.code = mine.code
     JOIN memberships m ON m.code = l.code
     JOIN teams t ON t.id = m.team_id
     LEFT JOIN squads s ON s.team_id = t.id AND s.week_id = COALESCE(l.week_id, $2)
     LEFT JOIN stakes k ON k.code = l.code AND k.team_id = t.id
     LEFT JOIN payouts p ON p.code = l.code AND p.done
     WHERE mine.team_id = $1
     ORDER BY l.name, l.code, t.alias`,
    [teamId, weekId]);
  const out = new Map<string, League>();
  for (const r of rows) {
    if (!out.has(r.code)) {
      out.set(r.code, {
        code: r.code, name: r.name, host: r.host_id === teamId, stake: r.stake, weekId: r.week_id,
        payout: r.payout, paid: false, stakeTx: null, members: [],
      });
    }
    const league = out.get(r.code)!;
    if (r.team_id === teamId) {
      league.paid = r.paid;
      league.stakeTx = r.signature;
    }
    league.members.push({ alias: r.alias, entered: r.entered, paid: r.paid });
  }
  return [...out.values()];
}

/** Paid stakers of every unpaid staked league for a week, for the payout script. */
export async function unsettled(db: Db, weekId: string) {
  const rows = await db.query<Staker & { code: string; stake: number }>(
    `SELECT l.code, l.stake_lamports::int AS stake, t.alias, k.wallet, (s.team_id IS NOT NULL) AS entered
     FROM leagues l
     JOIN stakes k ON k.code = l.code
     JOIN teams t ON t.id = k.team_id
     LEFT JOIN squads s ON s.team_id = t.id AND s.week_id = l.week_id
     LEFT JOIN payouts p ON p.code = l.code AND p.done
     WHERE l.week_id = $1 AND p.code IS NULL
     ORDER BY l.code, t.alias`,
    [weekId]);
  const out = new Map<string, { code: string; stake: number; stakers: Staker[] }>();
  for (const { code, stake, ...staker } of rows) {
    if (!out.has(code)) out.set(code, { code, stake, stakers: [] });
    out.get(code)!.stakers.push(staker);
  }
  return [...out.values()];
}
