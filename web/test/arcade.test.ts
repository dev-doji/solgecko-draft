import assert from "node:assert/strict";
import { test } from "node:test";
import { buy, deal, kick, leaderboard, start, status } from "../lib/arcade.ts";
import { memoryDb } from "../lib/db.ts";
import { createTeam } from "../lib/service.ts";
import { FREE_PER_DAY, PRODUCTS, type Day } from "../lib/shootout.ts";

const entries = Array.from({ length: 24 }, (_, i) => [`S${i}`, i - 12] as const);
const days: Day[] = [{
  date: "2026-11-02",
  stocks: Object.fromEntries(entries.map(([t], i) => [t, { price: 10, form: i, spark: [10, 10] }])),
  moves: { day: Object.fromEntries(entries), open: {}, mid: {}, close: {} },
}];
const cheap = Array.from({ length: 10 }, (_, i) => `S${i}`);
const signature = (c: string) => c.repeat(80);

test("matches hide the day, count against the limit, and purchases add more", async () => {
  const db = await memoryDb();
  const { team } = await createTeam(db, "Kicker");
  await assert.rejects(deal(db, team, days, "open"), /No past days/);

  const play = async () => {
    const dealt = await deal(db, team, days, "day");
    assert.equal(dealt.date, null);
    let m = await start(db, team, dealt.id, cheap, "easy");
    assert.equal(m.date, null);
    while (!m.done) m = await kick(db, team, m.id);
    assert.equal(m.date, "2026-11-02");
    await assert.rejects(kick(db, team, m.id), /no kick/);
  };
  for (let i = 0; i < FREE_PER_DAY; i++) await play();
  await assert.rejects(play(), /No matches left/);
  assert.equal((await status(db, team)).history.length, FREE_PER_DAY);
  const [row, ...others] = await leaderboard(db);
  assert.equal(others.length, 0);
  assert.equal(row.name, "Kicker");
  assert.equal(row.won + row.drawn + row.lost, FREE_PER_DAY);
  assert.equal(row.points, row.won * 3 + row.drawn);
  assert.equal((await status(db, team, Date.now() + 86_400_000)).freeLeft, FREE_PER_DAY);

  const paid = { ...team, wallet: "W" };
  const send = (received: number, from = "W") => async () => ({ ok: true, from, received });
  await assert.rejects(buy(db, team, signature("a"), send(PRODUCTS.pack.lamports)), /Connect a wallet/);
  await assert.rejects(buy(db, paid, signature("a"), send(PRODUCTS.pack.lamports, "X")), /did not come/);
  await assert.rejects(buy(db, paid, signature("a"), send(5)), /does not match/);
  assert.equal(await buy(db, paid, signature("a"), send(PRODUCTS.pack.lamports)), "pack");
  await assert.rejects(buy(db, paid, signature("a"), send(PRODUCTS.pack.lamports)), /already been used/);
  await play();
  assert.equal((await status(db, team)).packLeft, PRODUCTS.pack.matches - 1);

  const d = await deal(db, team, days, "day");
  await assert.rejects(start(db, team, d.id, cheap, "pro"), /season pass/);
  await buy(db, paid, signature("b"), send(PRODUCTS.pass.lamports));
  assert.equal((await start(db, team, d.id, cheap, "pro")).level, "pro");
  const { team: other } = await createTeam(db, "Other");
  const memes = await deal(db, other, [{ ...days[0], kinds: { S0: "memes" }, names: { S0: "Dog Coin" } }], "day");
  assert.equal(memes.pool.find((s) => s.ticker === "S0")?.kind, "memes");
  assert.equal(memes.pool.find((s) => s.ticker === "S0")?.name, "Dog Coin");
  await assert.rejects(kick(db, other, d.id), /not found/);
});
