"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { Change, DataNote, Spark, usd } from "@/components/ui";
import { Stock, STOCKS } from "@/lib/data";
import { ASSET_NAMES, ASSETS, type Asset } from "@/lib/shootout";

const PAGE_SIZE = 20;
const ORDERS: Record<string, [string, (a: Stock, b: Stock) => number]> = {
  best: ["Best 4 weeks", (a, b) => b.change - a.change],
  worst: ["Worst 4 weeks", (a, b) => a.change - b.change],
  dear: ["Highest fantasy cost", (a, b) => b.cost - a.cost || b.change - a.change],
  az: ["Ticker A–Z", (a, b) => a.ticker.localeCompare(b.ticker)],
};

export default function Assets() {
  const [kind, setKind] = useState<Asset | "all">("all");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("dear");
  const [page, setPage] = useState(0);
  const needle = query.trim().toLowerCase();
  const list = STOCKS.filter((s) => (kind === "all" || s.kind === kind) && (!needle || `${s.ticker} ${s.name}`.toLowerCase().includes(needle)))
    .sort(ORDERS[order][1]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));

  return (
    <div className="page asset">
      <h1>All <em className="green">assets</em></h1>
      <p className="lede">Choose one to see its price history and performance before you pick it.</p>
      <div className="tabs" role="group" aria-label="Asset type">
        {(["all", ...ASSETS] as const).map((k) => (
          <button key={k} type="button" aria-pressed={k === kind} onClick={() => { setKind(k); setPage(0); }}>
            {k === "all" ? "All" : ASSET_NAMES[k]} ({k === "all" ? STOCKS.length : STOCKS.filter((s) => s.kind === k).length})
          </button>
        ))}
      </div>
      <div className="filters">
        <label>
          <span>Search name or ticker</span>
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
        </label>
        <label>
          <span>Order</span>
          <select value={order} onChange={(e) => { setOrder(e.target.value); setPage(0); }}>
            {Object.entries(ORDERS).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <ul className="list asset-list">
        {list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((s, i, shown) => (
          <Fragment key={s.id}>
          {order === "dear" && s.cost !== shown[i - 1]?.cost && <li className="tier">${s.cost} picks</li>}
          <li>
            <Link href={`/assets/${encodeURIComponent(s.id)}`}>
              <span className="who"><b>{s.ticker}</b><small>{s.name}</small></span>
              <span className="mini"><Spark data={s.spark} /></span>
              <span className="figures">{usd(s.price)}<Change pct={s.change} /></span>
              <span className="money">${s.cost}</span>
            </Link>
          </li>
          </Fragment>
        ))}
      </ul>
      {!list.length && <p className="status">Nothing matches that search.</p>}
      <nav className="pager" aria-label="Asset pages">
        <span aria-live="polite">{list.length} listed</span>
        <button type="button" className="round" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
        <span>Page {page + 1} of {pages}</span>
        <button type="button" className="round" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>→</button>
      </nav>
      <p className="note">Price and 4-week change are as of the board date. The $ on the right is the fantasy cost.</p>
      <DataNote />
    </div>
  );
}
