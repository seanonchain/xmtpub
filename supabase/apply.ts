import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";

const REQUIRED_ENV = ["SUPABASE_DB_URL"] as const;

type RequiredEnvKey = (typeof REQUIRED_ENV)[number];

type EnvRecord = Record<RequiredEnvKey, string>;

function loadEnv(): EnvRecord {
  const missing: string[] = [];
  const values = {} as EnvRecord;

  for (const key of REQUIRED_ENV) {
    const value = process.env[key];
    if (!value) missing.push(key);
    else values[key] = value;
  }

  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  }

  return values;
}

async function applySchema(pool: Pool) {
  const schemaPath = resolve(process.cwd(), "supabase", "schema.sql");
  const sql = await readFile(schemaPath, "utf8");
  await pool.query(sql);
}

async function applyMigrations(pool: Pool) {
  const migrationsDir = resolve(process.cwd(), "supabase", "migrations");

  try {
    const entries = await readdir(migrationsDir, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
      .map((entry) => entry.name)
      .sort();

    for (const file of files) {
      const migrationPath = resolve(migrationsDir, file);
      const sql = await readFile(migrationPath, "utf8");
      console.log(`Applying migration ${file} ...`);
      await pool.query(sql);
      console.log(`Migration ${file} applied.`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      console.log("No supabase/migrations directory found; skipping migration step.");
      return;
    }
    throw error;
  }
}

async function enableRealtime(pool: Pool) {
  const statements = [
    "alter publication supabase_realtime add table public.rooms",
    "alter publication supabase_realtime add table public.room_members",
    "alter publication supabase_realtime add table public.messages",
    "alter publication supabase_realtime add table public.trollbox_messages",
    "alter publication supabase_realtime add table public.auth_sessions",
  ];

  for (const statement of statements) {
    try {
      await pool.query(statement);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("is already part of publication")) {
        throw error;
      }
    }
  }
}

async function main() {
  const env = loadEnv();
  const pool = new Pool({ connectionString: env.SUPABASE_DB_URL });

  try {
    console.log("Applying supabase/schema.sql ...");
    await applySchema(pool);
    console.log("Schema applied successfully.");

    console.log("Applying migrations ...");
    await applyMigrations(pool);
    console.log("Migrations applied.");

    console.log("Enabling realtime publication ...");
    await enableRealtime(pool);
    console.log("Realtime tables configured.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
