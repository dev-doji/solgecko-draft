"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { DataNote } from "@/components/ui";
import { duelCall, WINDOW_NAMES } from "@/components/duel";
import type { DuelView, Lobby } from "@/lib/duel";
import type { Window } from "@/lib/shootout";

export default function Duels() {
  const { team } = useStore();
  const router = useRouter();
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [window_, setWindow] = useState<Window>("day");
  const [listed, setListed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLobby(null);
    if (team) duelCall<Lobby>("/api/duel").then(setLobby, (e) => setError(e.message));
  }, [team?.id]);

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const made = await duelCall<DuelView>("/api/duel", { action: "create", window: window_, listed });
      router.push(`/shootout/duel/${made.code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="page shootout">
      <p><Link href="/shootout" className="text-link">← Play the computer</Link></p>
      <h1>Play a <em className="green">friend</em></h1>
      <p className="lede">You each pick ten from the same secret day, without seeing the other’s squad. Send a link, or let any player take your challenge. Free, and not counted on the leaderboard.</p>
      {!team ? <TeamPanel /> : (
        <>
          <div className="filters">
            <label>
              <span>Which part of that day?</span>
              <select value={window_} onChange={(e) => setWindow(e.target.value as Window)}>
                {Object.entries(WINDOW_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
            <label>
              <span>Who can take it?</span>
              <select value={listed ? "anyone" : "link"} onChange={(e) => setListed(e.target.value === "anyone")}>
                <option value="link">Only someone with my link</option>
                <option value="anyone">Any player</option>
              </select>
            </label>
          </div>
          <button type="button" className="btn" disabled={busy} onClick={create}>New challenge ↗</button>
          <p role="alert">{error}</p>

          <h2 className="section">Open challenges</h2>
          {lobby?.open.length ? (
            <ul className="rows">
              {lobby.open.map((c) => (
                <li key={c.code}><b>{c.host}</b><span>{WINDOW_NAMES[c.window]}</span><Link href={`/shootout/duel/${c.code}`} className="text-link">Accept</Link></li>
              ))}
            </ul>
          ) : <p className="note">{lobby ? "Nobody is waiting for an opponent." : "Loading…"}</p>}

          <h2 className="section">Your challenges</h2>
          {lobby?.mine.length ? (
            <ul className="rows">
              {lobby.mine.map((c) => (
                <li key={c.code}>
                  <b>{c.opponent ? `vs ${c.opponent}` : "Waiting for an opponent"}</b>
                  <span>{WINDOW_NAMES[c.window]}</span>
                  <Link href={`/shootout/duel/${c.code}`} className="text-link">{c.done ? "See the match" : "Share"}</Link>
                </li>
              ))}
            </ul>
          ) : <p className="note">{lobby ? "None yet." : "Loading…"}</p>}
        </>
      )}
      <DataNote />
    </div>
  );
}
