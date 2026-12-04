import { GAMEWEEK, STOCK } from "@/lib/data";
import { body, handle, me, requireTeam } from "@/lib/http";
import { saveSquad } from "@/lib/service";

export const PUT = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    await saveSquad(db, team, GAMEWEEK, STOCK, await body(req));
    return me(db, team);
  });
