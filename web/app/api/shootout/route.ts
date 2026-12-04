import { deal, kick, start, status } from "@/lib/arcade";
import { body, handle, requireTeam } from "@/lib/http";
import replay from "@/lib/replay.json";
import { Rejected } from "@/lib/service";
import { mix, type Day } from "@/lib/shootout";

export const dynamic = "force-dynamic";
const { days, etfs, preipo, memes } = replay as unknown as Record<"days" | "etfs" | "preipo" | "memes", Day[]>;
const DAYS = mix({ stocks: days, etfs, preipo, memes });

export const GET = () => handle(async (db) => status(db, await requireTeam(db)));

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const { action, window, id, picks, level } = await body(req);
    const match =
      action === "deal" ? await deal(db, team, DAYS, window)
      : action === "start" ? await start(db, team, id, picks, level)
      : action === "kick" ? await kick(db, team, id)
      : null;
    if (!match) throw new Rejected("Unknown action.");
    return { match, status: await status(db, team) };
  });
