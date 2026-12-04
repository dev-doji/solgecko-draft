import assert from "node:assert/strict";
import { test } from "node:test";
import { BUDGET, match, over, pairs, shoot, spent, tally, type Day, type Match } from "../lib/shootout.ts";

const day = (moves: number[]): Day => {
  const entries = moves.map((m, i) => [`S${i}`, m] as const);
  return {
    date: "2026-11-02",
    stocks: Object.fromEntries(entries.map(([t], i) => [t, { price: 10, form: i, spark: [10, 10] }])),
    moves: { day: Object.fromEntries(entries), open: {}, mid: {}, close: {} },
  };
};
const cheapest = (m: Match) => Object.keys(m.cost).sort((a, b) => m.cost[a] - m.cost[b]).slice(0, 5);

test("the stock that did better scores, and equal moves score nobody", () => {
  const m = match(day([1, 0, 0]), "day");
  assert.equal(shoot(m, { you: "S0", them: "S1" }).winner, "you");
  assert.equal(shoot(m, { you: "S1", them: "S0" }).winner, "them");
  assert.equal(shoot(m, { you: "S1", them: "S2" }).winner, null);
});

test("the computer uses other stocks, stays inside the budget", () => {
  const m = match(day(Array(20).fill(1)), "day");
  const mine = cheapest(m);
  const list = pairs(m, mine);
  for (let i = 0; i < 50; i++) assert.ok(spent(m, pairs(m, mine, "pro").slice(0, 5).map((p) => p.them)) <= BUDGET);
  const theirs = list.slice(0, 5).map((p) => p.them);
  assert.ok(theirs.every((t) => !mine.includes(t)));
  assert.ok(spent(m, theirs) <= BUDGET);
  assert.equal(new Set(list.flatMap((p) => [p.you, p.them])).size, list.length * 2);
  assert.throws(() => pairs(m, ["S19", "S18", "S17", "S16", "S15"]), /budget/i);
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
