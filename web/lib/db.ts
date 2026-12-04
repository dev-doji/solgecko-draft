// Server-side only. Uses Postgres when DATABASE_URL is set; otherwise an embedded
// Postgres (PGlite) stored in data/pg, which only one process may open at a time.
// Hosted (HOSTED=1) the tables already exist: run `npm run db:setup` after changing them.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export type Db = { query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS teams (
    id text PRIMARY KEY,
    alias text NOT NULL,
    recovery_hash text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS teams_alias ON teams (lower(alias))`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS squads (
    team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    week_id text NOT NULL,
    lineup jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (team_id, week_id))`,
  `CREATE TABLE IF NOT EXISTS leagues (
    code text PRIMARY KEY,
    name text NOT NULL,
    host_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS memberships (
    code text NOT NULL REFERENCES leagues(code) ON DELETE CASCADE,
    team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    PRIMARY KEY (code, team_id))`,
  `ALTER TABLE teams ADD COLUMN IF NOT EXISTS wallet text`,
  `CREATE UNIQUE INDEX IF NOT EXISTS teams_wallet ON teams (wallet)`,
  `ALTER TABLE leagues ADD COLUMN IF NOT EXISTS stake_lamports bigint NOT NULL DEFAULT 0`,
  `ALTER TABLE leagues ADD COLUMN IF NOT EXISTS week_id text`,
  `CREATE TABLE IF NOT EXISTS wallet_nonces (
    wallet text PRIMARY KEY,
    message text NOT NULL,
    expires_at timestamptz NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS stakes (
    code text NOT NULL REFERENCES leagues(code),
    team_id text NOT NULL REFERENCES teams(id),
    wallet text NOT NULL,
    signature text NOT NULL UNIQUE,
    PRIMARY KEY (code, team_id))`,
  `CREATE TABLE IF NOT EXISTS payouts (
    code text PRIMARY KEY REFERENCES leagues(code),
    signature text NOT NULL,
    raw text NOT NULL,
    last_valid bigint NOT NULL,
    done boolean NOT NULL DEFAULT false)`,
  `CREATE TABLE IF NOT EXISTS shootouts (
    id text PRIMARY KEY,
    team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    time_window text NOT NULL,
    data jsonb NOT NULL,
    level text,
    picks jsonb,
    pairs jsonb,
    shots jsonb NOT NULL DEFAULT '[]',
    slot text,
    created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS shootouts_slot ON shootouts (team_id, slot)`,
  `CREATE TABLE IF NOT EXISTS duels (
    code text PRIMARY KEY,
    host_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    guest_id text REFERENCES teams(id) ON DELETE CASCADE,
    time_window text NOT NULL,
    data jsonb NOT NULL,
    host_picks jsonb,
    guest_picks jsonb,
    listed boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS purchases (
    signature text PRIMARY KEY,
    team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    product text NOT NULL,
    lamports bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now())`,
];

/** Loaded by a name the bundler cannot follow, so the embedded database stays out of the hosted build. */
async function pglite() {
  const name = ["@electric-sql", "pglite"].join("/");
  return ((await import(/* @vite-ignore */ /* webpackIgnore: true */ /* turbopackIgnore: true */ name)) as typeof import("@electric-sql/pglite")).PGlite;
}

export async function memoryDb(): Promise<Db> {
  const PGlite = await pglite();
  return init(wrapLite(new PGlite()));
}

type Lite = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
const wrapLite = (lite: Lite): Db => ({
  query: async <T>(sql: string, params?: unknown[]) => (await lite.query(sql, params)).rows as T[],
});

export async function init(db: Db) {
  for (const sql of SCHEMA) await db.query(sql);
  return db;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url && new URL(url).hostname.endsWith(".neon.tech")) {
    // Plain HTTPS requests, which work inside a Cloudflare Worker.
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    const base: Db = { query: async <T>(text: string, params?: unknown[]) => (await sql.query(text, params)) as T[] };
    return process.env.HOSTED === "1" ? base : init(base);
  }
  if (url) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: url });
    return init({ query: async <T>(text: string, params?: unknown[]) => (await pool.query(text, params)).rows as T[] });
  }
  const PGlite = await pglite();
  const dir = process.env.PGLITE_DIR || join(process.cwd(), "data", "pg");
  mkdirSync(dir, { recursive: true });
  return init(wrapLite(new PGlite(dir)));
}

const globalDb = globalThis as { solgeckoDb?: Promise<Db> };

export function db(): Promise<Db> {
  return (globalDb.solgeckoDb ??= connect().catch((e) => {
    globalDb.solgeckoDb = undefined;
    throw e;
  }));
}
