"use client";
import { useState } from "react";
import { Market } from "./Market";
import type { Stock } from "@/lib/data";

export type Group = { id: string; label: string; about: string; items: Stock[]; asOf: string };

/** One market per asset class. Only tokenized stocks are in the weekly game. */
export function Markets({ groups, latestAt }: { groups: Group[]; latestAt: string | null }) {
  const [id, setId] = useState(groups[0].id);
  const g = groups.find((x) => x.id === id)!;
  return (
    <>
      <div className="tabs" role="group" aria-label="Choose an asset class">
        {groups.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === g.id} onClick={() => setId(x.id)}>
            {x.label} ({x.items.length})
          </button>
        ))}
      </div>
      <p className="note">{g.about}</p>
      <Market key={g.id} stocks={g.items} asOf={g.asOf} latestAt={latestAt} game={g.id === "stocks" ? "weekly" : "shootout"} />
    </>
  );
}
