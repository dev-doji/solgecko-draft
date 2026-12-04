// Exercises the deployed escrow program on devnet with throwaway wallets.
// The fee payer lends them test SOL and gets most of it back.
import { Keypair, sendAndConfirmTransaction, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { createIx, decodeLeague, joinIx, leaguePda, refundIx, settleIx } from "../lib/escrow-program.ts";
import { connection, signer } from "./solana.ts";

const bank = signer();
const [host, guest, authority, stranger] = [0, 1, 2, 3].map(() => Keypair.generate());
const stake = 10_000_000;
const send = (ixs: TransactionInstruction[], signers: Keypair[]) =>
  sendAndConfirmTransaction(connection, new Transaction().add(...ixs), signers, { commitment: "confirmed" });
const fund = (to: Keypair, lamports: number) =>
  SystemProgram.transfer({ fromPubkey: bank.publicKey, toPubkey: to.publicKey, lamports });

async function expectFailure(label: string, ixs: TransactionInstruction[], signers: Keypair[]) {
  try {
    await send(ixs, signers);
  } catch {
    return console.log(`ok   rejected: ${label}`);
  }
  throw new Error(`NOT REJECTED: ${label}`);
}

await send([fund(host, 30_000_000), fund(guest, 30_000_000), fund(authority, 2_000_000)], [bank]);

const code = Math.random().toString(36).slice(2, 10).toUpperCase();
const chainTime = async () => (await connection.getBlockTime(await connection.getSlot("confirmed")))!;
const now = await chainTime();
const deadline = now + 45;
await send([
  createIx(host.publicKey, code, { authority: authority.publicKey.toBase58(), stake, deadline, refundAfter: now + 3600 }),
  joinIx(host.publicKey, code),
], [host]);
await send([joinIx(guest.publicKey, code)], [guest]);
const read = async () => decodeLeague((await connection.getAccountInfo(leaguePda(code), "confirmed"))!.data)!;
console.log(`ok   created and joined: ${(await read()).players} players`);

await expectFailure("joining twice", [joinIx(guest.publicKey, code)], [guest]);
await expectFailure("refund before the refund date", [refundIx(guest.publicKey, code)], [guest]);
const all = [{ wallet: guest.publicKey.toBase58(), lamports: stake * 2 }];
await expectFailure("payout before the deadline", [settleIx(authority.publicKey, code, all)], [authority]);

while ((await chainTime()) < deadline + 10) await new Promise((r) => setTimeout(r, 3000));
await expectFailure("payout by someone else", [settleIx(host.publicKey, code, all)], [host]);
await expectFailure("paying a wallet that never staked",
  [settleIx(authority.publicKey, code, [{ wallet: stranger.publicKey.toBase58(), lamports: stake * 2 }])], [authority]);
await expectFailure("paying out less than the pot",
  [settleIx(authority.publicKey, code, [{ wallet: guest.publicKey.toBase58(), lamports: stake }])], [authority]);

const before = await connection.getBalance(guest.publicKey, "confirmed");
const signature = await send([settleIx(authority.publicKey, code, all)], [authority]);
const gained = (await connection.getBalance(guest.publicKey, "confirmed")) - before;
if (gained !== stake * 2 || !(await read()).settled) throw new Error("Payout did not arrive.");
console.log(`ok   winner received the pot: https://explorer.solana.com/tx/${signature}?cluster=devnet`);
await expectFailure("paying out twice", [settleIx(authority.publicKey, code, all)], [authority]);

// Return what is left to the fee payer.
for (const kp of [host, guest, authority]) {
  const lamports = (await connection.getBalance(kp.publicKey, "confirmed")) - 5000;
  if (lamports > 0) await send([SystemProgram.transfer({ fromPubkey: kp.publicKey, toPubkey: bank.publicKey, lamports })], [kp]);
}
console.log("ALL CHECKS PASSED");
process.exit(0);
