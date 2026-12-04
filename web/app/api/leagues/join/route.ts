import { GAMEWEEK } from "@/lib/data";
import { body, handle, me, requireTeam } from "@/lib/http";
import { joinLeague } from "@/lib/service";

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const { code } = await body(req);
    await joinLeague(db, team, code, GAMEWEEK);
    return { ...(await me(db, team)), joined: String(code).trim().toUpperCase() };
  });
