"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { sol } from "@/components/leagues";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { STAKE_OPTIONS } from "@/lib/stake-rules";

export default function Leagues() {
  const { team, leagues, send, notify, locked } = useStore();
  const router = useRouter();
  const [name, setName] = useState("");
  const [stake, setStake] = useState("0");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get("join") ?? "");
  }, []);

  /** On success, say so and open the league that was just created or joined. */
  const submit = async (e: React.FormEvent, url: string, data: unknown, done: string) => {
    e.preventDefault();
    setBusy(true);
    setError(await send("POST", url, data, (next) => {
      notify(done);
      router.push(`/leagues/${next.created ?? next.joined}`);
    }));
    setBusy(false);
  };

  return (
    <div className="page narrow">
      <h1>Leagues</h1>
      <p className="lede">Private, invite-only tables. Play for pride, or stake devnet SOL in an on-chain escrow and the best squad takes the pot.</p>
      <TeamPanel />
      {!team && code && <p className="status">Create your team or sign in to join with code {code}.</p>}

      {team && (
        <>
          <h2 className="section">My leagues</h2>
          {leagues.length === 0 && <p className="status">You are not in a league yet. Create one or join with a code.</p>}
          <ul className="leagues">
            {leagues.map((l) => (
              <li key={l.code}>
                <Link href={`/leagues/${l.code}`} className="league-link">
                  <span className="grow">
                    <b>{l.name}</b>
                    <small>
                      {l.stake ? `${sol(l.stake)} stake` : "Free"} · {l.members.length} member{l.members.length === 1 ? "" : "s"} · Code {l.code}
                    </small>
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>

          <p role="alert" className="status">{error}</p>
          <div className="two">
            <form onSubmit={(e) => submit(e, "/api/leagues", { name, stake: Number(stake) },
              Number(stake) ? "League created. Pay your stake, then invite friends." : "League created. Invite your friends.")}>
              <h2>Start a league</h2>
              <label><span>New league name</span><input value={name} maxLength={40} required onChange={(e) => setName(e.target.value)} /></label>
              <label>
                <span>Stake per manager</span>
                <select value={stake} onChange={(e) => setStake(e.target.value)}>
                  {STAKE_OPTIONS.map((v) => (
                    <option key={v} value={v} disabled={v > 0 && (!team.wallet || locked)}>{v ? `${v} SOL (devnet)` : "Free"}</option>
                  ))}
                </select>
              </label>
              <button className="btn" disabled={busy}>{busy ? "Working…" : "Create league"}</button>
            </form>
            <form onSubmit={(e) => submit(e, "/api/leagues/join", { code }, "You joined the league.")}>
              <h2>Join a league</h2>
              <label><span>Invite code</span><input value={code} maxLength={12} required onChange={(e) => setCode(e.target.value)} /></label>
              <button className="btn ghost" disabled={busy}>Join league</button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
