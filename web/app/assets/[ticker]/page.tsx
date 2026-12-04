import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/History";
import { Change, DataNote, usd } from "@/components/ui";
import { profile, type Profile } from "@/lib/coingecko";
import { STOCK } from "@/lib/data";
import { ASSET_NAMES } from "@/lib/shootout";

export const dynamic = "force-dynamic";

// ponytail: per-server memory cache for an hour; use a shared cache if traffic makes API calls add up.
const cache = new Map<string, { at: number; value: Profile }>();
async function load(mint: string) {
  const hit = cache.get(mint);
  if (hit && Date.now() - hit.at < 3_600_000) return hit.value;
  try {
    const value = await profile(mint);
    cache.set(mint, { at: Date.now(), value });
    return value;
  } catch (e) {
    console.error("Asset history unavailable:", (e as Error).message);
    return hit?.value ?? null;
  }
}

const whole = (n: number) => `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

export default async function AssetPage({ params }: { params: Promise<{ ticker: string }> }) {
  const ticker = decodeURIComponent((await params).ticker);
  // Only assets on the board, so the API key cannot be used to look up anything else.
  if (!Object.hasOwn(STOCK, ticker)) notFound();
  const s = STOCK[ticker];
  const data = s.mint ? await load(s.mint) : null;
  const latest = data?.prices.at(-1)?.[1];

  return (
    <div className="page asset">
      <p><Link href="/assets" className="text-link">← All assets</Link></p>
      <h1>{s.ticker}</h1>
      <p className="lede">{s.name} · {ASSET_NAMES[s.kind]}</p>
      {s.kind === "preipo" && <p className="note">This token tracks a private company. It is not a share in that company.</p>}
      {s.kind === "memes" && <p className="note">Meme coins swing hard. This is not a suggestion to buy any.</p>}
      <dl className="facts">
        <div><dt>{latest ? "Latest price" : "Board price"}</dt><dd>{usd(latest ?? s.price)}</dd></div>
        <div><dt>Fantasy cost</dt><dd>${s.cost}</dd></div>
        <div><dt>4 weeks to the board date</dt><dd><Change pct={s.change} /></dd></div>
        {data?.marketCap && <div><dt>Token market value</dt><dd>{whole(data.marketCap)}</dd></div>}
        {data?.volume && <div><dt>Traded in 24 hours</dt><dd>{whole(data.volume)}</dd></div>}
      </dl>

      {data && data.prices.length > 1
        ? <History ticker={s.ticker} prices={data.prices} />
        : <p className="status">Price history is unavailable right now. Try again shortly.</p>}

      {data?.about && (
        <>
          <h2 className="section">About</h2>
          <p className="note">Description from CoinGecko.</p>
          <p>{data.about.length > 600 ? `${data.about.slice(0, 600).replace(/\s+\S*$/, "")}…` : data.about}</p>
        </>
      )}
      <p className="asset-links">
        {data && <a className="btn" href={`https://www.coingecko.com/en/coins/${data.id}`} target="_blank" rel="noreferrer">View on CoinGecko ↗</a>}
        {s.mint && <a className="text-link" href={`https://www.geckoterminal.com/solana/tokens/${s.mint}`} target="_blank" rel="noreferrer">GeckoTerminal ↗</a>}
        <Link href="/draft" className="text-link">Back to the draft</Link>
      </p>
      {s.mint && <p className="note mint">Solana mint: {s.mint}</p>}
      <p className="note">Past performance says nothing certain about next week.</p>
      <DataNote />
    </div>
  );
}
