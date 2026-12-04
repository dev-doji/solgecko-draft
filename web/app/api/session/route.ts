import { handle, me, setSession, token } from "@/lib/http";
import { signOut } from "@/lib/service";

export const DELETE = () =>
  handle(async (db) => {
    const current = await token();
    if (current) await signOut(db, current);
    await setSession(null);
    return me(db, null);
  });
