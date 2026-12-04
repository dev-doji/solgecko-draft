// Runs a compressed Gameweek through the real scripts: save, lock, open, close, settle, verify.
// Usage: npm run rehearse -- [minutesBetweenOpenAndClose=61]
// Everything is written under data/rehearsal/<id>/. Test teams only.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { db } from "../lib/db.ts";
import { EMPTY, addPick, problems, SQUAD } from "../lib/game.ts";
import { RETRY_WINDOW } from "../lib/pricing.ts";
import { createTeam, saveSquad } from "../lib/service.ts";
import { path, read, ROOT, write, type BoardStock, type Week } from "./files.ts";

const sleepUntil = (t: number) => new Promise((r) => setTimeout(r, Math.max(0, t - Date.now())));

if (process.argv[2] === "setup") {
  // Separate process, so the local database is closed again before the lock opens it.
  const week = read<Week>("lib/week.json");
  const { stocks } = read<{ stocks: BoardStock[] }>("lib/board.json");
  const byTicker = Object.fromEntries(stocks.map((s) => [s.ticker, s]));
  for (const alias of ["Rehearsal One", "Rehearsal Two", "Rehearsal Three"]) {
    let lineup = EMPTY;
    for (let attempt = 0; attempt < 5000; attempt++) {
      lineup = [...stocks].sort(() => Math.random() - 0.5).slice(0, SQUAD).reduce((l, s) => addPick(l, s.ticker), EMPTY);
      lineup = { ...lineup, captain: lineup.starters[0] };
      if (!problems(lineup, byTicker).length) break;
    }
    const { team } = await createTeam(await db(), alias);
    await saveSquad(await db(), team, { id: week.weekId, deadline: week.cutoff }, byTicker, lineup);
    console.log(`Saved a squad for ${alias}.`);
  }
  process.exit(0);
}

const minutes = Number(process.argv[2] ?? RETRY_WINDOW / 60 + 1);
if (!(minutes > RETRY_WINDOW / 60)) throw new Error(`Use more than ${RETRY_WINDOW / 60} minutes, so the opening window can finish.`);
const id = `rehearsal-${new Date().toISOString().replace(/\D/g, "").slice(0, 12)}`;
const dir = join("data", "rehearsal", id);
mkdirSync(join(ROOT, dir, "lib"), { recursive: true });
copyFileSync(join(ROOT, "lib/board.json"), join(ROOT, dir, "lib/board.json"));

process.env.REHEARSAL_DIR = dir;
process.env.PGLITE_DIR = join(ROOT, dir, "pg");
process.env.DATABASE_URL = ""; // never touch a real database

const cutoff = Date.now() + 60_000;
const openTarget = cutoff + 120_000;
const closeTarget = openTarget + minutes * 60_000;
const iso = (t: number) => new Date(t).toISOString();
write("lib/week.json", { weekId: id, number: 0, cutoff: iso(cutoff), openTarget: iso(openTarget), closeTarget: iso(closeTarget) });
mkdirSync(dirname(path("data", "x")), { recursive: true });

const run = (script: string, ...args: string[]) => {
  console.log(`\n== ${new Date().toISOString()} ${script} ${args.join(" ")}`);
  execFileSync(process.execPath, [join(ROOT, "scripts", `${script}.ts`), ...args], { cwd: ROOT, stdio: "inherit" });
};

console.log(`${id}: cutoff ${iso(cutoff)}, open ${iso(openTarget)}, close ${iso(closeTarget)}`);
run("rehearse", "setup");
await sleepUntil(cutoff + 1000);
run("lock");
run("snapshot", "open");
run("snapshot", "close");
await sleepUntil(closeTarget + RETRY_WINDOW * 1000 + 5000);
run("settle");
run("verify", id);
console.log(`\nREHEARSAL COMPLETE. Files in web/${dir.replace(/\\/g, "/")}`);
