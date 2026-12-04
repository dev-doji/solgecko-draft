"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { duelCall, WINDOW_NAMES } from "@/components/duel";
import { ResultPopup } from "@/components/ResultPopup";
import { Scoreboard } from "@/components/Scoreboard";
import { SquadPicker } from "@/components/SquadPicker";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { DataNote } from "@/components/ui";
import type { DuelView } from "@/lib/duel";
import { BUDGET, tally } from "@/lib/shootout";

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function Duel() {
  const { code } = useParams<{ code: string }>();
  const { team } = useStore();
  const [duel, setDuel] = useState<DuelView | null>(null);
  const [taken, setTaken] = useState(0); // kicks revealed on this screen
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => duelCall<DuelView>(`/api/duel?code=${encodeURIComponent(code)}`).then(setDuel, (e) => setError(e.message));
  useEffect(() => {
    setDuel(null);
    setError("");
    setTaken(0);
    if (team) load();
  }, [team?.id, code]);

  // While waiting for the other player, look again every few seconds.
  const waiting = !!duel && !duel.done && !duel.pool.length;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [waiting, code]);

  const send = async (picks: string[]) => {
    setBusy(true);
    setError("");
    try {
      setDuel(await duelCall<DuelView>("/api/duel", { action: "pick", code, picks }));
      window.scrollTo(0, 0);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const share = async () => {
    const link = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: "SolGecko shootout", text: `Take my penalty shootout challenge`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied("Link copied. Send it to your friend.");
      }
    } catch {
      setCopied(`Copy this link: ${link}`);
    }
  };

  const shown = duel?.shots.slice(0, taken) ?? [];
  const finished = !!duel?.done && taken >= duel.shots.length;
  const score = tally(shown);
  const rival = duel?.opponent ?? "Opponent";

  return (
    <div className="page shootout">
      <p><Link href="/shootout/duel" className="text-link">← All challenges</Link></p>
      <h1>Head to <em className="green">head</em></h1>
      <p role="alert">{error}</p>
      {!team ? (
        <>
          <p className="lede">You’ve been challenged to a penalty shootout. Create a team to play; a name is all it takes.</p>
          <TeamPanel />
        </>
      ) : !duel ? (
        !error && <p className="status">Loading the challenge…</p>
      ) : duel.pool.length ? (
        <>
          <p className="lede">
            {duel.role === "visitor" ? <><b>{duel.host}</b> has challenged you. Their ten are hidden. </> : "Your friend will not see your squad until theirs is in. "}
            Pick ten with ${BUDGET}. {WINDOW_NAMES[duel.window]}, on a secret past day.
          </p>
          <SquadPicker key={duel.code} pool={duel.pool} busy={busy} label={duel.role === "host" ? "Lock in my ten ↗" : "Take them on ↗"} onSubmit={send} />
        </>
      ) : !duel.done ? (
        <div className="verdict">
          <h2>{duel.ready ? "Waiting for your opponent" : `${duel.host} is still picking`}</h2>
          {duel.role === "host" && (
            <>
              <p>{duel.listed ? "Any player can accept it, or send the link to a friend." : "Send this link to a friend."} This page updates by itself.</p>
              <button type="button" className="btn" onClick={share}>Send the link ↗</button>
              <p className="note" role="status">{copied}</p>
              <p className="note">Your ten, in order: {duel.picks.join(", ")}</p>
            </>
          )}
        </div>
      ) : (
        <div className="arena">
          <Scoreboard shots={shown} done={finished} opponent={rival} />
          {finished ? (
            <div className="verdict">
              <ResultPopup you={score.you} them={score.them} opponent={rival} />
              <h2>{score.you > score.them ? "You win" : score.you < score.them ? `${rival} wins` : "Draw"}</h2>
              <p>Played on {longDate(duel.date!)}. {WINDOW_NAMES[duel.window]}.</p>
              <Link href="/shootout/duel" className="btn">Another challenge ↗</Link>
            </div>
          ) : (
            <div className="next">
              <p>Both squads are in. Kick {taken + 1}: <b>{duel.shots[taken].you}</b> against {rival}’s secret pick</p>
              <button type="button" className="btn" onClick={() => setTaken(taken + 1)}>Take the kick ↗</button>
            </div>
          )}
        </div>
      )}
      <p className="note">Practice game using past prices. Nothing to win or lose.</p>
      <DataNote />
    </div>
  );
}
