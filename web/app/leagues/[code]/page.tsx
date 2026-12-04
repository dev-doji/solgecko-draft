"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { explorer, sol } from "@/components/leagues";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { payStake, reclaimStake } from "@/components/wallet";
import { GAMEWEEK } from "@/lib/data";
import type { League } from "@/lib/service";

export default function LeaguePage() {
  const { code } = useParams<{ code: string }>();
  const { team, leagues, send, notify, locked, now } = useStore();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const l = leagues.find((x) => x.code === code);

  const copy = async () => {
    const link = `${window.location.origin}/leagues?join=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      notify("Invite link copied.");
    } catch {
      setStatus(`Copy this link: ${link}`);
    }
  };

  /** Records a payment, waiting for the network to confirm it. Never sends a second payment. */
  const confirm = async (signature: string) => {
    let error = "";
    for (let attempt = 0; attempt < 15; attempt++) {
      error = await send("POST", "/api/stake", { code, signature });
      if (!error) {
        localStorage.removeItem(`stake:${code}`);
        setStatus("");
        return notify("Stake confirmed. Good luck.");
      }
      if (!error.includes("not found")) break;
      setStatus("Payment sent. Waiting for confirmation…");
      await new Promise((r) => setTimeout(r, 2000));
    }
    setStatus(`${error} Your payment ${signature} is saved; press the stake button to check it again.`);
  };

  const pay = async (league: League) => {
    setBusy(true);
    try {
      let signature = localStorage.getItem(`stake:${code}`);
      if (!signature) {
        signature = await payStake(code, team!.wallet!);
        localStorage.setItem(`stake:${code}`, signature);
      }
      await confirm(signature);
    } catch (e) {
      setStatus((e as Error).message || "Payment was cancelled.");
    }
    setBusy(false);
  };

  const refundFrom = Date.parse(GAMEWEEK.close) + 3 * 86_400_000;
  const reclaim = async () => {
    try {
      await reclaimStake(code, team!.wallet!);
      setStatus("Refund sent to your wallet.");
    } catch (e) {
      setStatus((e as Error).message || "Refund was cancelled.");
    }
  };

  return (
    <div className="page narrow">
      <Link href="/leagues" className="text-link">← All leagues</Link>
      {!l ? (
        <>
          <p className="status">
            {team ? "You are not a member of this league." : "Sign in to see this league."}{" "}
            <Link href={`/leagues?join=${code}`}>Join with code {code} →</Link>
          </p>
          <TeamPanel />
        </>
      ) : (
        <>
          <div className="league-head">
            <div>
              <h1>{l.name}</h1>
              <p className="note">
                Code {l.code} · {l.host ? "You host" : "Member"} ·{" "}
                {l.stake ? `${sol(l.stake)} devnet stake · Pot ${sol(l.stake * l.members.filter((m) => m.paid).length)}` : "Free"}
              </p>
            </div>
            <button type="button" className="btn ghost" onClick={copy}>Copy invite link</button>
          </div>
          <p className="toast" role="status">{status}</p>

          <ul className="table">
            {l.members.map((m) => (
              <li key={m.alias} className="member">
                <span className="grow">{m.alias}</span>
                {l.stake > 0 && <span>{m.paid ? "✓ Staked" : "Not staked"}</span>}
                <span>{m.entered ? "✓ Squad in" : "No squad yet"}</span>
              </li>
            ))}
          </ul>

          {l.stake > 0 && !l.paid && !locked && l.weekId === GAMEWEEK.id && (
            team?.wallet
              ? <button type="button" className="btn" disabled={busy} onClick={() => pay(l)}>{busy ? "Working…" : `Stake ${sol(l.stake)}`}</button>
              : <TeamPanel />
          )}
          {l.stake > 0 && l.paid && !l.payout && l.weekId === GAMEWEEK.id && now !== null && now > refundFrom && (
            <button type="button" className="btn ghost" onClick={reclaim}>Reclaim my stake</button>
          )}
          {l.stakeTx && <a className="text-link" href={explorer(l.stakeTx)} target="_blank" rel="noreferrer">Your stake on Solana ↗</a>}
          {l.payout && <a className="text-link" href={explorer(l.payout)} target="_blank" rel="noreferrer">Pot payout on Solana ↗</a>}

          {l.stake > 0 && (
            <p className="lede">
              This league covers one Gameweek. Devnet test SOL is held by an escrow program on Solana, not by us. After
              scoring, the app tells the program who won; it can only pay wallets that staked here, and must pay out the
              whole pot. Most points wins, then the higher average price change; a full tie splits it, and a stake without a saved squad is returned. If no payout happens within three days
              of the closing prices, you can reclaim your stake yourself. The program is unaudited.
            </p>
          )}
          <p className="more-links"><Link href="/draft">Draft your squad →</Link> · <Link href="/leaderboard">Leaderboard →</Link></p>
        </>
      )}
    </div>
  );
}
