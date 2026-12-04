import { GAMEWEEK } from "@/lib/data";
import { body, handle, me, requireTeam } from "@/lib/http";
import { createLeague } from "@/lib/service";

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const { name, stake } = await body(req);
    const created = await createLeague(db, team, name, stake, GAMEWEEK);
    return { ...(await me(db, team)), created };
  });
