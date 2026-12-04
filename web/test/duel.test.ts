import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDb } from "../lib/db.ts";
import { create, lobby, MAX_WAITING, pick, show } from "../lib/duel.ts";
import { createTeam } from "../lib/service.ts";
import type { Day } from "../lib/shootout.ts";

const entries = Array.from({ length: 24 }, (_, i) => [`S${i}`, i - 12] as const);
const days: Day[] = [{
  date: "2026-11-02",
  stocks: Object.fromEntries(entries.map(([t], i) => [t, { price: 10, form: i, spark: [10, 10] }])),
  moves: { day: Object.fromEntries(entries), open: {}, mid: {}, close: {} },
}];
const low = Array.from({ length: 10 }, (_, i) => `S${i}`);
const higher = Array.from({ length: 10 }, (_, i) => `S${i + 1}`);

test("a challenge hides the day and squads until both are in, then both see the same result", async () => {
  const db = await memoryDb();
  const [a, b, c] = await Promise.all(["Ann", "Ben", "Cat"].map(async (n) => (await createTeam(db, n)).team));

  const made = await create(db, a, days, "day", true);
  assert.equal(made.role, "host");
  assert.equal(made.date, null);
  await assert.rejects(pick(db, b, made.code, low), /not picked/);
  await assert.rejects(pick(db, a, made.code, ["S0"]), /Pick 10/);
  await pick(db, a, made.code, low);
  await assert.rejects(pick(db, a, made.code, higher), /already in/);

  assert.equal((await lobby(db, b)).open[0].host, "Ann");
  const seen = await show(db, b, made.code.toLowerCase());
  assert.deepEqual([seen.role, seen.picks.length, seen.shots.length, seen.date], ["visitor", 0, 0, null]);
  assert.equal(seen.pool.length, 24);

  const guest = await pick(db, b, made.code, higher);
  const host = await show(db, a, made.code);
  assert.equal(guest.date, "2026-11-02");
  assert.equal(guest.shots.length, 5);
  assert.ok(guest.shots.every((s) => s.winner === "you"));
  assert.ok(host.shots.every((s) => s.winner === "them"));
  assert.equal(host.opponent, "Ben");
  await assert.rejects(pick(db, c, made.code, low), /Someone else/);
  await assert.rejects(show(db, c, made.code), /two players/);
  assert.equal((await lobby(db, c)).open.length, 0);
  assert.equal((await lobby(db, a)).mine[0].done, true);

  for (let i = 0; i < MAX_WAITING; i++) await pick(db, a, (await create(db, a, days, "day", false)).code, low);
  await assert.rejects(create(db, a, days, "day", false), /waiting/);
  assert.equal((await lobby(db, b)).open.length, 0); // unlisted ones are by link only
});
