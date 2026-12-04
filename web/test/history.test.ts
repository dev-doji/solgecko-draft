import assert from "node:assert/strict";
import { test } from "node:test";
import { performance, since, type Point } from "../lib/history.ts";

const prices: Point[] = Array.from({ length: 31 }, (_, i) => [i * 86_400_000, 100 + i]);

test("performance covers only the asked days, and is empty beyond the history", () => {
  assert.equal(since(prices, 7).length, 8);
  const month = performance(prices, 30)!;
  assert.deepEqual([Math.round(month.change), month.high, month.low], [30, 130, 100]);
  assert.equal(performance(prices, 90), null);
  assert.equal(performance([], 7), null);
});
