import { assertDevnet, connection, escrow, fetchStake, readLeague } from "@/lib/chain";
import { GAMEWEEK } from "@/lib/data";
import { body, handle, me, requireTeam } from "@/lib/http";
import { recordStake, Rejected, stakeTerms } from "@/lib/service";
import { checkTerms } from "@/lib/stake-rules";

export const dynamic = "force-dynamic";

/** What the browser needs to build the stake transaction. */
export const GET = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    await assertDevnet();
    const code = new URL(req.url).searchParams.get("code");
    const want = await stakeTerms(db, team, code, GAMEWEEK, escrow().publicKey.toBase58());
    const league = await readLeague(want.code);
    if (!league && !want.host) throw new Rejected("The host has to stake first, which opens the league on chain.", 409);
    const wrong = league && checkTerms(league, want.terms);
    if (wrong) throw new Rejected(wrong, 409);
    return { create: !league, terms: want.terms, ...(await connection.getLatestBlockhash()) };
  });

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const { code, signature } = await body(req);
    await recordStake(db, team, code, signature, GAMEWEEK, escrow().publicKey.toBase58(), fetchStake);
    return me(db, team);
  });
