// Lists candidate tokenized stocks with Solana mints from CoinGecko's public coin list (no key needed).
// Matching is by token name. Check mints against each issuer's own list before relying on them.
import { write, type Candidate } from "./files.ts";

const res = await fetch("https://api.coingecko.com/api/v3/coins/list?include_platform=true");
if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
const coins = (await res.json()) as { symbol: string; name: string; platforms?: Record<string, string> }[];

const ISSUERS: [string, RegExp, RegExp][] = [
  // issuer, name pattern (group 1 = company), symbol suffix
  ["xStocks", /^(.*?)\s+xStock$/i, /x$/i],
  ["Ondo", /^(.*?)\s+\(Ondo Tokenized(?: Stock)?\)$/i, /on$/i],
];
const NOT_A_COMPANY = /\b(ETF|ETN|Fund|Trust|iShares|SPDR|Vanguard|ProShares|Invesco|Direxion|Index|Treasury|S&P|Nasdaq|VanEck|WisdomTree|Global X)\b/i;

const found: Candidate[] = [];
for (const c of coins) {
  const mint = c.platforms?.solana;
  if (!mint) continue;
  for (const [issuer, pattern, suffix] of ISSUERS) {
    const m = c.name.match(pattern);
    if (m && !NOT_A_COMPANY.test(m[1])) {
      found.push({ ticker: c.symbol.replace(suffix, "").toUpperCase(), name: m[1], issuer, mint });
    }
  }
}

// One canonical mint per underlying: xStocks first, then Ondo.
const canonical = new Map<string, Candidate>();
for (const c of found.sort((a, b) => b.issuer.localeCompare(a.issuer))) {
  if (!canonical.has(c.ticker)) canonical.set(c.ticker, c);
}
const list = [...canonical.values()].sort((a, b) => a.ticker.localeCompare(b.ticker));
write("data/catalog.json", list);

const count = (issuer: string) => found.filter((c) => c.issuer === issuer).length;
console.log(`Solana candidates: xStocks ${count("xStocks")}, Ondo ${count("Ondo")}, distinct tickers ${list.length}.`);
