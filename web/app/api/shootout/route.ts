import { deal, kick, start, status } from "@/lib/arcade";
import { body, handle, requireTeam } from "@/lib/http";
import replay from "@/lib/replay.json";
import { Rejected } from "@/lib/service";
import { ASSETS, type Asset, type Day } from "@/lib/shootout";

export const dynamic = "force-dynamic";
const { days, etfs, preipo, memes } = replay as unknown as Record<"days" | "etfs" | "preipo" | "memes", Day[]>;
const DAYS: Record<Asset, Day[]> = { stocks: days, etfs, preipo, memes };

export const GET = () => handle(async (db) => status(db, await requireTeam(db)));

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const { action, asset = "stocks", window, id, picks, level } = await body(req);
    if (!ASSETS.includes(asset as Asset)) throw new Rejected("Choose a listed asset type.");
    const match =
      action === "deal" ? await deal(db, team, DAYS[asset as Asset], window)
      : action === "start" ? await start(db, team, id, picks, level)
      : action === "kick" ? await kick(db, team, id)
      : null;
    if (!match) throw new Rejected("Unknown action.");
    return { match, status: await status(db, team) };
  });
