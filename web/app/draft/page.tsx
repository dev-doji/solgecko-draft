"use client";
import Link from "next/link";
import { Fragment, useRef, useState } from "react";
import { Board, BudgetBar, Submit } from "@/components/Lineup";
import { useStore } from "@/components/store";
import { Change, DataNote, Spark, usd } from "@/components/ui";
import { DATA_SOURCE, SECTORS, Stock, STOCKS } from "@/lib/data";
import { picks, SQUAD } from "@/lib/game";
import { ASSET_NAMES } from "@/lib/shootout";

const PAGE_SIZE = 15;

const SORTS: Record<string, [string, (a: Stock, b: Stock) => number]> = {
  form: ["Best 4-week form", (a, b) => b.change - a.change],
  cheap: ["Fantasy cost: low to high", (a, b) => a.cost - b.cost || a.price - b.price],
  dear: ["Fantasy cost: high to low", (a, b) => b.cost - a.cost || b.change - a.change],
  price: ["Market price: low to high", (a, b) => a.price - b.price],
  hidden: ["Lesser-known (least picked)", (a, b) => a.picked - b.picked],
  az: ["Ticker A–Z", (a, b) => a.ticker.localeCompare(b.ticker)],
};

const BANDS: Record<string, [string, number, number]> = {
  all: ["Any market price", 0, Infinity],
  penny: ["Under $5", 0, 5],
  low: ["$5 to $50", 5, 50],
  mid: ["$50 to $200", 50, 200],
  high: ["$200 and up", 200, Infinity],
};

export default function Draft() {
  const { lineup, toggle, locked, message } = useStore();
  const [filters, setFilters] = useState({ q: "", kind: "all", sector: "all", cost: "all", band: "all", sort: "dear" });
  const [page, setPage] = useState(0);
  const drawer = useRef<HTMLDialogElement>(null);
  const chosen = new Set(picks(lineup));

  const set = (key: keyof typeof filters) => (value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(0);
  };

  const needle = filters.q.trim().toLowerCase();
  const [, min, max] = BANDS[filters.band];
  const list = STOCKS.filter((s) =>
    (!needle || s.ticker.toLowerCase().includes(needle) || s.name.toLowerCase().includes(needle)) &&
    (filters.kind === "all" || s.kind === filters.kind) &&
    (filters.sector === "all" || s.sector === filters.sector) &&
    (filters.cost === "all" || s.cost === +filters.cost) &&
    s.price >= min && s.price < max,
  ).sort(SORTS[filters.sort][1]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const from = page * PAGE_SIZE;
  const shown = list.slice(from, from + PAGE_SIZE);

  const select = (label: string, key: keyof typeof filters, options: [string, string][]) => (
    <label>
      <span>{label}</span>
      <select value={filters[key]} onChange={(e) => set(key)(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <div className="page">
      <div className="page-head">
        <h1>Draft <em className="green">room</em></h1>
        <BudgetBar>
          <button type="button" className="btn view" onClick={() => drawer.current?.showModal()}>View squad</button>
        </BudgetBar>
      </div>
      {locked && <p className="banner">Lineup locked. <Link href="/squad">See your squad →</Link></p>}
      <p className="toast" role="status">{message}</p>
      <p className="note">Tap a ticker to see its price history and performance before you pick.</p>

      <div className="draft">
        <section aria-label="Asset list">
          <div className="filters">
            <label className="wide">
              <span>Search name or ticker</span>
              <input type="search" value={filters.q} onChange={(e) => set("q")(e.target.value)} placeholder="NVIDIA or NVDA" />
            </label>
            {select("Asset type", "kind", [["all", "All four"], ...Object.entries(ASSET_NAMES)])}
            {/* Live CoinGecko data has no sectors yet, so the filter only appears when there is a choice. */}
            {SECTORS.length > 1 && select("Sector", "sector", [["all", "All sectors"], ...SECTORS.map((s) => [s, s] as [string, string])])}
            {select("Fantasy cost", "cost", [["all", "Any cost"], ["3", "$3"], ["4", "$4"], ["7", "$7"], ["10", "$10"]])}
            {select("Market price", "band", Object.entries(BANDS).map(([k, v]) => [k, v[0]]))}
            {select("Sort by", "sort", Object.entries(SORTS).filter(([k]) => k !== "hidden" || DATA_SOURCE === "sample").map(([k, v]) => [k, v[0]]))}
          </div>

          <div className="list">
            <div className="row head" aria-hidden="true">
              <span>Asset</span><span className="trend">Trend</span><span>Market price</span><span>4 weeks</span><span>Fantasy cost</span><span />
            </div>
            <ul>
              {shown.map((s, i) => {
                const on = chosen.has(s.id);
                // A heading wherever the cost changes, so each price sits in its own block.
                const split = (filters.sort === "dear" || filters.sort === "cheap") && s.cost !== shown[i - 1]?.cost;
                return (
                  <Fragment key={s.id}>
                  {split && <li className="tier">${s.cost} picks</li>}
                  <li className={on ? "row on" : "row"}>
                    <span className="who"><b><Link href={`/assets/${encodeURIComponent(s.id)}`} aria-label={`History of ${s.name}`}>{s.ticker} ›</Link></b><small>{filters.kind === "all" && s.kind !== "stocks" ? `${ASSET_NAMES[s.kind]} · ${s.name}` : s.name}</small></span>
                    <span className="trend"><Spark data={s.spark} /></span>
                    <span className="price"><span className="mini-label">Market price</span>{usd(s.price)}</span>
                    <span className="move"><Change pct={s.change} /></span>
                    <span className="cost"><span className="mini-label">Fantasy cost</span>${s.cost}</span>
                    <button
                      type="button"
                      className="add"
                      disabled={locked || (!on && chosen.size >= SQUAD)}
                      aria-pressed={on}
                      aria-label={`${on ? "Remove" : "Add"} ${s.name}`}
                      onClick={() => toggle(s.id)}
                    >
                      {on ? "✓" : "+"}
                    </button>
                  </li>
                  </Fragment>
                );
              })}
            </ul>
          </div>
          {list.length === 0 && <p className="status">Nothing matches. Clear the search or loosen a filter.</p>}

          <nav className="pager" aria-label="Asset list pages">
            <span aria-live="polite">{list.length ? `${from + 1}–${from + shown.length} of ${list.length}` : "0 listed"}</span>
            <button type="button" className="round" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
            <span>Page {page + 1} of {pages}</span>
            <button type="button" className="round" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>→</button>
          </nav>
          <DataNote />
        </section>

        <aside aria-label="Your squad" className="side">
          <Board />
          <Submit />
          <Link href="/squad" className="more">Arrange five and bench →</Link>
        </aside>
      </div>

      <dialog ref={drawer} className="drawer" aria-label="Your squad">
        <button type="button" className="btn ghost" onClick={() => drawer.current?.close()}>Close</button>
        <BudgetBar />
        <Board />
        <Submit />
        <Link href="/squad" className="more">Arrange five and bench →</Link>
      </dialog>
    </div>
  );
}
