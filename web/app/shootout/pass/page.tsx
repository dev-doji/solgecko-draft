"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/components/store";
import { TeamPanel } from "@/components/Team";
import { payFor } from "@/components/wallet";
import { FREE_PER_DAY, PRODUCTS, type Product } from "@/lib/shootout";

const SAVED = "solgecko-purchase"; // a sent payment that still needs confirming
const PERKS: Record<Product, string[]> = {
  pack: [`${PRODUCTS.pack.matches} extra matches`, "Used after your free ones"],
  pass: ["Unlimited matches for 30 days", "The Pro opponent"],
};

export default function Pass() {
  const { team } = useStore();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  useEffect(() => setWaiting(localStorage.getItem(SAVED)), []);

  /** Records a payment, waiting for the network to confirm it. Never sends a second payment. */
  const confirm = async (signature: string) => {
    let error = "";
    for (let attempt = 0; attempt < 15; attempt++) {
      const res = await fetch("/api/shootout/buy", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signature }),
      });
      const next = await res.json();
      if (res.ok || res.status === 409) {
        localStorage.removeItem(SAVED);
        setWaiting(null);
        return setStatus(res.ok ? `${PRODUCTS[next.product as Product].name} added. Enjoy.` : next.error);
      }
      error = next.error;
      if (res.status !== 404) break;
      setStatus("Payment sent. Waiting for confirmation…");
      await new Promise((r) => setTimeout(r, 2000));
    }
    setStatus(`${error} Your payment is saved; use “Check my payment” to try again.`);
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      setStatus((e as Error).message || "Payment was cancelled.");
    }
    setBusy(false);
  };

  const buy = (product: Product) =>
    run(async () => {
      const res = await fetch(`/api/shootout/buy?product=${product}`, { cache: "no-store" });
      const info = await res.json();
      if (!res.ok) throw new Error(info.error);
      const signature = await payFor(team!.wallet!, info);
      localStorage.setItem(SAVED, signature);
      setWaiting(signature);
      await confirm(signature);
    });

  return (
    <div className="page shootout">
      <h1>More <em className="purple swoosh">matches</em></h1>
      <p className="lede">Everyone gets {FREE_PER_DAY} free matches a day. Buy more play with devnet SOL, which is test money with no cash value.</p>
      <ul className="plans">
        {(Object.keys(PRODUCTS) as Product[]).map((p) => (
          <li key={p}>
            <h2>{PRODUCTS[p].name}</h2>
            <p><b className="money">{PRODUCTS[p].lamports / 1e9} devnet SOL</b></p>
            <ul>{PERKS[p].map((perk) => <li key={perk}>{perk}</li>)}</ul>
            <button type="button" className="btn" disabled={busy || !team?.wallet || !!waiting} onClick={() => buy(p)}>Buy ↗</button>
          </li>
        ))}
      </ul>
      {waiting && <button type="button" className="btn ghost" disabled={busy} onClick={() => run(() => confirm(waiting))}>Check my payment</button>}
      <p role="status">{status}</p>
      {!team?.wallet && (
        <>
          <p>{team ? "Connect a wallet to buy." : "Create a team and connect a wallet to buy."}</p>
          <TeamPanel />
        </>
      )}
      <p className="note">Set your wallet to devnet. Purchases buy play only, never cash winnings.</p>
      <Link href="/shootout" className="text-link">Back to the shootout</Link>
    </div>
  );
}
