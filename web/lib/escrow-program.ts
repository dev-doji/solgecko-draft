// Client for the league escrow program in /program. Used by the browser and the server.
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";

export const PROGRAM_ID = new PublicKey("7nnsdECv4bpnQ2fE17VG32q8s588JJSnzf7sRy5T8qMw");
/** Players can reclaim their own stake this long after the closing prices if no payout happened. */
export const REFUND_DELAY = 3 * 86_400;

const text = (s: string) => Buffer.from(s, "utf8");

/** The invite code, zero-padded to the program's 16-byte league id. */
export function leagueId(code: string): Buffer {
  const id = Buffer.alloc(16);
  id.write(code, "utf8");
  return id;
}

export const leaguePda = (code: string) =>
  PublicKey.findProgramAddressSync([text("league"), leagueId(code)], PROGRAM_ID)[0];

export const entryPda = (league: PublicKey, wallet: PublicKey) =>
  PublicKey.findProgramAddressSync([text("entry"), league.toBuffer(), wallet.toBuffer()], PROGRAM_ID)[0];

export type Terms = { authority: string; stake: number; deadline: number; refundAfter: number };
export type LeagueState = Terms & { players: number; settled: boolean };

const u64 = (n: number) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};

const meta = (pubkey: PublicKey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner });
const instruction = (keys: ReturnType<typeof meta>[], data: Buffer) =>
  new TransactionInstruction({ programId: PROGRAM_ID, keys, data });

export function createIx(host: PublicKey, code: string, terms: Terms) {
  return instruction(
    [meta(host, true, true), meta(leaguePda(code), true), meta(SystemProgram.programId)],
    Buffer.concat([
      Buffer.from([0]), leagueId(code), new PublicKey(terms.authority).toBuffer(),
      u64(terms.stake), u64(terms.deadline), u64(terms.refundAfter),
    ]),
  );
}

export function joinIx(player: PublicKey, code: string) {
  const league = leaguePda(code);
  return instruction(
    [meta(player, true, true), meta(league, true), meta(entryPda(league, player), true), meta(SystemProgram.programId)],
    Buffer.from([1]),
  );
}

export function settleIx(authority: PublicKey, code: string, lines: { wallet: string; lamports: number }[]) {
  const league = leaguePda(code);
  return instruction(
    [
      meta(authority, false, true),
      meta(league, true),
      ...lines.flatMap((l) => {
        const wallet = new PublicKey(l.wallet);
        return [meta(entryPda(league, wallet)), meta(wallet, true)];
      }),
    ],
    Buffer.concat([Buffer.from([2]), ...lines.map((l) => u64(l.lamports))]),
  );
}

export function refundIx(player: PublicKey, code: string) {
  const league = leaguePda(code);
  return instruction(
    [meta(player, true, true), meta(league, true), meta(entryPda(league, player), true)],
    Buffer.from([3]),
  );
}

export function decodeLeague(data: Uint8Array): LeagueState | null {
  const b = Buffer.from(data);
  if (b.length !== 60 || b[0] !== 1) return null;
  return {
    authority: new PublicKey(b.subarray(1, 33)).toBase58(),
    stake: Number(b.readBigUInt64LE(33)),
    deadline: Number(b.readBigInt64LE(41)),
    refundAfter: Number(b.readBigInt64LE(49)),
    players: b[57],
    settled: b[58] !== 0,
  };
}
