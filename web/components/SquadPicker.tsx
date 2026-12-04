"use client";
import { Fragment, useState } from "react";
import { Change, Shirt } from "./ui";
import type { View } from "@/lib/arcade";
import { STOCK } from "@/lib/data";
import { ASSET_NAMES, BUDGET, KICKS, TAKERS, type Asset } from "@/lib/shootout";

const PAGE = 8;

/** Choosing the ten for a shootout. Give it a new `key` for each new pool. */
export function SquadPicker({ pool, busy, label, onSubmit }: { pool: View["pool"]; busy: boolean; label: string; onSubmit: (picks: string[]) => void }) {
  const [picks, setPicks] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Asset | "all">("all");
  const [page, setPage] = useState(0);

  const asset = Object.fromEntries(pool.map((s) => [s.ticker, s]));
  const spent = picks.reduce((n, t) => n + (asset[t]?.cost ?? 0), 0);
  const affordable = (t: string) => {
    const cheapest = pool.filter((s) => s.ticker !== t && !picks.includes(s.ticker)).map((s) => s.cost).sort((a, b) => a - b);
    const rest = cheapest.slice(0, TAKERS - picks.length - 1).reduce((a, b) => a + b, 0);
    return picks.length < TAKERS && spent + asset[t].cost + rest <= BUDGET;
  };
  const toggle = (t: string) => setPicks((p) => (p.includes(t) ? p.filter((x) => x !== t) : affordable(t) ? [...p, t] : p));
  const nameOf = (s: View["pool"][number]) => s.name ?? STOCK[s.ticker]?.name ?? "";
  const needle = query.trim().toLowerCase();
  const list = pool
    .filter((s) => kind === "all" || s.kind === kind)
    .filter((s) => !needle || `${s.ticker} ${nameOf(s)}`.toLowerCase().includes(needle))
    .sort((a, b) => b.cost - a.cost || b.form - a.form);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));

  return (
    <>
      <ol className="takers" aria-label="Your kick takers, in order">
        {Array.from({ length: TAKERS }, (_, i) => (
          <li key={i}>
            {picks[i] ? (
              <button type="button" aria-label={`Remove ${picks[i]} from kick ${i + 1}`} onClick={() => toggle(picks[i])}>
                <Shirt text={String(i + 1)} className={i < KICKS ? "" : "sudden"} /><b>{picks[i]}</b>
              </button>
            ) : (
              <span><Shirt text={String(i + 1)} className="ghost" /><small>{i < KICKS ? "Pick" : "Sudden"}</small></span>
            )}
          </li>
        ))}
      </ol>
      <div className="go">
        <b className="money">${BUDGET - spent} left</b>
        <button type="button" className="btn" disabled={busy || picks.length !== TAKERS} onClick={() => onSubmit(picks)}>
          {picks.length === TAKERS ? label : `Choose ${TAKERS - picks.length} more`}
        </button>
      </div>
      <div className="filters">
        <label>
          <span>Asset type</span>
          <select value={kind} onChange={(e) => { setKind(e.target.value as Asset | "all"); setPage(0); }}>
            <option value="all">All four</option>
            {Object.entries(ASSET_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label>
          <span>Search name or ticker</span>
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
        </label>
      </div>
      <p className="note">The % is how each one did over the 5 days <em>before</em> the secret day. The $ is what it costs from your budget.</p>
      <ul className="choices">
        {list.slice(page * PAGE, (page + 1) * PAGE).map((s, i, shown) => (
          <Fragment key={s.ticker}>
          {s.cost !== shown[i - 1]?.cost && <li className="tier">${s.cost} picks</li>}
          <li>
            <button type="button" aria-pressed={picks.includes(s.ticker)} disabled={!picks.includes(s.ticker) && !affordable(s.ticker)} onClick={() => toggle(s.ticker)}>
              <span><b>{s.ticker}</b><small>{kind === "all" ? `${ASSET_NAMES[s.kind]} · ${nameOf(s)}` : nameOf(s)}</small></span>
              <Change pct={s.form} />
              <b className="money">${s.cost}</b>
            </button>
          </li>
          </Fragment>
        ))}
      </ul>
      {pages > 1 && (
        <nav className="pager" aria-label="Asset pages">
          <button type="button" className="round" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
          <span>Page {page + 1} of {pages}</span>
          <button type="button" className="round" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>→</button>
        </nav>
      )}
      {!list.length && <p className="status">Nothing matches that search.</p>}
    </>
  );
}
