"use client";
import Link from "next/link";
import { useState } from "react";
import { Change, Shirt, Spark, usd } from "./ui";
import type { Stock } from "@/lib/data";

/** One mover at a time, stepped with the arrows. Never advances on its own. */
export function Featured({ stocks }: { stocks: Stock[] }) {
  const [i, setI] = useState(0);
  const s = stocks[i];
  const step = (by: number) => setI((i + by + stocks.length) % stocks.length);

  return (
    <div className="featured">
      <div className="crest" aria-live="polite">
        <Shirt text={s.ticker} className="big" />
        <span className="nametag">{s.name}</span>
      </div>
      <p className="featured-line">
        <b>{usd(s.price)}</b> <Change pct={s.change} /> <span>Fantasy ${s.cost}</span>
      </p>
      <Spark data={s.spark} />
      <div className="featured-nav">
        <button type="button" className="round" onClick={() => step(-1)} aria-label="Previous stock">←</button>
        <button type="button" className="round" onClick={() => step(1)} aria-label="Next stock">→</button>
        <Link href="/draft">Draft now</Link>
      </div>
    </div>
  );
}
