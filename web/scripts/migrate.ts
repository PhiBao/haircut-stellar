import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

async function main() {
  try {
    process.loadEnvFile(new URL("../.env.local", import.meta.url).pathname);
  } catch {
    // CI provides DATABASE_URL directly
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const sql = postgres(url, { max: 1 });
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;

  const dir = resolve(process.cwd(), "src/lib/db/migrations");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const done = await sql`select 1 from schema_migrations where name = ${file}`;
    if (done.length) {
      console.log(`skip ${file}`);
      continue;
    }
    const body = readFileSync(resolve(dir, file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into schema_migrations (name) values (${file})`;
    });
    console.log(`applied ${file}`);
  }

  await sql.end();
}

main().catch((err) => {
  console.error("MIGRATE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
