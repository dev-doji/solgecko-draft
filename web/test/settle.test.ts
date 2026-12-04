import test from "node:test";
import assert from "node:assert/strict";
import { settle } from "../lib/settle.ts";

const mints = Array.from({ length: 10 }, (_, i) => `m${i}`);
const commitment = {
  rulesVersion: "v2", weekId: "t", cutoff: "", openTarget: "", closeTarget: "",
  board: mints.map((mint) => ({ mint, cost: 4 })),
  squads: [{ alias: "A", nonce: "n", picks: mints, captain: "m1" }],
};
const tickers = Object.fromEntries(mints.map((m) => [m, m.toUpperCase()]));
const prices = (p: number) => Object.fromEntries(mints.map((m) => [m, { price: p }]));

test("settle scores in tickers and records substitutions", () => {
  const close = prices(102);
  delete close.m0;
  const [row] = settle(commitment, prices(100), close, tickers);
  assert.equal(row.rank, 1);
  assert.equal(row.bps, 200);
  // All level with the market and joint best: (assist 5 + 3) each, captain M1 doubled.
  assert.equal(row.points, 48);
  assert.equal(row.counted[0].id, "M5");
  assert.equal(row.counted[0].replaced, "M0");
  assert.throws(() => settle(commitment, prices(100), {}, tickers), /cancel/);
});
