import { body, handle, me, setSession, token } from "@/lib/http";
import { teamFor, walletSignIn } from "@/lib/service";

export const POST = (req: Request) =>
  handle(async (db) => {
    const { wallet, signature } = await body(req);
    const found = await walletSignIn(db, wallet, signature, await teamFor(db, await token()));
    if (found.token) await setSession(found.token);
    return me(db, found.team);
  });
