import { handle, me, token } from "@/lib/http";
import { teamFor } from "@/lib/service";

export const dynamic = "force-dynamic";

export const GET = () => handle(async (db) => me(db, await teamFor(db, await token())));
