// The lock commitment: what gets hashed into the Solana Memo, and how to check it.
import { createHash } from "node:crypto";

export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

export type Commitment = {
  rulesVersion: string;
  weekId: string;
  cutoff: string;
  openTarget: string;
  closeTarget: string;
  board: { mint: string; cost: number }[];
  squads: { alias: string; nonce: string; picks: string[]; captain: string }[]; // mints, picks in slot order
};

/** Compact JSON with object keys sorted, so the same data always hashes the same. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

const byKey = <T>(key: (x: T) => string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

export function digest(c: Commitment): string {
  const ordered = {
    ...c,
    board: [...c.board].sort(byKey((x) => x.mint)),
    squads: [...c.squads].sort(byKey((x) => x.alias)),
  };
  return createHash("sha256").update(canonical(ordered), "utf8").digest("hex");
}

export const memoText = (c: Commitment) => `solgecko-draft:v4:${c.weekId}:${digest(c)}`;
