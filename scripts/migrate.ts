// Cria/confere as tabelas da VF Shop no Postgres (Neon).
// Uso:  DATABASE_URL=postgres://... bun run migrate
// A connection string NÃO vai no código nem no chat: ela vem do ambiente.
// O script é idempotente — pode rodar quantas vezes quiser.

import { Pool } from "pg";
import { PG_SCHEMA_SQL, PG_TABLES } from "../server/src/pg-schema";

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL não configurada.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: url,
  ssl:
    url.includes("neon.tech") || url.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  max: 2,
});

try {
  await pool.query(PG_SCHEMA_SQL);
  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [PG_TABLES],
  );
  const found = rows.map((r: { table_name: string }) => r.table_name).sort();
  const missing = PG_TABLES.filter((t) => !found.includes(t));
  console.log(`Tabelas encontradas (${found.length}/${PG_TABLES.length}): ${found.join(", ")}`);
  if (missing.length > 0) {
    console.error(`Faltando: ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log("Migração OK: todas as tabelas existem.");
} finally {
  await pool.end();
}
