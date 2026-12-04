"use client";
import { useState } from "react";
import { Breakdown } from "./Points";
import { STARTERS } from "@/lib/game";
import type { Row } from "@/lib/settle";
import { IS_SAMPLE, published, ROUND } from "@/lib/standings";

export function Table({ rows }: { rows: Row[] }) {
  const [open, setOpen] = useState<string | null>(null);

  if (!rows.length) return <p className="status">No scored entries yet.</p>;

  const reveal = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(published!.commitment, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `solgecko-${published!.weekId}-commitment.json` }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <p className="note">
        {IS_SAMPLE && <span className="tag">Sample round</span>} {ROUND} Points from {STARTERS} counted picks; level points go to the higher average price change.
      </p>
      <p className="note">{IS_SAMPLE ? "Prices, returns and managers are invented for this demo." : "Data by Coingecko API"}</p>
      <ul className="table">
        {rows.map((m) => (
          <li key={m.name}>
            <button type="button" aria-expanded={open === m.name} onClick={() => setOpen(open === m.name ? null : m.name)}>
              <b className="pos">{m.rank ?? "–"}</b>
              <span className="grow">{m.name}</span>
              {m.points === null ? <span>Unranked</span> : <span>{m.points} pts</span>}
              <span aria-hidden="true">{open === m.name ? "−" : "+"}</span>
            </button>
            {open === m.name && (
              <div className="detail">
                <Breakdown counted={m.counted} />
                <p className="note">Bench order: {m.bench.join(", ")}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      {published && (
        <p className="league-head">
          <a className="btn ghost" href={`https://explorer.solana.com/tx/${published.signature}?cluster=devnet`} target="_blank" rel="noreferrer">
            View on Solana ↗
          </a>
          <button type="button" className="btn ghost" onClick={reveal}>Download locked lineups</button>
        </p>
      )}
    </>
  );
}
