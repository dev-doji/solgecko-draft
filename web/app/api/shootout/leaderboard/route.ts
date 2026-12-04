import { leaderboard } from "@/lib/arcade";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Public: team names and their records only. */
export const GET = () => handle(async (db) => ({ rows: await leaderboard(db) }));
