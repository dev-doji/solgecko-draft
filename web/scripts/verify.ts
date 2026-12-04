// Recomputes the digest from the revealed commitment and checks it against the chain.
// Usage: npm run verify -- <weekId>
import { digest, memoText, type Commitment } from "../lib/receipt.ts";
import { read } from "./files.ts";
import { memoOnChain } from "./solana.ts";

const id = process.argv[2];
if (!id) throw new Error("Usage: npm run verify -- <weekId>");
const commitment = read<Commitment>("data/weeks", id, "commitment.json");
const receipt = read<{ signature: string; signer: string }>("data/weeks", id, "receipt.json");
const ok = await memoOnChain(receipt.signature, memoText(commitment), receipt.signer);
console.log(`${ok ? "VERIFIED" : "MISMATCH"} ${id} digest ${digest(commitment)}`);
process.exitCode = ok ? 0 : 1;
