import { body, handle, me, setSession } from "@/lib/http";
import { createTeam } from "@/lib/service";

export const POST = (req: Request) =>
  handle(async (db) => {
    const made = await createTeam(db, (await body(req)).alias);
    await setSession(made.token);
    return me(db, made.team);
  });
