// Server-side only: latest CoinGecko prices for the home page. Falls back to the published board.
import { quotes } from "./coingecko.ts";
import { DATA_SOURCE, STOCKS } from "./data.ts";

export type Latest = { prices: Record<string, number>; at: string | null };

export async function latestPrices(): Promise<Latest> {
  const none = { prices: {}, at: null };
  if (DATA_SOURCE !== "coingecko" || !process.env.COINGECKO_API_KEY) return none;
  try {
    const live = await quotes(STOCKS.map((s) => s.mint!));
    const prices: Record<string, number> = {};
    for (const s of STOCKS) {
      const price = live[s.mint!]?.price;
      // Thin pools can print nonsense. Keep the board price when the quote is far from it.
      if (price && Math.abs(price / s.price - 1) < 0.4) prices[s.id] = price;
    }
    return Object.keys(prices).length ? { prices, at: new Date().toISOString() } : none;
  } catch (e) {
    console.error("Home prices unavailable:", (e as Error).message);
    return none;
  }
}
