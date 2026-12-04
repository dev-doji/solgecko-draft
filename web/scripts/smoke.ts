// Publishes a test memo on devnet and reads it back. No prices or entries involved.
import { memoOnChain, publishMemo, signer } from "./solana.ts";

const memo = `solgecko-draft:v2:smoke-${Date.now()}:test`;
const signature = await publishMemo(memo, `data/smoke/${Date.now()}.json`);
const ok = await memoOnChain(signature, memo, signer().publicKey.toBase58());
console.log(`${ok ? "OK" : "FAILED"} https://explorer.solana.com/tx/${signature}?cluster=devnet`);
process.exitCode = ok ? 0 : 1;
