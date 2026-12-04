import { buy, status } from "@/lib/arcade";
import { assertDevnet, connection, fetchPayment, treasury } from "@/lib/chain";
import { body, handle, requireTeam } from "@/lib/http";
import { Rejected } from "@/lib/service";
import { PRODUCTS, type Product } from "@/lib/shootout";

export const dynamic = "force-dynamic";

/** What the browser needs to build the payment. */
export const GET = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    if (!team.wallet) throw new Rejected("Connect a wallet to buy.");
    const product = new URL(req.url).searchParams.get("product") ?? "";
    if (!Object.hasOwn(PRODUCTS, product)) throw new Rejected("Unknown product.");
    await assertDevnet();
    return { to: treasury().publicKey.toBase58(), lamports: PRODUCTS[product as Product].lamports, ...(await connection.getLatestBlockhash()) };
  });

export const POST = (req: Request) =>
  handle(async (db) => {
    const team = await requireTeam(db);
    const product = await buy(db, team, (await body(req)).signature, fetchPayment);
    return { product, status: await status(db, team) };
  });
