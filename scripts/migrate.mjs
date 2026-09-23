/**
 * Apply the SQL in ./drizzle to whatever DATABASE_URL points at.
 *
 * Plain JavaScript on purpose: this has to run inside the production image,
 * which carries no dev dependencies and therefore no TypeScript loader.
 *
 *   node scripts/migrate.mjs
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const client = postgres(url, { max: 1, onnotice: () => {} });

try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("Database is up to date.");
} catch (err) {
  console.error(`Migration failed: ${err.message ?? err}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
