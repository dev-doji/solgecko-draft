import test from "node:test";
import assert from "node:assert/strict";
import { parseQuotes } from "../lib/coingecko.ts";
import { RETRY_WINDOW, boardIsPlayable, isCompanyStock, observe, plausible, tiers } from "../lib/pricing.ts";
import { digest, memoText, type Commitment } from "../lib/receipt.ts";

const c: Commitment = {
  rulesVersion: "v2", weekId: "gw1", cutoff: "a", openTarget: "b", closeTarget: "c",
  board: [{ mint: "B", cost: 3 }, { mint: "A", cost: 10 }],
  squads: [{ alias: "z", nonce: "1", picks: ["A", "B"], captain: "A" }, { alias: "a", nonce: "2", picks: ["B", "A"], captain: "B" }],
};

test("digest ignores list order of board and squads but not pick order", () => {
  assert.equal(digest(c), digest({ ...c, board: [...c.board].reverse(), squads: [...c.squads].reverse() }));
  const swapped = { ...c, squads: [{ ...c.squads[0], picks: ["B", "A"] }, c.squads[1]] };
  assert.notEqual(digest(c), digest(swapped));
  assert.match(memoText(c), /^solgecko-draft:v4:gw1:[0-9a-f]{64}$/);
});

test("quotes without a price or trade time are dropped", () => {
  const out = parseQuotes({ data: { attributes: {
    token_prices: { A: "2.5", B: "0", C: "1" },
    last_trade_timestamp: { A: "100", B: "100" },
    total_reserve_in_usd: { A: "9" },
  } } });
  assert.deepEqual(out, { A: { price: 2.5, lastTrade: 100, liquidity: 9 } });
});

test("tiers split 20/30/30/20 and the board checks hold", () => {
  const costs = Object.values(tiers(Array.from({ length: 20 }, (_, i) => ({ mint: `m${i}`, ret: i }))));
  const n = (v: number) => costs.filter((x) => x === v).length;
  assert.deepEqual([n(10), n(7), n(4), n(3)], [4, 6, 6, 4]);
  assert.equal(boardIsPlayable(costs), true);
  assert.equal(boardIsPlayable(Array(20).fill(10)), false);
});

test("funds and broken price series are rejected", () => {
  assert.equal(isCompanyStock("SPY"), false);
  assert.equal(plausible([100, 105, 98], 99), true);
  assert.equal(plausible([100, 1100], 1100), false);
  assert.equal(plausible([100, 101], 839422), false);
});

test("only the first quote inside the window is kept", () => {
  const q = (price: number, lastTrade: number) => ({ price, lastTrade, liquidity: null });
  let kept = observe({}, { A: q(1, 99), B: q(1, 100 + RETRY_WINDOW + 1), C: q(1, 100) }, 100);
  assert.deepEqual(Object.keys(kept), ["C"]);
  kept = observe(kept, { A: q(2, 400), C: q(3, 200) }, 100);
  assert.equal(kept.A.price, 2);
  assert.equal(kept.C.price, 1);
});
