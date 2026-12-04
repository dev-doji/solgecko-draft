// Writes lib/replay.json (past days for the Penalty Shootout) and lib/assets.json (the Home market
// for everything beyond tokenized stocks), from CoinGecko.
// Usage: npm run replay
import { dailyCloses, hourlyCandles, quotes, solanaTokens, type Token } from "../lib/coingecko.ts";
import { plausible } from "../lib/pricing.ts";
import { WINDOWS, type Asset, type Day, type Window } from "../lib/shootout.ts";
import { read, write, type BoardStock } from "./files.ts";

const FIRST_HOUR = 14; // UTC, inside U.S. market hours
const LAST_HOUR = 20;
const HOUR: Record<Exclude<Window, "day">, number> = { open: 14, mid: 17, close: 20 };
const MIN_CANDLES = 3; // a whole-session move needs trades in at least three hours
const MIN_STOCKS = 15;
const FORM_DAYS = 5;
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
async function history(list: Listed[], limit: number, weekdaysOnly: boolean, minimum = MIN_STOCKS): Promise<Day[]> {
  const days: Record<string, Record<string, number[][]>> = {};
  const closes: Record<string, [number, number][]> = {};
  for (const a of list) {
    try {
      closes[a.ticker] = await dailyCloses(a.mint, 100);
    } catch {
      continue; // listed, but with no trading pool
    }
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
      if (Object.keys(day.moves[name]).length < minimum) day.moves[name] = {};
    }
    if (WINDOWS.some((name) => Object.keys(day.moves[name]).length)) out.push(day);
  }
  return out;
}

const { stocks } = read<{ stocks: BoardStock[] }>("lib/board.json");
const days = await history(stocks.filter((s) => !s.asset), 25, true);
if (!days.length) throw new Error("No day had enough hourly data. Nothing was changed.");

type Group = {
  id: Exclude<Asset, "stocks">;
  categories: string[];
  liquidity: number; // dollars: smaller pools are too easy to push around
  size: number;
  limit: number; // largest believable one-day move, percent
  weekdaysOnly: boolean;
  minimum: number; // tokens needed for a playable day
};
const GROUPS: Group[] = [
  { id: "etfs", categories: ["tokenized-exchange-traded-funds-etfs", "tokenized-gold", "tokenized-commodities"], liquidity: 10_000, size: 30, limit: 25, weekdaysOnly: true, minimum: 10 },
  { id: "preipo", categories: ["tokenized-pre-ipo-stocks"], liquidity: 50_000, size: 30, limit: 40, weekdaysOnly: false, minimum: 10 },
  { id: "memes", categories: ["solana-meme-coins"], liquidity: 250_000, size: 30, limit: 60, weekdaysOnly: false, minimum: MIN_STOCKS },
];

type Row = { ticker: string; name: string; mint: string; price: number; change: number; spark: number[] };
const replay: Record<string, Day[]> = { days };
const market: Record<string, Row[]> = {};

for (const g of GROUPS) {
  const tokens = (await solanaTokens(g.categories)).filter((c) => !BLOCKED.has(c.symbol));
  const live = await quotes(tokens.slice(0, 100).map((c) => c.mint));
  const picked: Token[] = [];
  const rows: Row[] = [];
  for (const c of tokens) {
    const quote = live[c.mint];
    if (picked.length >= g.size || !quote || (quote.liquidity ?? 0) < g.liquidity) continue;
    if (picked.some((p) => p.symbol === c.symbol)) continue;
    const closes = await dailyCloses(c.mint, 29).then((d) => d.map(([, close]) => close), () => []);
    if (closes.length < 10) continue;
    picked.push(c);
    // The Home chart skips broken series; the same token can still play days when it behaved.
    if (g.id !== "memes" && !plausible(closes, quote.price)) continue;
    const pct = (v: number) => +((v / closes[0] - 1) * 100).toFixed(2);
    rows.push({ ticker: c.symbol, name: c.name, mint: c.mint, price: +quote.price.toPrecision(6), change: pct(closes.at(-1)!), spark: closes.map(pct) });
  }
  const names = Object.fromEntries(picked.map((c) => [c.symbol, c.name]));
  const history_ = await history(picked.map((c) => ({ ticker: c.symbol, mint: c.mint })), g.limit, g.weekdaysOnly, g.minimum);
  replay[g.id] = history_.map((d): Day => ({ ...d, asset: g.id, names: Object.fromEntries(Object.keys(d.stocks).map((t) => [t, names[t]])) }));
  market[g.id] = rows;
  console.log(`${g.id}: ${picked.map((c) => c.symbol).join(", ")}`);
}

const generatedAt = new Date().toISOString();
write("lib/replay.json", { generatedAt, ...replay });
write("lib/assets.json", { generatedAt, ...market });
for (const [label, set] of Object.entries(replay)) {
  console.log(label, WINDOWS.map((w) => `${w}: ${set.filter((d) => Object.keys(d.moves[w]).length).length}`).join(", "), "playable days");
}
process.exit(0);
