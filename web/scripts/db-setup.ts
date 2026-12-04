// Creates or updates the tables in the database named by DATABASE_URL.
// Usage: npm run db:setup
import { db } from "../lib/db.ts";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL, for example in .env.hosted.");
const tables = await (await db()).query<{ table_name: string }>(
  "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1");
console.log("Tables:", tables.map((t) => t.table_name).join(", "));
process.exit(0);
