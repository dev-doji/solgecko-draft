// Uses lib/board.json (written by `npm run board`) when present. Otherwise everything below
// is SAMPLE DATA: prices, returns, pick rates and managers are invented for the demo.
import board from "./board.json" with { type: "json" };
import week from "./week.json" with { type: "json" };
import type { Asset } from "./shootout.ts";

type Board = { stocks: { ticker: string; name: string; mint: string; cost: number; price: number; change: number; spark: number[]; asset?: Asset }[] };
const live = board as unknown as Board | null;

export type Stock = {
  id: string; ticker: string; name: string; sector: string; kind: Asset;
  cost: number; price: number; change: number; picked: number; spark: number[];
  open: number | null; close: number | null;
  issuer?: string; mint?: string; // live board only
};

// ticker, company, sector, fantasy cost, sample USD price, sample 4-week % change, sample pick %
const rows: [string, string, string, number, number, number, number][] = [
  ["NVDA", "NVIDIA", "Technology", 10, 182.4, 12.8, 64],
  ["PLTR", "Palantir", "Technology", 10, 168.2, 11.4, 41],
  ["HOOD", "Robinhood", "Finance", 10, 121.7, 10.9, 38],
  ["COIN", "Coinbase", "Finance", 10, 274.1, 9.7, 35],
  ["AMD", "AMD", "Technology", 10, 214.6, 9.1, 33],
  ["TSLA", "Tesla", "Consumer", 10, 431.9, 8.6, 58],
  ["MSTR", "Strategy", "Technology", 10, 188.3, 8.2, 22],
  ["APP", "AppLovin", "Communication", 10, 598.5, 7.9, 14],
  ["LLY", "Eli Lilly", "Health", 10, 1042.2, 7.4, 19],
  ["AVGO", "Broadcom", "Technology", 10, 389.8, 7.1, 27],
  ["AAPL", "Apple", "Technology", 7, 283.1, 5.9, 55],
  ["MSFT", "Microsoft", "Technology", 7, 486.2, 5.4, 47],
  ["GOOGL", "Alphabet", "Communication", 7, 316.4, 5.1, 44],
  ["AMZN", "Amazon", "Consumer", 7, 233.9, 4.8, 46],
  ["META", "Meta Platforms", "Communication", 7, 648.7, 4.5, 31],
  ["NFLX", "Netflix", "Communication", 7, 108.6, 4.1, 17],
  ["CRWD", "CrowdStrike", "Technology", 7, 511.3, 3.8, 12],
  ["JPM", "JPMorgan Chase", "Finance", 7, 311.0, 3.5, 16],
  ["UBER", "Uber", "Consumer", 7, 87.4, 3.2, 15],
  ["CRCL", "Circle", "Finance", 7, 79.8, 3.0, 21],
  ["GME", "GameStop", "Consumer", 7, 22.7, 2.7, 29],
  ["V", "Visa", "Finance", 7, 329.5, 2.4, 9],
  ["ORCL", "Oracle", "Technology", 7, 201.2, 2.2, 13],
  ["WMT", "Walmart", "Consumer", 7, 111.8, 2.0, 8],
  ["KO", "Coca-Cola", "Consumer", 4, 71.9, 1.6, 11],
  ["PEP", "PepsiCo", "Consumer", 4, 147.3, 1.4, 6],
  ["XOM", "Exxon Mobil", "Energy", 4, 116.5, 1.2, 10],
  ["CVX", "Chevron", "Energy", 4, 150.1, 1.0, 5],
  ["MRK", "Merck", "Health", 4, 102.6, 0.8, 4],
  ["PFE", "Pfizer", "Health", 4, 25.8, 0.5, 7],
  ["DIS", "Disney", "Communication", 4, 105.2, 0.3, 12],
  ["NKE", "Nike", "Consumer", 4, 64.7, 0.1, 9],
  ["SOFI", "SoFi", "Finance", 4, 28.9, -0.2, 18],
  ["RIOT", "Riot Platforms", "Technology", 4, 15.3, -0.6, 8],
  ["F", "Ford", "Consumer", 4, 12.9, -0.9, 6],
  ["T", "AT&T", "Communication", 4, 25.4, -1.1, 3],
  ["MARA", "MARA Holdings", "Technology", 4, 11.8, -1.5, 10],
  ["RKLB", "Rocket Lab", "Industrials", 4, 44.6, -1.8, 13],
  ["INTC", "Intel", "Technology", 3, 40.2, -2.4, 14],
  ["SNAP", "Snap", "Communication", 3, 7.9, -2.9, 5],
  ["PLUG", "Plug Power", "Energy", 3, 2.14, -3.6, 4],
  ["OPEN", "Opendoor", "Finance", 3, 6.72, -4.1, 7],
  ["BBAI", "BigBear.ai", "Technology", 3, 4.86, -4.7, 3],
  ["DNA", "Ginkgo Bioworks", "Health", 3, 3.41, -5.2, 1],
  ["LCID", "Lucid", "Consumer", 3, 3.08, -5.9, 4],
  ["SPCE", "Virgin Galactic", "Industrials", 3, 3.57, -6.4, 2],
  ["CHPT", "ChargePoint", "Industrials", 3, 1.62, -7.0, 1],
  ["NVAX", "Novavax", "Health", 3, 4.23, -7.8, 2],
];

/** Deterministic wiggle that ends in the direction of the change. */
const spark = (seed: number, change: number) =>
  Array.from({ length: 12 }, (_, i) => +((change * i) / 11 + Math.sin(seed * 7 + i * 1.7) * 1.8).toFixed(2));

// Stocks with no valid closing observation in the sample round, to show substitutions.
const NO_CLOSE = new Set(["APP", "DNA", "T"]);

const SAMPLE: Stock[] = rows.map(([ticker, name, sector, cost, price, change, picked], i) => {
  const week = Math.sin((i + 3) * 12.9898) * 6; // sample weekly move, -6%..+6%
  return {
    id: ticker, ticker, name, sector, kind: "stocks", cost, price, change, picked, spark: spark(i + 1, change),
    open: price, close: NO_CLOSE.has(ticker) ? null : +(price * (1 + week / 100)).toFixed(4),
  };
});

export const STOCKS: Stock[] = live
  ? live.stocks.map((s) => ({ ...s, id: s.ticker, kind: s.asset ?? "stocks", sector: "Unclassified", picked: 0, open: null, close: null }))
  : SAMPLE;

export const STOCK = Object.fromEntries(STOCKS.map((s) => [s.id, s])) as Record<string, Stock>;
export const SECTORS = [...new Set(STOCKS.map((s) => s.sector))].sort();

/** "sample" until a CoinGecko pipeline feeds this app. Controls attribution and labels. */
export const DATA_SOURCE: "sample" | "coingecko" = live ? "coingecko" : "sample";

export const GAMEWEEK = { id: week.weekId, number: week.number, deadline: week.cutoff, close: week.closeTarget };

export type Manager = { id: string; name: string; starters: string[]; bench: string[]; captain: string };
// Five starters, then five on the bench.
const m = (id: string, name: string, list: string, spare: string): Manager => {
  const all = `${list} ${spare}`.split(" ");
  return { id, name, starters: all.slice(0, 5), bench: all.slice(5, 10), captain: all[0] };
};

// Every sample squad fits the budget (enforced by a test).
const SAMPLE_MANAGERS: Manager[] = [
  m("ada", "Ada's Alphas", "NVDA PLTR AAPL MSFT KO PEP XOM SNAP PLUG OPEN BBAI", "DNA LCID SPCE CHPT"),
  m("tunde", "Tunde Trades", "TSLA APP GOOGL AMZN DIS NKE PFE INTC SNAP LCID NVAX", "KO PLUG CHPT SPCE"),
  m("mei", "Mei Market", "COIN HOOD META CRCL SOFI F MARA OPEN BBAI DNA CHPT", "T PLUG SPCE LCID"),
  m("zed", "Lizard Capital", "AMD LLY NFLX JPM CVX MRK RKLB PLUG LCID SPCE NVAX", "RIOT SNAP DNA CHPT"),
  m("kemi", "Kemi Closing Bell", "AVGO MSTR UBER GME V KO F INTC OPEN SPCE NVAX", "T BBAI PLUG DNA"),
  m("jon", "Jon Longtail", "CRWD ORCL WMT PEP XOM PFE NKE RIOT MARA SNAP PLUG", "INTC OPEN LCID NVAX"),
];

// Invented managers only make sense on the sample board.
export const MANAGERS = live ? [] : SAMPLE_MANAGERS;

