import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import bs58 from "bs58";
import { MEMO_PROGRAM_ID } from "../lib/receipt.ts";
import { has, read, write } from "./files.ts";

export const connection = new Connection(process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com", "confirmed");
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

/** Devnet-only fee payer, created on first use and kept out of Git. */
export function signer(): Keypair {
  const file = ".keys/devnet.json";
  if (has(file)) return Keypair.fromSecretKey(Uint8Array.from(read<number[]>(file)));
  const kp = Keypair.generate();
  write(file, Array.from(kp.secretKey));
  return kp;
}

async function assertDevnet() {
  if ((await connection.getGenesisHash()) !== DEVNET_GENESIS) throw new Error("SOLANA_RPC_URL is not devnet. Refusing to sign.");
}

export async function fund(kp: Keypair) {
  await assertDevnet();
  if ((await connection.getBalance(kp.publicKey)) >= 0.01 * LAMPORTS_PER_SOL) return;
  try {
    const sig = await connection.requestAirdrop(kp.publicKey, LAMPORTS_PER_SOL / 2);
    await connection.confirmTransaction({ signature: sig, ...(await connection.getLatestBlockhash()) });
  } catch (e) {
    throw new Error(`Devnet airdrop failed. Fund ${kp.publicKey.toBase58()} at https://faucet.solana.com and rerun. (${(e as Error).message})`);
  }
}

type Pending = { memo: string; signature: string; raw: string; lastValidBlockHeight: number };

/**
 * Publishes a memo once. The signed bytes are saved before broadcast, so a restart
 * reconciles the same signature and does not send a second receipt.
 */
export async function publishMemo(memo: string, pendingFile: string): Promise<string> {
  await assertDevnet();
  let pending = has(pendingFile) ? read<Pending>(pendingFile) : null;
  if (pending && pending.memo !== memo) throw new Error(`${pendingFile} holds a different commitment for this week.`);

  if (pending) {
    const status = (await connection.getSignatureStatus(pending.signature, { searchTransactionHistory: true })).value;
    if (status?.err) throw new Error(`Receipt transaction failed: ${JSON.stringify(status.err)}`);
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return pending.signature;
    if ((await connection.getBlockHeight()) > pending.lastValidBlockHeight) pending = null; // expired, safe to re-sign
  }

  if (!pending) {
    const kp = signer();
    await fund(kp);
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
    const tx = new Transaction({ feePayer: kp.publicKey, blockhash, lastValidBlockHeight }).add(
      new TransactionInstruction({
        programId: new PublicKey(MEMO_PROGRAM_ID),
        keys: [{ pubkey: kp.publicKey, isSigner: true, isWritable: false }],
        data: Buffer.from(memo, "utf8"),
      }),
    );
    tx.sign(kp);
    pending = { memo, signature: bs58.encode(tx.signature!), raw: tx.serialize().toString("base64"), lastValidBlockHeight };
    write(pendingFile, pending);
  }

  await connection.sendRawTransaction(Buffer.from(pending.raw, "base64"));
  const result = await connection.confirmTransaction({
    signature: pending.signature,
    blockhash: (await connection.getLatestBlockhash()).blockhash,
    lastValidBlockHeight: pending.lastValidBlockHeight,
  });
  if (result.value.err) throw new Error(`Receipt transaction failed: ${JSON.stringify(result.value.err)}`);
  return pending.signature;
}

/** True when the confirmed transaction was signed by `signerKey` and carries exactly this memo. */
export async function memoOnChain(signature: string, memo: string, signerKey: string): Promise<boolean> {
  const tx = await connection.getParsedTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  if (!tx || tx.meta?.err) return false;
  const signed = tx.transaction.message.accountKeys.some((k) => k.signer && k.pubkey.toBase58() === signerKey);
  return signed && tx.transaction.message.instructions.some(
    (i) => i.programId.toBase58() === MEMO_PROGRAM_ID && "parsed" in i && i.parsed === memo,
  );
}
