// Server-side only: reads COINGECKO_API_KEY. Never import this from a client component.
const PRO = "https://pro-api.coingecko.com/api/v3";

export type Quote = { price: number; lastTrade: number; liquidity: number | null };

async function get<T>(path: string): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set. Copy web/.env.example to web/.env and add your key.");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(PRO + path, { headers: { "x-cg-pro-api-key": key }, signal: AbortSignal.timeout(20_000) });
    if (res.ok) return (await res.json()) as T;
    if (attempt >= 3 || (res.status !== 429 && res.status < 500)) throw new Error(`CoinGecko ${res.status} for ${path}`);
    await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
  }
}

type PriceResponse = {
  data: { attributes: Record<"token_prices" | "last_trade_timestamp" | "total_reserve_in_usd", Record<string, string | null> | undefined> };
};

/** Turns one API response into quotes. Entries without a positive price and trade time are left out. */
export function parseQuotes(body: PriceResponse): Record<string, Quote> {
  const a = body.data.attributes;
  const out: Record<string, Quote> = {};
  for (const [mint, raw] of Object.entries(a.token_prices ?? {})) {
    const price = Number(raw);
    const lastTrade = Number(a.last_trade_timestamp?.[mint]);
    const reserve = a.total_reserve_in_usd?.[mint];
    if (price > 0 && lastTrade > 0) out[mint] = { price, lastTrade, liquidity: reserve == null ? null : Number(reserve) };
  }
  return out;
}

// include_inactive_source is what makes the response carry last_trade_timestamp; freshness is checked by callers.
export async function quotes(mints: string[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {};
  for (let i = 0; i < mints.length; i += 100) {
    const batch = mints.slice(i, i + 100).join(",");
    Object.assign(out, parseQuotes(await get<PriceResponse>(
      `/onchain/simple/networks/solana/token_price/${batch}?include_total_reserve_in_usd=true&include_inactive_source=true`)));
  }
  return out;
}

/** Daily closes, oldest first, as [unix seconds, close]. */
export async function dailyCloses(mint: string, days: number): Promise<[number, number][]> {
  const body = await get<{ data: { attributes: { ohlcv_list: number[][] } } }>(
    `/onchain/networks/solana/tokens/${mint}/ohlcv/day?limit=${days}`);
  return body.data.attributes.ohlcv_list
    .map((c) => [c[0], c[4]] as [number, number])
    .sort((a, b) => a[0] - b[0]);
}

export type Token = { symbol: string; name: string; mint: string };

/** The Solana tokens of one or more CoinGecko categories, busiest first. */
export async function solanaTokens(categories: string[]): Promise<Token[]> {
  const all = await get<{ id: string; platforms?: { solana?: string } }[]>("/coins/list?include_platform=true");
  const mints = new Map(all.map((c) => [c.id, c.platforms?.solana]));
  const found: Token[] = [];
  for (const category of categories) {
    const top = await get<{ id: string; symbol: string; name: string }[]>(
      `/coins/markets?vs_currency=usd&category=${category}&order=volume_desc&per_page=100`);
    for (const c of top) {
      const mint = mints.get(c.id);
      if (mint && !found.some((t) => t.mint === mint)) found.push({ symbol: c.symbol.toUpperCase(), name: c.name, mint });
    }
  }
  return found;
}

/** Hourly candles as [unix seconds, open, high, low, close, volume]. */
export async function hourlyCandles(mint: string, limit: number): Promise<number[][]> {
  const body = await get<{ data: { attributes: { ohlcv_list: number[][] } } }>(
    `/onchain/networks/solana/tokens/${mint}/ohlcv/hour?limit=${limit}`);
  return body.data.attributes.ohlcv_list;
}

export type Profile = {
  id: string; // CoinGecko coin id, for the link to its page
  about: string;
  marketCap: number | null;
  volume: number | null;
  prices: [number, number][]; // [unix milliseconds, USD], daily, up to a year, oldest first
};

/** One asset's CoinGecko listing and its past year of daily prices. */
export async function profile(mint: string): Promise<Profile> {
  const coin = `/coins/solana/contract/${mint}`;
  const [info, chart] = await Promise.all([
    get<{ id: string; description?: { en?: string }; market_data?: { market_cap?: { usd?: number }; total_volume?: { usd?: number } } }>(coin),
    get<{ prices: [number, number][] }>(`${coin}/market_chart?vs_currency=usd&days=365&interval=daily`),
  ]);
  return {
    id: info.id,
    about: (info.description?.en ?? "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim(),
    marketCap: info.market_data?.market_cap?.usd || null,
    volume: info.market_data?.total_volume?.usd || null,
    prices: chart.prices.filter(([, price]) => price > 0),
  };
}
