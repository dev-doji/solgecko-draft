import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// A rehearsal redirects every file into its own folder, so the real Gameweek is untouched.
// The devnet wallet is the one thing it shares.
export const path = (...p: string[]) => {
  const sandbox = process.env.REHEARSAL_DIR;
  return sandbox && !join(...p).startsWith(".keys") ? join(ROOT, sandbox, ...p) : join(ROOT, ...p);
};
export const has = (...p: string[]) => existsSync(path(...p));
export const read = <T>(...p: string[]) => JSON.parse(readFileSync(path(...p), "utf8")) as T;
export function write(file: string, value: unknown) {
  mkdirSync(dirname(path(file)), { recursive: true });
  writeFileSync(path(file), JSON.stringify(value, null, 2) + "\n");
}

export type Candidate = { ticker: string; name: string; issuer: string; mint: string };
export type BoardStock = Candidate & { cost: number; price: number; change: number; spark: number[]; asset?: "etfs" | "preipo" | "memes" };
export type Week = { weekId: string; number: number; cutoff: string; openTarget: string; closeTarget: string };
