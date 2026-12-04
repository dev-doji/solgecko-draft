"use client";
import { useState } from "react";
import { useStore } from "./store";
import { walletLogin } from "./wallet";

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** Create a team, connect a wallet, or sign out. */
export function TeamPanel() {
  const { team, send } = useStore();
  const [alias, setAlias] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<string>) => {
    setBusy(true);
    setError(await task());
    setBusy(false);
  };

  return (
    <div className="actions">
      {team ? (
        <>
          <p>Playing as <b>{team.alias}</b></p>
          {team.wallet ? (
            <p className="note">Wallet {short(team.wallet)} connected. Use it to sign in on any device.</p>
          ) : (
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => run(() => walletLogin(send))}>Connect wallet</button>
              <p className="note">Needed for staked leagues, and to get back into this team on another device.</p>
            </>
          )}
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => {
              if (team.wallet || window.confirm("Without a connected wallet you cannot get this team back. Sign out?")) {
                run(() => send("DELETE", "/api/session"));
              }
            }}
          >
            Sign out
          </button>
        </>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(() => send("POST", "/api/team", { alias }));
            }}
          >
            <label><span>Team name (public)</span><input value={alias} minLength={2} maxLength={30} required onChange={(e) => setAlias(e.target.value)} /></label>
            <button className="btn" disabled={busy}>Create team</button>
          </form>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => run(() => walletLogin(send))}>
            Sign in with wallet
          </button>
        </>
      )}
      <p role="alert">{error}</p>
    </div>
  );
}
