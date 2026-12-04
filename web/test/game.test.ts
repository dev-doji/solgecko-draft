import test from "node:test";
import assert from "node:assert/strict";
import { addPick, band, problems, score, setCaptain, toggleRole, rank, spent, picks, swap, EMPTY, BUDGET } from "../lib/game.ts";
import { STOCKS, STOCK, MANAGERS } from "../lib/data.ts";

const ids = Array.from({ length: 16 }, (_, i) => `S${i}`);
const priced = (cost: number) => Object.fromEntries(ids.map((id) => [id, { cost }]));
const full = setCaptain(ids.slice(0, 10).reduce(addPick, EMPTY), "S0");

test("fills five then bench, rejects duplicates and an 11th pick", () => {
  assert.equal(full.starters.length, 5);
  assert.equal(full.bench.length, 5);
  assert.equal(addPick(full, "S10"), full);
  const one = addPick(EMPTY, "S0");
  assert.equal(addPick(one, "S0"), one);
});

test("exactly $65 passes, $66 is explained", () => {
  const p = priced(6);
  p.S0 = { cost: 11 };
  assert.equal(spent(full, p), 65);
  assert.deepEqual(problems(full, p), []);
  p.S0 = { cost: 12 };
  assert.match(problems(full, p)[0], /\$1 over/);
});

test("wrong starter and bench counts are reported", () => {
  const bad = { starters: full.starters.slice(1), bench: [...full.bench, "S0"] };
  assert.equal(problems(bad, priced(1)).length, 2);
});

test("swap exchanges a starter and a bench pick", () => {
  const s = swap(full, "S0", "S5");
  assert.equal(s.starters[0], "S5");
  assert.equal(s.bench[0], "S0");
});

test("bench substitutes in order; short teams are unranked", () => {
  const q = Object.fromEntries(ids.map((id) => [id, { open: 100, close: 100 as number | null }]));
  q.S0.close = null;
  q.S5.close = null;
  q.S6.close = 105;
  const r = score(full, q);
  assert.equal(r.counted[0].id, "S6");
  assert.equal(r.counted[0].replaced, "S0");
  assert.equal(r.bps, 100);
  // Captain S0 is missing, so the substitute doubles: (goal 8 + beat 2 + best 3) * 2, then four solid games.
  assert.equal(r.counted[0].captain, true);
  assert.equal(r.counted[0].points, 26);
  assert.equal(r.points, 34);
  for (const id of ["S1", "S2", "S3", "S4", "S7", "S8", "S9"]) q[id].close = null;
  assert.equal(score(full, q).bps, null);
});

test("ties share competition rank", () => {
  const row = (points: number | null, bps: number | null = 0) => ({ points, bps });
  assert.deepEqual(rank([row(5), row(9), row(null, null), row(5)]).map((r) => r.rank), [1, 2, 2, null]);
  assert.deepEqual(rank([row(5, 1), row(5, 2)]).map((r) => [r.bps, r.rank]), [[2, 1], [1, 2]]);
});

test("a move on a line counts in the bigger band", () => {
  const at = (close: number) => band(close / 100 - 1).points;
  assert.deepEqual([110, 105, 102, 100, 99, 98, 95, 90].map(at), [12, 8, 5, 2, 0, -2, -5, -8]);
});

test("the captain must start, and cards double too", () => {
  assert.match(problems({ ...full, captain: undefined }, priced(1))[0], /captain/);
  assert.equal(setCaptain(full, "S5"), full);
  assert.equal(toggleRole(full, "S0").captain, undefined);
  assert.equal(swap(full, "S0", "S1").captain, "S0");
  assert.equal(swap(full, "S0", "S5").captain, undefined);
  const q = Object.fromEntries(ids.map((id) => [id, { open: 100, close: 100 }]));
  q.S0.close = 94;
  assert.equal(score(full, q).counted[0].points, -10);
});

test("sample board and sample squads are valid", () => {
  const costs = STOCKS.map((s) => s.cost).sort((a, b) => a - b);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  assert.ok(sum(costs.slice(0, 10)) <= BUDGET && sum(costs.slice(-10)) > BUDGET);
  for (const m of MANAGERS) {
    assert.deepEqual(problems(m, STOCK), [], `${m.name} costs ${spent(m, STOCK)}`);
    assert.equal(new Set(picks(m)).size, 10);
  }
});
