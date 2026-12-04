"use client";
import Link from "next/link";
import { useRef, useState, type PointerEvent } from "react";
import { Change, Spark, usd } from "./ui";
import type { Stock } from "@/lib/data";

const PAGE_SIZE = 15;
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;

/** Percent change since the first day, with a zero line and a readout under the pointer. */
function Chart({ data, label }: { data: number[]; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(0, ...data);
  const bottom = Math.min(0, ...data);
  const range = top - bottom || 1;
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * 100;
  const y = (v: number) => 4 + ((top - v) / range) * 92;
  const line = data.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const i = at ?? data.length - 1;

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setAt(Math.round(p * (data.length - 1)));
  };

  return (
    <figure className="chart">
      <figcaption>
        <b>{signed(data[i])}</b> {i === data.length - 1 ? "at the latest close" : `on day ${i + 1} of ${data.length}`}
      </figcaption>
      <div className="plot" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={label}>
          <polygon points={`0,${y(0)} ${line} 100,${y(0)}`} className="area" />
          <line x1="0" x2="100" y1={y(0)} y2={y(0)} className="zero" vectorEffect="non-scaling-stroke" />
          <polyline points={line} className="line" vectorEffect="non-scaling-stroke" />
          {at !== null && <line x1={x(i)} x2={x(i)} y1="0" y2="100" className="cursor" vectorEffect="non-scaling-stroke" />}
        </svg>
        <span className="dot" style={{ left: `${x(i)}%`, top: `${y(data[i])}%` }} />
        {top > 0 && <span className="tick" style={{ top: `${y(top)}%` }}>{signed(top)}</span>}
        <span className="tick" style={{ top: `${y(0)}%` }}>0%</span>
        {bottom < 0 && <span className="tick" style={{ top: `${y(bottom)}%` }}>{signed(bottom)}</span>}
      </div>
    </figure>
  );
}

export function Market({ stocks, asOf, latestAt, game = "weekly" }: { stocks: Stock[]; asOf: string; latestAt: string | null; game?: "weekly" | "shootout" }) {
  const weekly = game === "weekly";
  const [picked, setPicked] = useState<string | null>(null); // null shows the whole board
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("best");
  const [page, setPage] = useState(0);
  const detail = useRef<HTMLDivElement>(null);

  const ranked = [...stocks].sort((a, b) => b.change - a.change);
  const average = stocks.reduce((n, s) => n + s.change, 0) / stocks.length;
  const days = Math.min(...stocks.map((s) => s.spark.length));
  const board = Array.from({ length: days }, (_, d) =>
    stocks.reduce((n, s) => n + s.spark[s.spark.length - days + d], 0) / stocks.length);
  const scale = Math.max(...stocks.map((s) => Math.abs(s.change))) || 1;

  const needle = query.trim().toLowerCase();
  const list = ranked.filter((s) => !needle || `${s.ticker} ${s.name}`.toLowerCase().includes(needle));
  if (order === "worst") list.reverse();
  if (order === "az") list.sort((a, b) => a.ticker.localeCompare(b.ticker));
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const shown = list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const s = stocks.find((x) => x.id === picked);
  const series = s ? s.spark : board;
  const show = (id: string) => {
    setPicked(id);
    if (window.matchMedia("(max-width: 899px)").matches) detail.current?.scrollIntoView({ block: "start" });
  };

  return (
    <>
      <dl className="stats">
        <div><dt>{weekly ? "Stocks on the board" : "Tracked here"}</dt><dd>{stocks.length}</dd></div>
        <div><dt>Up / down, 4 weeks</dt><dd>{stocks.filter((x) => x.change > 0).length} / {stocks.filter((x) => x.change < 0).length}</dd></div>
        <div><dt>Average move</dt><dd><Change pct={average} /></dd></div>
        <div><dt>Best</dt><dd>{ranked[0].ticker} <Change pct={ranked[0].change} /></dd></div>
        <div><dt>Worst</dt><dd>{ranked.at(-1)!.ticker} <Change pct={ranked.at(-1)!.change} /></dd></div>
      </dl>

      <div className="market">
        <div className="breakdown" ref={detail}>
          <div className="breakdown-head">
            <div>
              <h3>{s ? s.ticker : weekly ? "The whole board" : "Average of the group"}</h3>
              <p className="note">{s ? s.name : `Average of all ${stocks.length}`}</p>
            </div>
            {s && <button type="button" className="btn ghost" onClick={() => setPicked(null)}>Show average</button>}
          </div>
          <Chart key={picked ?? "all"} data={series} label={`${s ? s.name : "Average"}: 4-week change ${signed(series.at(-1)!)}`} />
          <p className="note">Daily closes, 4 weeks to {asOf}.</p>
          {s ? (
            <>
              <dl className="facts">
                <div><dt>{latestAt ? "Latest price" : "Board price"}</dt><dd>{usd(s.price)}</dd></div>
                <div><dt>4 weeks</dt><dd><Change pct={s.change} /></dd></div>
                <div><dt>Highest close</dt><dd>{signed(Math.max(...s.spark))}</dd></div>
                <div><dt>Lowest close</dt><dd>{signed(Math.min(...s.spark))}</dd></div>
                {weekly && <div><dt>Fantasy cost</dt><dd>${s.cost}</dd></div>}
                {s.issuer && <div><dt>Token issuer</dt><dd>{s.issuer}</dd></div>}
              </dl>
              {s.mint && (
                <a className="text-link" href={`https://www.geckoterminal.com/solana/tokens/${s.mint}`} target="_blank" rel="noreferrer">
                  See {s.ticker} on GeckoTerminal ↗
                </a>
              )}
            </>
          ) : (
            <p className="note">Choose one from the list to see its own chart and figures.</p>
          )}
        </div>

        <div>
          <div className="filters">
            <label>
              <span>Search name or ticker</span>
              <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
            </label>
            <label>
              <span>Order</span>
              <select value={order} onChange={(e) => { setOrder(e.target.value); setPage(0); }}>
                <option value="best">Best 4 weeks</option>
                <option value="worst">Worst 4 weeks</option>
                <option value="az">Ticker A–Z</option>
              </select>
            </label>
          </div>
          <ul className="list quotes">
            {shown.map((x) => (
              <li key={x.id}>
                <button type="button" aria-pressed={picked === x.id} onClick={() => show(x.id)}>
                  <span className="who"><b>{x.ticker}</b><small>{x.name}</small></span>
                  <span className="mini"><Spark data={x.spark} /></span>
                  <span className="bar" aria-hidden="true">
                    <i className={x.change < 0 ? "down" : "up"} style={{ width: `${(Math.abs(x.change) / scale) * 50}%` }} />
                  </span>
                  <span className="figures">{usd(x.price)}<Change pct={x.change} /></span>
                </button>
              </li>
            ))}
          </ul>
          {!list.length && <p className="status">Nothing matches that search.</p>}
          <nav className="pager" aria-label="Market pages">
            <span aria-live="polite">{list.length} listed</span>
            <button type="button" className="round" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
            <span>Page {page + 1} of {pages}</span>
            <button type="button" className="round" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>→</button>
          </nav>
          <Link href={weekly ? "/draft" : "/shootout"} className="btn">{weekly ? "Draft from these stocks" : "Play these in a shootout"} ↗</Link>
        </div>
      </div>
    </>
  );
}
