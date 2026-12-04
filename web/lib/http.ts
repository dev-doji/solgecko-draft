// Shared wrapper for the API routes.
import { cookies } from "next/headers";
import { db, type Db } from "./db.ts";
import { GAMEWEEK } from "./data.ts";
import { leaguesFor, Rejected, SESSION_DAYS, squadFor, Team, teamFor } from "./service.ts";

const COOKIE = "sg_session";

export const token = async () => (await cookies()).get(COOKIE)?.value;

export async function setSession(value: string | null) {
  const jar = await cookies();
  if (value === null) jar.delete(COOKIE);
  else {
    jar.set(COOKIE, value, {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86_400,
      secure: process.env.COOKIE_INSECURE !== "1" && process.env.NODE_ENV === "production",
    });
  }
}

export async function handle(run: (db: Db) => Promise<unknown>) {
  try {
    return Response.json(await run(await db()), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof Rejected) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}

/** JSON body only, so a plain cross-site form cannot post here. */
export async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new Rejected("Send JSON.", 415);
  const text = await req.text();
  if (text.length > 4000) throw new Rejected("Request too large.", 413);
  try {
    return JSON.parse(text) ?? {};
  } catch {
    throw new Rejected("Send valid JSON.");
  }
}

export async function requireTeam(db: Db): Promise<Team> {
  const team = await teamFor(db, await token());
  if (!team) throw new Rejected("Create your team or sign in first.", 401);
  return team;
}

/** What the browser needs to know about the signed-in team. */
export async function me(db: Db, team: Team | null) {
  if (!team) return { team: null, squad: null, leagues: [] };
  return {
    team: { id: team.id, alias: team.alias, wallet: team.wallet },
    squad: await squadFor(db, team.id, GAMEWEEK.id),
    leagues: await leaguesFor(db, team.id, GAMEWEEK.id),
  };
}
