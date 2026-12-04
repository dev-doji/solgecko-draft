import { body, handle } from "@/lib/http";
import { walletChallenge } from "@/lib/service";

export const POST = (req: Request) =>
  handle(async (db) => {
    const host = req.headers.get("host") ?? "unknown";
    return { message: await walletChallenge(db, (await body(req)).wallet, host) };
  });
