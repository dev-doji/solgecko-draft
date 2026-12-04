import { create, lobby, pick, show } from "@/lib/duel";
import { body, handle, requireTeam } from "@/lib/http";
import replay from "@/lib/replay.json";
import { Rejected } from "@/lib/service";
import { mix, type Day } from "@/lib/shootout";

export const dynamic = "force-dynamic";
const { days, etfs, preipo, memes } = replay as unknown as Record<"days" | "etfs" | "preipo" | "memes", Day[]>;
const DAYS = mix({ stocks: days, etfs, preipo, memes });

export const GET = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const code = new URL(req.url).searchParams.get("code");
    return code ? show(db, team, code) : lobby(db, team);
  });

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const { action, window, listed, code, picks } = await body(req);
    if (action === "create") return create(db, team, DAYS, window, listed);
    if (action === "pick") return pick(db, team, code, picks);
    throw new Rejected("Unknown action.");
  });
