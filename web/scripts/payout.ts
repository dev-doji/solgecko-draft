// Pays out staked leagues on devnet after `settle`.
// Usage: npm run payout                 winners take the pot for the published Gameweek
//        npm run payout -- refund gw2   return every stake, for a cancelled Gameweek
// With the local database, stop the app first.
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { assertDevnet, connection, escrow, readLeague } from "../lib/chain.ts";
import { db } from "../lib/db.ts";
import { entryPda, leaguePda, PROGRAM_ID, settleIx } from "../lib/escrow-program.ts";
import { unsettled } from "../lib/service.ts";
import type { Published } from "../lib/settle.ts";
import { split, type Staker } from "../lib/stake-rules.ts";
import { read } from "./files.ts";
import { signer } from "./solana.ts";

const FEE = 5000;
const refund = process.argv[2] === "refund";
const published = refund ? null : read<Published | null>("lib/results.json");
const weekId = refund ? process.argv[3] : published?.weekId;
if (!weekId) throw new Error("Nothing to pay: run settle first, or: npm run payout -- refund <weekId>");

await assertDevnet();
const base = await db();
const key = escrow();

/** Wallets that staked on chain but never told the app. They are refunded like any non-competitor. */
async function unrecorded(code: string, known: Staker[]): Promise<Staker[]> {
  const league = leaguePda(code);
  const seen = new Set(known.map((s) => s.wallet));
  const found: Staker[] = [];
  for (const { signature, err } of await connection.getSignaturesForAddress(league, { limit: 200 }, "confirmed")) {
    if (err) continue;
    const tx = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    const wallet = tx?.transaction.message.getAccountKeys().staticAccountKeys[0];
    if (!wallet || seen.has(wallet.toBase58())) continue;
    const entry = await connection.getAccountInfo(entryPda(league, wallet), "confirmed");
    if (!entry?.owner.equals(PROGRAM_ID)) continue;
    seen.add(wallet.toBase58());
    found.push({ alias: "", wallet: wallet.toBase58(), entered: false });
  }
  return found;
}

// The authority pays the network fee, so top it up from the devnet fee payer if needed.
if ((await connection.getBalance(key.publicKey)) < 2_000_000) {
  const bank = signer();
  const top = new Transaction().add(SystemProgram.transfer({ fromPubkey: bank.publicKey, toPubkey: key.publicKey, lamports: 3_000_000 }));
  await connection.confirmTransaction({ signature: await connection.sendTransaction(top, [bank]), ...(await connection.getLatestBlockhash()) });
}

type Saved = { signature: string; raw: string; last_valid: string };
for (const league of await unsettled(base, weekId)) {
  let [saved] = await base.query<Saved>(`SELECT signature, raw, last_valid FROM payouts WHERE code = $1`, [league.code]);

  if (saved) {
    // A previous run stopped part way. Reconcile that transaction before signing another.
    const status = (await connection.getSignatureStatus(saved.signature, { searchTransactionHistory: true })).value;
    if (status && !status.err && status.confirmationStatus !== "processed") {
      await base.query(`UPDATE payouts SET done = true WHERE code = $1`, [league.code]);
      continue;
    }
    if (!status && (await connection.getBlockHeight()) <= Number(saved.last_valid)) {
      console.log(`${league.code}: payment still pending. Run again in a minute.`);
      continue;
    }
    await base.query(`DELETE FROM payouts WHERE code = $1`, [league.code]);
  }

  // Leagues opened before the program existed have no on-chain account and are paid from the old pot wallet.
  const chain = await readLeague(league.code);
  if (chain?.settled) {
    console.log(`${league.code}: already settled on chain.`);
    continue;
  }
  const stakers = chain ? [...league.stakers, ...(await unrecorded(league.code, league.stakers))] : league.stakers;
  if (chain && stakers.length !== chain.players) {
    console.log(`${league.code}: chain shows ${chain.players} stakers but ${stakers.length} were found. Skipped.`);
    continue;
  }
  const lines = split(stakers, league.stake, published?.rows ?? [], chain ? 0 : FEE).filter((l) => l.lamports > 0);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  const tx = new Transaction({ feePayer: key.publicKey, blockhash, lastValidBlockHeight }).add(
    ...(chain
      ? [settleIx(key.publicKey, league.code, lines)]
      : lines.map((l) => SystemProgram.transfer({ fromPubkey: key.publicKey, toPubkey: new PublicKey(l.wallet), lamports: l.lamports }))),
  );
  tx.sign(key);
  const signature = bs58.encode(tx.signature!);
  const raw = tx.serialize().toString("base64");
  await base.query(`INSERT INTO payouts (code, signature, raw, last_valid) VALUES ($1, $2, $3, $4)`,
    [league.code, signature, raw, lastValidBlockHeight]);
  await connection.sendRawTransaction(Buffer.from(raw, "base64"));
  const result = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight });
  if (result.value.err) throw new Error(`${league.code}: payout failed ${JSON.stringify(result.value.err)}`);
  await base.query(`UPDATE payouts SET done = true WHERE code = $1`, [league.code]);
  console.log(`${league.code}: paid ${lines.length} wallet(s). https://explorer.solana.com/tx/${signature}?cluster=devnet`);
}
process.exit(0);
