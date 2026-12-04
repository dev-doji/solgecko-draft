"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ShootoutTable } from "@/components/ShootoutTable";
import { useStore } from "@/components/store";
import { Table } from "@/components/Table";
import { GAMEWEEK } from "@/lib/data";
import { among, published, ROWS } from "@/lib/standings";

export default function Leaderboard() {
  const { submitted, leagues } = useStore();
  const [scope, setScope] = useState("global");
  const [game, setGame] = useState<"weekly" | "shootout">("weekly");
  // Lets other pages link straight to the shootout table.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("game") === "shootout") setGame("shootout");
  }, []);
  const league = leagues.find((l) => l.code === scope);
  const rows = league ? among(league.members.map((m) => m.alias)) : ROWS;

  return (
    <div className="page narrow">
      <h1>Leaderboard</h1>
      <div className="tabs" role="group" aria-label="Choose a game">
        <button type="button" aria-pressed={game === "weekly"} onClick={() => setGame("weekly")}>Weekly game</button>
        <button type="button" aria-pressed={game === "shootout"} onClick={() => setGame("shootout")}>Penalty shootout</button>
      </div>
      {game === "shootout" ? <ShootoutTable /> : (
        <>
      {submitted && published?.weekId !== GAMEWEEK.id && (
        <p className="banner">Your Gameweek {GAMEWEEK.number} squad is in. It is scored after the round closes.</p>
      )}
      {leagues.length > 0 && (
        <div className="tabs" role="group" aria-label="Choose a table">
          {[{ code: "global", name: "Global" }, ...leagues].map((l) => (
            <button key={l.code} type="button" aria-pressed={(league?.code ?? "global") === l.code} onClick={() => setScope(l.code)}>
              {l.name}
            </button>
          ))}
        </div>
      )}
      <Table rows={rows} />
      <p className="more-links"><Link href="/leagues">Manage your private leagues →</Link></p>
        </>
      )}
    </div>
  );
}
