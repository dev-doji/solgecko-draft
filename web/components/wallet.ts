// Talks to the browser wallet (Phantom, Solflare, Backpack). The app never sees a private key.
"use client";

type Key = { toString(): string };
type Provider = {
  publicKey?: Key | null;
  connect(): Promise<unknown>;
  signMessage(message: Uint8Array, display?: string): Promise<{ signature: Uint8Array } | Uint8Array>;
  signAndSendTransaction(tx: unknown): Promise<{ signature: string }>;
};

type Win = Window & {
  phantom?: { solana?: Provider };
  solflare?: Provider;
  backpack?: Provider;
  solana?: Provider;
};

async function connect() {
  const w = window as Win;
  const provider = w.phantom?.solana ?? w.solflare ?? w.backpack ?? w.solana;
  if (!provider) throw new Error("No Solana wallet found. Install Phantom or Solflare, or open this page in your wallet's browser.");
  await provider.connect();
  const address = provider.publicKey?.toString();
  if (!address) throw new Error("The wallet did not share an address.");
  return { provider, address };
}

type Send = (method: string, url: string, data?: unknown) => Promise<string>;

/** Signs a one-time message. No transaction and no fee. */
export async function walletLogin(send: Send): Promise<string> {
  try {
    const { provider, address } = await connect();
    const res = await fetch("/api/wallet/challenge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet: address }),
    });
    const { message, error } = await res.json();
    if (!res.ok) return error;
    const signed = await provider.signMessage(new TextEncoder().encode(message), "utf8");
    const bytes = signed instanceof Uint8Array ? signed : signed.signature;
    return send("POST", "/api/wallet/verify", { wallet: address, signature: btoa(String.fromCharCode(...bytes)) });
  } catch (e) {
    return (e as Error).message || "Wallet request was cancelled.";
  }
}

/** Builds a transaction from the instructions and asks the team's wallet to send it. */
async function sendFromWallet(
  teamWallet: string,
  latest: { blockhash: string; lastValidBlockHeight: number },
  build: (from: import("@solana/web3.js").PublicKey) => Promise<import("@solana/web3.js").TransactionInstruction[]>,
) {
  const { provider, address } = await connect();
  if (address !== teamWallet) throw new Error(`Switch your wallet to ${teamWallet.slice(0, 4)}…${teamWallet.slice(-4)}.`);
  const { PublicKey, Transaction } = await import("@solana/web3.js");
  const from = new PublicKey(address);
  const tx = new Transaction({ feePayer: from, ...latest }).add(...(await build(from)));
  return (await provider.signAndSendTransaction(tx)).signature;
}

/** Stakes into the escrow program. The host's first stake also opens the league on chain. */
export async function payStake(code: string, teamWallet: string): Promise<string> {
  const res = await fetch(`/api/stake?code=${encodeURIComponent(code)}`, { cache: "no-store" });
  const info = await res.json();
  if (!res.ok) throw new Error(info.error);
  const { createIx, joinIx } = await import("@/lib/escrow-program");
  const latest = { blockhash: info.blockhash, lastValidBlockHeight: info.lastValidBlockHeight };
  return sendFromWallet(teamWallet, latest, async (from) =>
    info.create ? [createIx(from, code, info.terms), joinIx(from, code)] : [joinIx(from, code)]);
}

/** Takes your own stake back when no payout happened in time. */
export async function reclaimStake(code: string, teamWallet: string): Promise<string> {
  const { Connection } = await import("@solana/web3.js");
  const latest = await new Connection("https://api.devnet.solana.com", "confirmed").getLatestBlockhash();
  const { refundIx } = await import("@/lib/escrow-program");
  return sendFromWallet(teamWallet, latest, async (from) => [refundIx(from, code)]);
}

/** Sends test SOL for a match pack or season pass. */
export async function payFor(teamWallet: string, info: { to: string; lamports: number; blockhash: string; lastValidBlockHeight: number }) {
  const { PublicKey, SystemProgram } = await import("@solana/web3.js");
  return sendFromWallet(teamWallet, { blockhash: info.blockhash, lastValidBlockHeight: info.lastValidBlockHeight }, async (from) =>
    [SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(info.to), lamports: info.lamports })]);
}
