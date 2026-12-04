// What the leaderboard shows: the last published round, or the invented one on the sample board.
import { DATA_SOURCE, MANAGERS, STOCK } from "./data.ts";
import { rank, score } from "./game.ts";
import file from "./results.json" with { type: "json" };
import type { Published, Row } from "./settle.ts";

export const published = file as unknown as Published | null;

export const ROWS: Row[] = published
  ? published.rows
  : rank(MANAGERS.map((m) => ({ name: m.name, bench: m.bench, ...score(m, STOCK) })));

export const ROUND = published ? `Gameweek ${published.number}, final.` : "Gameweek 1, completed.";
export const IS_SAMPLE = !published && DATA_SOURCE === "sample";

/** A league table is the same scores, ranked among its members. */
export const among = (names: string[]) => rank(ROWS.filter((r) => names.includes(r.name)));
