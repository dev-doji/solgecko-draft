"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "./store";
import type { Standing } from "@/lib/arcade";
import { POINTS } from "@/lib/shootout";

export function ShootoutTable() {
  const { team } = useStore();
  const [rows, setRows] = useState<Standing[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/shootout/leaderboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { rows: Standing[] }) => setRows(d.rows))
      .catch(() => setError("Could not load the shootout table. Try again."));
  }, []);

  if (error) return <p className="status" role="alert">{error}</p>;
  if (!rows) return <p className="status">Loading the table…</p>;

  return (
    <>
      <p className="note">Matches against the computer. A win is {POINTS.won} points, a draw {POINTS.drawn}, a loss {POINTS.lost}. Level points go to goal difference.</p>
      {rows.length ? (
        <ul className="table">
          {rows.map((m, i) => (
            <li key={m.name} className={m.name === team?.alias ? "mine" : undefined}>
              <div>
                <b className="pos">{i + 1}</b>
                <span className="grow">
                  {m.name}{m.name === team?.alias && " (you)"}
                  <small>{m.won} won · {m.drawn} drawn · {m.lost} lost · goals {m.goals > 0 ? "+" : ""}{m.goals}</small>
                </span>
                <span>{m.points} pts</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="status">No finished matches yet. Yours could be the first.</p>
      )}
      <p className="more-links"><Link href="/shootout">Play a shootout →</Link></p>
    </>
  );
}
