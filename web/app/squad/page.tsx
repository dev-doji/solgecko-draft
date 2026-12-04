"use client";
import Link from "next/link";
import { useState } from "react";
import { Board, BudgetBar, Submit } from "@/components/Lineup";
import { Breakdown, PointsGuide } from "@/components/Points";
import { Phase, useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { DataNote } from "@/components/ui";
import { DATA_SOURCE, GAMEWEEK, STOCK } from "@/lib/data";
import receiptFile from "@/lib/receipt.json";
import { published } from "@/lib/standings";
import { picks, removePick, setCaptain, swap, toggleRole } from "@/lib/game";

// Written by `npm run lock`. Only shown for the Gameweek it belongs to.
const saved = receiptFile as unknown as { weekId: string; signature: string } | null;
const receipt = saved?.weekId === GAMEWEEK.id ? saved : null;

export default function Squad() {
  const { lineup, locked, phase, setPhase, edit, message, team } = useStore();
  const result = published?.weekId === GAMEWEEK.id ? published.rows.find((r) => r.name === team?.alias) : undefined;
  const [selected, setSelected] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const id = selected && picks(lineup).includes(selected) ? selected : null;
  const benchAt = id ? lineup.bench.indexOf(id) : -1;

  const select = (next: string) => {
    if (swapping && id && next !== id) {
      edit((l) => swap(l, id, next));
      setSelected(null);
      setSwapping(false);
      return;
    }
    setSelected(next === id ? null : next);
    setSwapping(false);
  };

  return (
    <div className="page">
      <h1>My Squad</h1>
      {locked && (
        <div className="banner">
          <strong>Lineup locked</strong>
          {receipt ? (
            <a className="btn ghost" href={`https://explorer.solana.com/tx/${receipt.signature}?cluster=devnet`} target="_blank" rel="noreferrer">
              View on Solana ↗
            </a>
          ) : phase === "receipt" ? (
            // Placeholder link: no receipt exists until the worker publishes the Memo.
            <a className="btn ghost" href="https://explorer.solana.com/?cluster=devnet" target="_blank" rel="noreferrer">
              View on Solana (sample link) ↗
            </a>
          ) : (
            <span>Solana receipt pending.</span>
          )}
        </div>
      )}
      {result && (
        <section className="detail result" aria-label="Your result">
          <h2>{result.points === null ? "Not ranked" : `${result.points} points`}</h2>
          <Breakdown counted={result.counted} />
        </section>
      )}
      <BudgetBar />
      <p className="toast" role="status">{message}</p>

      {picks(lineup).length === 0 ? (
        <>
          <p className="status">No picks yet. <Link href="/draft">Open the Draft Room →</Link></p>
          <TeamPanel />
        </>
      ) : (
        <div className="squad">
          <div>
            <Board selected={id} onSelect={select} />
            <DataNote />
          </div>
          <div className="side">
            <div className="actions" aria-live="polite">
              {!id || locked ? (
                <p>{locked ? "Changes are closed for this Gameweek." : "Tap a pick to make it captain, move, swap or remove it."}</p>
              ) : (
                <>
                  <h3>{id} · {STOCK[id].name}</h3>
                  <Link href={`/assets/${encodeURIComponent(id)}`} className="text-link">See its history →</Link>
                  {swapping && <p>Now tap the pick to swap with {id}.</p>}
                  {benchAt < 0 && (
                    <button type="button" className="btn" disabled={lineup.captain === id} onClick={() => edit((l) => setCaptain(l, id))}>
                      {lineup.captain === id ? "Captain: points doubled" : "Make captain"}
                    </button>
                  )}
                  <button type="button" className="btn ghost" onClick={() => edit((l) => toggleRole(l, id))}>
                    {benchAt >= 0 ? "Move to starting five" : "Move to bench"}
                  </button>
                  <button type="button" className="btn ghost" aria-pressed={swapping} onClick={() => setSwapping(!swapping)}>
                    {swapping ? "Cancel swap" : "Swap with…"}
                  </button>
                  {benchAt >= 0 && (
                    <>
                      <button type="button" className="btn ghost" disabled={benchAt === 0} onClick={() => edit((l) => swap(l, id, l.bench[benchAt - 1]))}>
                        ↑ Earlier on bench
                      </button>
                      <button type="button" className="btn ghost" disabled={benchAt === lineup.bench.length - 1} onClick={() => edit((l) => swap(l, id, l.bench[benchAt + 1]))}>
                        ↓ Later on bench
                      </button>
                    </>
                  )}
                  <button type="button" className="btn ghost" onClick={() => edit((l) => removePick(l, id))}>Remove</button>
                </>
              )}
            </div>
            <Submit />
          </div>
        </div>
      )}

      <details className="scoring">
        <summary>How points are scored</summary>
        <PointsGuide />
      </details>

      {DATA_SOURCE === "sample" && <fieldset className="demo">
        <legend>Demo controls: preview the deadline states</legend>
        {([["open", "Drafting open"], ["locked", "Locked, receipt pending"], ["receipt", "Locked with receipt"]] as [Phase, string][]).map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="phase" checked={phase === value} onChange={() => setPhase(value)} /> {label}
          </label>
        ))}
      </fieldset>}
    </div>
  );
}
