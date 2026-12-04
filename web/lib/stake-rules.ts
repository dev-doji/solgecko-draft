// Rules for staked leagues. No Node or browser APIs, so both sides can import it.
import { compare } from "./game.ts";

export const LAMPORTS = 1_000_000_000;
export const STAKE_OPTIONS = [0, 0.01, 0.05, 0.1, 0.5]; // devnet SOL
/** What the app expects the on-chain league to look like. */
export type StakeTerms = { authority: string; stake: number; deadline: number; refundAfter: number };
export type OnChainStake = {
  league: (StakeTerms & { settled: boolean }) | null;
  joined: boolean; // this wallet has an entry account
  signatureOk: boolean; // the reported transaction succeeded and touched that entry
};

export function checkTerms(league: StakeTerms | null, want: StakeTerms): string | null {
  if (!league) return "This league is not on chain yet.";
  const same = league.authority === want.authority && league.stake === want.stake
    && league.deadline === want.deadline && league.refundAfter === want.refundAfter;
  return same ? null : "The on-chain league does not match this one, so it cannot be used.";
}

export function checkStake(chain: OnChainStake, want: StakeTerms): string | null {
  if (!chain.league || !chain.joined) return "Payment not found on devnet yet. Try again in a few seconds.";
  const wrong = checkTerms(chain.league, want);
  if (wrong) return wrong;
  return chain.signatureOk ? null : "That transaction is not your stake for this league.";
}

export type Staker = { alias: string; wallet: string; entered: boolean };

/**
 * Who gets what. Stakers without a squad are refunded. The best ranked team among the rest takes
 * their pot (points, then average price change), split on a full tie. With no ranked score at all, everyone is refunded.
 */
export function split(
  stakers: Staker[],
  stake: number,
  scores: { name: string; points: number | null; bps: number | null }[],
  fee: number,
): { wallet: string; lamports: number }[] {
  const score = new Map(scores.map((s) => [s.name, s]));
  const competing = stakers.filter((s) => s.entered && score.get(s.alias)?.points != null);
  const winners = competing.filter((a) => competing.every((b) => compare(score.get(a.alias)!, score.get(b.alias)!) >= 0));
  const amounts = new Map<string, number>();
  const add = (wallet: string, n: number) => amounts.set(wallet, (amounts.get(wallet) ?? 0) + n);

  // With no winner everyone gets their stake back. Otherwise only non-competitors do.
  const refunded = winners.length ? stakers.filter((s) => !s.entered) : stakers;
  for (const s of refunded) add(s.wallet, stake);
  if (winners.length) {
    const pot = (stakers.length - refunded.length) * stake;
    // Any lamport lost to rounding goes to the first winner, so the whole pot is paid out.
    const share = Math.floor(pot / winners.length);
    winners.forEach((w, i) => add(w.wallet, share + (i === 0 ? pot - share * winners.length : 0)));
  }
  // The network fee comes out of the largest line.
  const lines = [...amounts].map(([wallet, lamports]) => ({ wallet, lamports }));
  lines.sort((a, b) => b.lamports - a.lamports);
  if (lines.length) lines[0].lamports -= fee;
  return lines;
}
