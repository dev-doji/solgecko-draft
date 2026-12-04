// Writes lib/replay.json: past trading days for the Penalty Shootout, from CoinGecko hourly and daily prices.
// Usage: npm run replay
import { dailyCloses, hourlyCandles, quotes, solanaMemeCoins } from "../lib/coingecko.ts";
import { WINDOWS, type Day, type Window } from "../lib/shootout.ts";
import { read, write, type BoardStock } from "./files.ts";

const FIRST_HOUR = 14; // UTC, inside U.S. market hours
const LAST_HOUR = 20;
const HOUR: Record<Exclude<Window, "day">, number> = { open: 14, mid: 17, close: 20 };
const MIN_CANDLES = 3; // a whole-session move needs trades in at least three hours
const MIN_STOCKS = 15;
const FORM_DAYS = 5;
const MEMES = 30;
const MEME_LIQUIDITY = 250_000; // dollars: smaller pools are too easy to push around
// Coins left out by hand, for example offensive names. Check the printed list after each run.
const BLOCKED = new Set<string>([]);
const HOLIDAYS = new Set(["2026-11-26", "2026-12-25"]);

const today = new Date().toISOString().slice(0, 10);

// Thin pools can print nonsense, so very large moves are left out.
const move = (from: number, to: number, limit: number) => {
  const pct = (to / from - 1) * 100;
  return Number.isFinite(pct) && Math.abs(pct) < limit ? +pct.toFixed(3) : null;
};

type Listed = { ticker: string; mint: string };

/** Past days for one set of assets. `weekdaysOnly` matches the stock market's calendar. */
async function history(list: Listed[], limit: number, weekdaysOnly: boolean): Promise<Day[]> {
  const days: Record<string, Record<string, number[][]>> = {};
  const closes: Record<string, [number, number][]> = {};
  for (const a of list) {
    closes[a.ticker] = await dailyCloses(a.mint, 100);
    for (const candle of await hourlyCandles(a.mint, 1000)) {
      const at = new Date(candle[0] * 1000);
      const date = at.toISOString().slice(0, 10);
      const closed = at.getUTCDay() === 0 || at.getUTCDay() === 6 || HOLIDAYS.has(date);
      if ((weekdaysOnly && closed) || date >= today) continue;
      if (at.getUTCHours() < FIRST_HOUR || at.getUTCHours() > LAST_HOUR) continue;
      ((days[date] ??= {})[a.ticker] ??= []).push(candle);
    }
  }

  const out: Day[] = [];
  for (const date of Object.keys(days).sort().slice(-40)) {
    const start = Date.parse(`${date}T00:00:00Z`) / 1000;
    const day: Day = { date, stocks: {}, moves: { day: {}, open: {}, mid: {}, close: {} } };
    for (const [ticker, candles] of Object.entries(days[date])) {
      // Only closes from before this day, so nothing shown while picking gives the result away.
      const before = closes[ticker].filter(([t]) => t < start).slice(-(FORM_DAYS + 1)).map(([, c]) => c);
      if (before.length < FORM_DAYS + 1) continue;
      const form = move(before[0], before.at(-1)!, limit * 4);
      if (form === null) continue;
      day.stocks[ticker] = { price: +before.at(-1)!.toPrecision(6), form, spark: before.map((c) => +c.toPrecision(6)) };

      candles.sort((a, b) => a[0] - b[0]);
      if (candles.length >= MIN_CANDLES) {
        const m = move(candles[0][1], candles.at(-1)![4], limit); // first open to last close
        if (m !== null) day.moves.day[ticker] = m;
      }
      for (const [name, hour] of Object.entries(HOUR) as [Window, number][]) {
        const candle = candles.find((c) => new Date(c[0] * 1000).getUTCHours() === hour);
        const m = candle ? move(candle[1], candle[4], limit) : null;
        if (m !== null) day.moves[name][ticker] = m;
      }
    }
    for (const name of WINDOWS) {
      if (Object.keys(day.moves[name]).length < MIN_STOCKS) day.moves[name] = {};
    }
    if (WINDOWS.some((name) => Object.keys(day.moves[name]).length)) out.push(day);
  }
  return out;
}

const { stocks } = read<{ stocks: BoardStock[] }>("lib/board.json");
const days = await history(stocks, 25, true);

const coins = (await solanaMemeCoins()).filter((c) => !BLOCKED.has(c.symbol));
const live = await quotes(coins.slice(0, 100).map((c) => c.mint));
const seen = new Set<string>();
const picked = coins
  .filter((c) => (live[c.mint]?.liquidity ?? 0) >= MEME_LIQUIDITY && !seen.has(c.symbol) && !!seen.add(c.symbol))
  .slice(0, MEMES);
const names = Object.fromEntries(picked.map((c) => [c.symbol, c.name]));
const memes = (await history(picked.map((c) => ({ ticker: c.symbol, mint: c.mint })), 60, false))
  .map((d): Day => ({ ...d, asset: "memes", names: Object.fromEntries(Object.keys(d.stocks).map((t) => [t, names[t]])) }));

if (!days.length) throw new Error("No day had enough hourly data. lib/replay.json was not changed.");
write("lib/replay.json", { generatedAt: new Date().toISOString(), days, memes });
console.log("Meme coins:", picked.map((c) => `${c.symbol} (${c.name})`).join(", "));
for (const [label, set] of [["stocks", days], ["memes", memes]] as const) {
  console.log(label, WINDOWS.map((w) => `${w}: ${set.filter((d) => Object.keys(d.moves[w]).length).length}`).join(", "), "playable days");
}
process.exit(0);
