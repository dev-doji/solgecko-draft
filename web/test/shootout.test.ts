import assert from "node:assert/strict";
import { test } from "node:test";
import { BUDGET, match, mix, over, pairs, shoot, spent, tally, type Day, type Match } from "../lib/shootout.ts";

const day = (moves: number[]): Day => {
  const entries = moves.map((m, i) => [`S${i}`, m] as const);
  return {
    date: "2026-11-02",
    stocks: Object.fromEntries(entries.map(([t], i) => [t, { price: 10, form: i, spark: [10, 10] }])),
    moves: { day: Object.fromEntries(entries), open: {}, mid: {}, close: {} },
  };
};
const cheapest = (m: Match) => Object.keys(m.cost).sort((a, b) => m.cost[a] - m.cost[b]).slice(0, 10);

test("the stock that did better scores, and equal moves score nobody", () => {
  const m = match(day([1, 0, 0]), "day");
  assert.equal(shoot(m, { you: "S0", them: "S1" }).winner, "you");
  assert.equal(shoot(m, { you: "S1", them: "S0" }).winner, "them");
  assert.equal(shoot(m, { you: "S1", them: "S2" }).winner, null);
});

test("the computer uses other stocks, stays inside the budget", () => {
  const m = match(day(Array(30).fill(1)), "day");
  const mine = cheapest(m);
  const list = pairs(m, mine);
  for (let i = 0; i < 50; i++) assert.ok(spent(m, pairs(m, mine, "pro").map((p) => p.them)) <= BUDGET);
  const theirs = list.map((p) => p.them);
  assert.equal(list.length, 10);
  assert.ok(theirs.every((t) => !mine.includes(t)));
  assert.ok(spent(m, theirs) <= BUDGET);
  assert.equal(new Set(list.flatMap((p) => [p.you, p.them])).size, list.length * 2);
  assert.throws(() => pairs(m, Array.from({ length: 10 }, (_, i) => `S${29 - i}`)), /budget/i);
});

test("a match ends after five kicks only when someone leads", () => {
  const m = match(day([3, 0]), "day");
  const goal = shoot(m, { you: "S0", them: "S1" });
  const level = { ...goal, winner: null };
  assert.equal(over(Array(4).fill(goal), 8), false);
  assert.equal(over(Array(5).fill(goal), 8), true);
  assert.equal(over(Array(5).fill(level), 8), false);
  assert.equal(over(Array(8).fill(level), 8), true);
  assert.deepEqual(tally([goal, level]), { you: 1, them: 0 });
});

test("mixed days join every class and need all of them in a window", () => {
  const one = (ticker: string): Day => ({ date: "2026-11-02", stocks: { [ticker]: { price: 1, form: 1, spark: [1] } }, moves: { day: { [ticker]: 1 }, open: {}, mid: {}, close: {} } });
  const [day] = mix({ stocks: [one("A")], etfs: [one("B")], preipo: [one("C")], memes: [one("D")] });
  assert.deepEqual(Object.keys(day.moves.day), ["A", "B", "C", "D"]);
  assert.equal(day.kinds!.D, "memes");
  assert.deepEqual(day.moves.open, {});
  assert.equal(mix({ stocks: [one("A")], etfs: [], preipo: [], memes: [] }).length, 0);
});
