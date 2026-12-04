// Server-side only. Devnet only: every entry point checks the cluster before using the escrow key.
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeLeague, entryPda, leaguePda, PROGRAM_ID } from "./escrow-program.ts";
import type { OnChainStake } from "./stake-rules.ts";

const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const connection = new Connection(process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com", "confirmed");

export async function assertDevnet() {
  if ((await connection.getGenesisHash()) !== DEVNET_GENESIS) throw new Error("SOLANA_RPC_URL is not devnet. Refusing.");
}

/**
 * A devnet keypair. Hosted: the JSON byte array in the named secret. Locally: a file in .keys,
 * created on first use and kept out of Git.
 */
function key(variable: string, name: string): Keypair {
  const secret = process.env[variable];
  if (secret) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
  // A hosted server must never invent a new key: stakes and payments would point at an address nobody holds.
  if (process.env.HOSTED === "1") throw new Error(variable + " is not set.");
  const dir = join(process.cwd(), ".keys");
  const file = join(dir, name);
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(Array.from(Keypair.generate().secretKey)), { flag: "wx" });
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

/**
 * The scoring authority: it tells the escrow program who won, and can only pay that league's stakers.
 * (It also still holds stakes made before the program existed.)
 */
export const escrow = () => key("ESCROW_SECRET_KEY", "escrow.json");

/** Where devnet purchases go. */
export const treasury = () => key("TREASURY_SECRET_KEY", "treasury.json");

/** Who paid, and how much the treasury gained, in one confirmed transaction. */
export async function fetchPayment(signature: string) {
  await assertDevnet();
  const tx = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  if (!tx?.meta) return null;
  const keys = tx.transaction.message.getAccountKeys().staticAccountKeys;
  const at = keys.findIndex((k) => k.equals(treasury().publicKey));
  return {
    ok: !tx.meta.err,
    from: keys[0].toBase58(), // the fee payer, who signed
    received: at < 0 ? 0 : tx.meta.postBalances[at] - tx.meta.preBalances[at],
  };
}

export async function readLeague(code: string) {
  await assertDevnet();
  const account = await connection.getAccountInfo(leaguePda(code), "confirmed");
  return account && account.owner.equals(PROGRAM_ID) ? decodeLeague(account.data) : null;
}

export async function fetchStake(code: string, wallet: string, signature: string): Promise<OnChainStake> {
  const entry = entryPda(leaguePda(code), new PublicKey(wallet));
  const league = await readLeague(code);
  const account = await connection.getAccountInfo(entry, "confirmed");
  const tx = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  const touched = tx?.transaction.message.getAccountKeys().staticAccountKeys.some((k) => k.equals(entry));
  return { league, joined: !!account?.owner.equals(PROGRAM_ID), signatureOk: !!touched && !tx!.meta?.err };
}
