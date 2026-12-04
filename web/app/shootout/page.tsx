"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ResultPopup } from "@/components/ResultPopup";
import { Scoreboard } from "@/components/Scoreboard";
import { SquadPicker } from "@/components/SquadPicker";
import { WINDOW_NAMES } from "@/components/duel";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { DataNote } from "@/components/ui";
import type { status as Status, View } from "@/lib/arcade";
import { BUDGET, FREE_PER_DAY, KICKS, LEVELS, TAKERS, tally, type Level, type Window } from "@/lib/shootout";

type State = Awaited<ReturnType<typeof Status>>;

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

async function call(data?: unknown) {
  const res = await fetch("/api/shootout", data === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
  });
  const next = await res.json();
  if (!res.ok) throw new Error(next.error ?? "Request failed.");
  return next;
}

export default function Shootout() {
  const { team } = useStore();
  const [state, setState] = useState<State | null>(null);
  const [match, setMatch] = useState<View | null>(null);
  const [level, setLevel] = useState<Level>("easy");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const act = async (data: Record<string, unknown>) => {
    const next = await call(data);
    setMatch(next.match);
    setState(next.status);
  };

  const fresh = (window: Window) =>
    run(async () => {
      await act({ action: "deal", window });
    });

  useEffect(() => {
    setState(null);
    setMatch(null);
    if (!team) return;
    run(async () => {
      const now: State = await call();
      setState(now);
      if (now.unfinished) setMatch(now.unfinished);
      else await act({ action: "deal", window: "day" });
    });
  }, [team?.id]);

  if (!team) {
    return (
      <div className="page shootout">
        <h1>Penalty <em className="green">Shootout</em></h1>
        <p className="lede">Create a team to play. A name is all it takes, and you get {FREE_PER_DAY} free matches a day.</p>
        <TeamPanel />
      </div>
    );
  }
  if (!state || !match) {
    return <div className="page shootout"><h1>Penalty Shootout</h1><p className="status" role="alert">{error || "Setting up the match…"}</p></div>;
  }

  const left = state.freeLeft + state.packLeft;
  const canStart = !!state.passUntil || left > 0;

  const started = !match.pool.length;
  const score = tally(match.shots);

  return (
    <div className="page shootout">
      <h1>Penalty <em className="green">Shootout</em></h1>
      <div className="usage" role="status">
        {state.passUntil ? (
          <p><b>Season pass:</b> unlimited matches</p>
        ) : (
          <>
            <p><b>{state.freeLeft} of {FREE_PER_DAY}</b> free matches left today</p>
            <meter min={0} max={FREE_PER_DAY} value={state.freeLeft} aria-label="Free matches left today" />
            {state.packTotal > 0 && (
              <p>{state.packLeft ? <><b>{state.packLeft}</b> pack matches left</> : <b>Your match packs are used up</b>}</p>
            )}
            {!canStart && <p className="out">You have no matches left.</p>}
          </>
        )}
        <p className="links">
          <Link href="/shootout/pass">{canStart ? "Get more matches" : "Buy more matches"}</Link>
          <Link href="/leaderboard?game=shootout">Shootout leaderboard</Link>
        </p>
      </div>
      <p><Link href="/shootout/duel" className="btn ghost">Play a friend instead ↗</Link></p>
      <p role="alert">{error}</p>

      {started ? (
        <div className="arena">
          <Scoreboard shots={match.shots} done={match.done} opponent={`${LEVELS[match.level!].name} computer`} />
          {match.done ? (
            <div className="verdict">
              <ResultPopup key={match.id} you={score.you} them={score.them} onAgain={canStart ? () => fresh(match.window) : undefined} />
              <h2>{score.you > score.them ? "You win" : score.you < score.them ? "Computer wins" : "Draw"}</h2>
              <p>Played on {longDate(match.date!)}. {WINDOW_NAMES[match.window]}.</p>
              {canStart ? (
                <button type="button" className="btn" disabled={busy} onClick={() => fresh(match.window)}>New match ↗</button>
              ) : (
                <p>That was your last match for today. <Link href="/shootout/pass">Get more matches</Link></p>
              )}
            </div>
          ) : (
            <div className="next">
              <p>Kick {match.shots.length + 1}{match.shots.length >= KICKS ? " (sudden death)" : ""}: <b>{match.next}</b> against a secret pick</p>
              <button type="button" className="btn" disabled={busy} onClick={() => run(() => act({ action: "kick", id: match.id }))}>Take the kick ↗</button>
            </div>
          )}
        </div>
      ) : !canStart ? (
        <div className="verdict">
          <h2>You&apos;re out of matches</h2>
          <p>Buy a match pack or a season pass to keep playing, or come back after 00:00 UTC for {FREE_PER_DAY} more free ones.</p>
          <Link href="/shootout/pass" className="btn">Buy more matches ↗</Link>
        </div>
      ) : (
        <>
          <p className="lede">A past day has been picked and kept secret. Pick {TAKERS} with ${BUDGET}, mixing any asset types. On each kick, the one that did better that day scores. Your first {KICKS} take the kicks; the other {KICKS} wait for sudden death.</p>
          <div className="filters">
            <label>
              <span>Which part of that day?</span>
              <select value={match.window} disabled={busy} onChange={(e) => fresh(e.target.value as Window)}>
                {Object.entries(WINDOW_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
            <label>
              <span>Difficulty</span>
              <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                {Object.entries(LEVELS).map(([value, l]) => (
                  <option key={value} value={value} disabled={l.pass && !state.passUntil}>
                    {l.name}: {l.tips ? `${l.tips} tipped picks` : "picks at random"}{l.pass && !state.passUntil ? " (season pass)" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {LEVELS[level].tips > 0 && <p className="note">Fair warning: {LEVELS[level].name} is told some assets that did well that day, and puts up to {LEVELS[level].tips} of them in its first five.</p>}
          <SquadPicker key={match.id} pool={match.pool} busy={busy} label="Start the shootout ↗"
            onSubmit={(picks) => run(() => act({ action: "start", id: match.id, picks, level }))} />
        </>
      )}

      <h2 className="section">Your matches</h2>
      <p className="note">{state.record.won} won, {state.record.lost} lost, {state.record.drawn} drawn.</p>
      {state.history.length ? (
        <ul className="rows">
          {state.history.map((m) => (
            <li key={m.id}>
              <b>{m.you > m.them ? "Won" : m.you < m.them ? "Lost" : "Drew"} {m.you}–{m.them}</b>
              <span>{LEVELS[m.level].name} · {shortDate(m.date)} · {WINDOW_NAMES[m.window]}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">No finished matches yet.</p>
      )}
      <p className="note">Practice game using past prices. Nothing to win or lose. Meme coins swing hard; this is not a suggestion to buy any.</p>
      <DataNote />
    </div>
  );
}
