// Fantasy price tiers and boundary observations, as defined in TRD.md.
import type { Quote } from "./coingecko.ts";
import { BUDGET, SQUAD } from "./game.ts";

// Seconds after each target in which a trade still counts. Many of these tokens trade only a few times an hour.
export const RETRY_WINDOW = 60 * 60;
// Only dust is excluded. Thin stocks may miss a scoring observation and be substituted.
export const MIN_LIQUIDITY = 100;

// Funds, commodities and preferred shares that slip past name matching. Extend after reviewing a board.
const NOT_STOCKS = new Set(["SPY", "QQQ", "TQQQ", "SQQQ", "GLD", "SLV", "IAU", "IVV", "VOO", "VTI", "IWM", "DIA", "SGOV", "TBLL", "AGG", "STRC", "STRK", "STRF", "STRD"]);
export const isCompanyStock = (ticker: string) => !NOT_STOCKS.has(ticker);

/** Rejects thin-pool price series: big one-day jumps, or a live quote far from the last close. */
export function plausible(closes: number[], live: number): boolean {
  if (closes.length < 2 || closes.some((c) => !(c > 0))) return false;
  const jumped = closes.some((c, i) => i > 0 && (c / closes[i - 1] > 1.4 || c / closes[i - 1] < 1 / 1.4));
  const total = closes[closes.length - 1] / closes[0];
  return !jumped && total < 1.6 && total > 0.4 && Math.abs(live / closes[closes.length - 1] - 1) < 0.2;
}

/** $10 top 20%, $7 next 30%, $4 next 30%, $3 bottom 20%. Ties break by mint. */
export function tiers(returns: { mint: string; ret: number }[]): Record<string, number> {
  const sorted = [...returns].sort((a, b) => b.ret - a.ret || (a.mint < b.mint ? -1 : 1));
  return Object.fromEntries(sorted.map((s, i) => {
    const p = i / sorted.length;
    return [s.mint, p < 0.2 ? 10 : p < 0.5 ? 7 : p < 0.8 ? 4 : 3];
  }));
}

export function boardIsPlayable(costs: number[]): boolean {
  if (costs.length < SQUAD) return false;
  const s = [...costs].sort((a, b) => a - b);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  return sum(s.slice(0, SQUAD)) <= BUDGET && sum(s.slice(-SQUAD)) > BUDGET;
}

/** Keeps the first valid quote per mint whose trade falls inside [target, target + window]. */
export function observe(
  kept: Record<string, Quote>,
  fresh: Record<string, Quote>,
  target: number,
): Record<string, Quote> {
  const out = { ...kept };
  for (const [mint, q] of Object.entries(fresh)) {
    if (!out[mint] && q.price > 0 && q.lastTrade >= target && q.lastTrade <= target + RETRY_WINDOW) out[mint] = q;
  }
  return out;
}
