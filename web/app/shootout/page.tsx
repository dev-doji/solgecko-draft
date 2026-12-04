"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GoalNet } from "@/components/GoalNet";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { Change, DataNote, Shirt } from "@/components/ui";
import type { status as Status, View } from "@/lib/arcade";
import { STOCK } from "@/lib/data";
import { ASSET_NAMES, BUDGET, FREE_PER_DAY, KICKS, tally, type Asset, type Level, type Window } from "@/lib/shootout";

type State = Awaited<ReturnType<typeof Status>>;

const PAGE = 8;
const WINDOW_NAMES: Record<Window, string> = {
  day: "Whole session (14:00–21:00 UTC)",
  open: "Opening hour (14:00 UTC)",
  mid: "Midday hour (17:00 UTC)",
  close: "Last hour (20:00 UTC)",
};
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
  const [picks, setPicks] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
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

  const fresh = (asset: Asset, window: Window) =>
    run(async () => {
      setPicks([]);
      setQuery("");
      setPage(0);
      await act({ action: "deal", asset, window });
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
  const stock = Object.fromEntries(match.pool.map((s) => [s.ticker, s]));
  const spent = picks.reduce((n, t) => n + (stock[t]?.cost ?? 0), 0);
  const affordable = (t: string) => {
    const cheapest = match.pool.filter((s) => s.ticker !== t && !picks.includes(s.ticker)).map((s) => s.cost).sort((a, b) => a - b);
    const rest = cheapest.slice(0, KICKS - picks.length - 1).reduce((a, b) => a + b, 0);
    return picks.length < KICKS && spent + stock[t].cost + rest <= BUDGET;
  };
  const toggle = (t: string) => setPicks((p) => (p.includes(t) ? p.filter((x) => x !== t) : affordable(t) ? [...p, t] : p));
  const nameOf = (s: View["pool"][number]) => s.name ?? STOCK[s.ticker]?.name ?? "";
  const thing = match.asset === "stocks" ? "stock" : match.asset === "memes" ? "coin" : "token";
  const needle = query.trim().toLowerCase();
  const pool = match.pool
    .filter((s) => !needle || `${s.ticker} ${nameOf(s)}`.toLowerCase().includes(needle))
    .sort((a, b) => b.form - a.form);
  const pages = Math.max(1, Math.ceil(pool.length / PAGE));
  const score = tally(match.shots);
  const last = match.shots.at(-1);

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
      <p role="alert">{error}</p>

      {started ? (
        <div className="arena">
          <p className="scoreline" role="status">You <b>{score.you}</b> – <b>{score.them}</b> {match.level === "pro" ? "Pro" : "Easy"} computer</p>
          <ol className="dots" aria-label="Kicks taken">
            {Array.from({ length: Math.max(KICKS, match.done ? match.shots.length : match.shots.length + 1) }, (_, i) => {
              const s = match.shots[i];
              const mark = !s ? "todo" : s.winner ?? "miss";
              const word = { todo: "to come", miss: "no goal", you: "your goal", them: "computer goal" }[mark];
              return <li key={i} className={mark}><span className="sr">Kick {i + 1}: {word}</span>{mark === "you" ? "✓" : mark === "them" ? "✕" : i + 1}</li>;
            })}
          </ol>
          {last && (
            <div key={match.shots.length} className={`reveal ${last.winner ?? "level"}`} aria-live="polite">
              {last.winner && <GoalNet />}
              <p><b>{last.winner === "you" ? "Goal! You score" : last.winner === "them" ? "Computer scores" : "Level, no goal"}</b></p>
              <div>
                <span><small>Your {thing}</small><b>{last.you}</b><Change pct={last.yours} /></span>
                <i aria-hidden="true">vs</i>
                <span><small>Computer</small><b>{last.them}</b><Change pct={last.theirs} /></span>
              </div>
            </div>
          )}
          {match.done ? (
            <div className="verdict">
              <h2>{score.you > score.them ? "You win" : score.you < score.them ? "Computer wins" : "Draw"}</h2>
              <p>Played on {longDate(match.date!)}. {WINDOW_NAMES[match.window]}.</p>
              {canStart ? (
                <button type="button" className="btn" disabled={busy} onClick={() => fresh(match.asset, match.window)}>New match ↗</button>
              ) : (
                <p>That was your last match for today. <Link href="/shootout/pass">Get more matches</Link></p>
              )}
            </div>
          ) : (
            <div className="next">
              <p>Kick {match.shots.length + 1}{match.shots.length >= KICKS ? " (sudden death)" : ""}: <b>{match.next}</b> against a secret {thing}</p>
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
          <p className="lede">A past day has been picked and kept secret. Pick {KICKS} {thing}s with ${BUDGET}. On each kick, the {thing} that did better that day scores.</p>
          <div className="filters">
            <label>
              <span>Play with</span>
              <select value={match.asset} disabled={busy} onChange={(e) => fresh(e.target.value as Asset, match.window)}>
                {Object.entries(ASSET_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
            <label>
              <span>Which part of that day?</span>
              <select value={match.window} disabled={busy} onChange={(e) => fresh(match.asset, e.target.value as Window)}>
                {Object.entries(WINDOW_NAMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
            <label>
              <span>Opponent</span>
              <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                <option value="easy">Easy: picks at random</option>
                <option value="pro" disabled={!state.passUntil}>Pro: gets tips{state.passUntil ? "" : " (season pass)"}</option>
              </select>
            </label>
          </div>
          {level === "pro" && <p className="note">Fair warning: Pro is told some {thing}s that did well that day, and picks up to three of them.</p>}
          <ol className="takers" aria-label="Your kick takers, in order">
            {Array.from({ length: KICKS }, (_, i) => (
              <li key={i}>
                {picks[i] ? (
                  <button type="button" aria-label={`Remove ${picks[i]} from kick ${i + 1}`} onClick={() => toggle(picks[i])}>
                    <Shirt text={String(i + 1)} /><b>{picks[i]}</b>
                  </button>
                ) : (
                  <span><Shirt text={String(i + 1)} className="ghost" /><small>Pick</small></span>
                )}
              </li>
            ))}
          </ol>
          <div className="go">
            <b className="money">${BUDGET - spent} left</b>
            <button type="button" className="btn" disabled={busy || picks.length !== KICKS}
              onClick={() => run(() => act({ action: "start", id: match.id, picks, level }))}>
              {picks.length === KICKS ? "Start the shootout ↗" : `Choose ${KICKS - picks.length} more`}
            </button>
          </div>
          <div className="filters">
            <label>
              <span>Search name or ticker</span>
              <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
            </label>
          </div>
          <p className="note">The % is how each {thing} did over the 5 days <em>before</em> the secret day. The $ is what it costs from your budget.</p>
          <ul className="choices">
            {pool.slice(page * PAGE, (page + 1) * PAGE).map((s) => (
              <li key={s.ticker}>
                <button type="button" aria-pressed={picks.includes(s.ticker)} disabled={!picks.includes(s.ticker) && !affordable(s.ticker)} onClick={() => toggle(s.ticker)}>
                  <span><b>{s.ticker}</b><small>{nameOf(s)}</small></span>
                  <Change pct={s.form} />
                  <b className="money">${s.cost}</b>
                </button>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="pager" aria-label="Stock pages">
              <button type="button" className="round" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
              <span>Page {page + 1} of {pages}</span>
              <button type="button" className="round" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>→</button>
            </nav>
          )}
          {!pool.length && <p className="status">Nothing matches that search.</p>}
        </>
      )}

      <h2 className="section">Your matches</h2>
      <p className="note">{state.record.won} won, {state.record.lost} lost, {state.record.drawn} drawn.</p>
      {state.history.length ? (
        <ul className="rows">
          {state.history.map((m) => (
            <li key={m.id}>
              <b>{m.you > m.them ? "Won" : m.you < m.them ? "Lost" : "Drew"} {m.you}–{m.them}</b>
              <span>{ASSET_NAMES[m.asset]} · {m.level === "pro" ? "Pro" : "Easy"} · {shortDate(m.date)} · {WINDOW_NAMES[m.window]}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">No finished matches yet.</p>
      )}
      <p className="note">Practice game using past prices. Nothing to win or lose.{match.asset === "memes" ? " Meme coins swing hard; this is not a suggestion to buy any." : ""}</p>
      <DataNote />
    </div>
  );
}
