// Substituto local do `@hatch/space-sdk` (servidor) — versão standalone.
//
// No Muse, `defineAction`, `z` e `Ctx` vinham do SDK interno, que não
// existe fora do Muse. Este módulo recria só a parte que a loja usa, sem
// mudar o comportamento das actions:
// - `defineAction({ request, response, handler })` devolve a definição
//   com os schemas Zod (a validação continua sendo feita pelo servidor
//   antes de chamar o handler, como o worker fazia);
// - `ctx.db()` devolve o Drizzle sobre Postgres (Neon), via DATABASE_URL;
// - `ctx.blobs` guarda uploads em disco local (`data/blobs/`, servido
//   em `/blobs/<key>`) em vez do blob storage do Muse;
// - `ctx.invalidateQueries()` vira no-op: o cliente React Query já
//   invalida as queries depois de cada mutação (ver client/src).
// Nenhum segredo é lido daqui: DATABASE_URL vem do ambiente (Render).

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import * as schema from "./schema";

export { z };

export type JsonValue = unknown;

export interface BlobClient {
  put(
    key: string,
    data: Uint8Array | Buffer | string,
    options?: { contentType?: string; public?: boolean },
  ): Promise<void>;
  getUrl(key: string, options?: { public?: boolean }): Promise<string>;
  delete(key: string): Promise<void>;
  head(key: string): Promise<{ key: string; size: number } | null>;
  list(prefix?: string): Promise<{ key: string; size: number }[]>;
}

export interface Ctx {
  readonly slug: string;
  readonly invocationId: string;
  readonly spaceDir: string;
  readonly db: <TSchema extends Record<string, unknown> = Record<string, never>>() => NodePgDatabase<typeof schema> & { __schema?: TSchema };
  readonly blobs: BlobClient;
  invalidateQueries(invalidation?: unknown): void;
}

export interface ActionDefinition<
  Req extends z.ZodType = z.ZodType,
  Res extends z.ZodType = z.ZodType,
> {
  readonly request: Req;
  readonly response: Res;
  readonly description?: string;
  readonly handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}

export function defineAction<
  Req extends z.ZodType,
  Res extends z.ZodType,
>(spec: {
  request: Req;
  response: Res;
  description?: string;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}): ActionDefinition<Req, Res> {
  return {
    request: spec.request,
    response: spec.response,
    ...(spec.description !== undefined
      ? { description: spec.description }
      : {}),
    handler: spec.handler,
  };
}

export type ActionsModule = Record<
  string,
  {
    request: z.ZodType;
    response: z.ZodType;
    handler: (ctx: Ctx, args: never) => Promise<unknown>;
  }
>;

// ---------------------------------------------------------------------------
// Postgres (Neon) via DATABASE_URL — criado uma única vez por processo.
// ---------------------------------------------------------------------------

let pool: Pool | undefined;
let db: NodePgDatabase<typeof schema> | undefined;

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL não configurada. No Render, configure a variável DATABASE_URL com a connection string do Neon.",
    );
  }
  return url;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (db) return db;
  const url = databaseUrl();
  // O Neon exige SSL; a connection string traz `sslmode=require`.
  // O driver `pg` nem sempre honra o sslmode da string, então forçamos
  // SSL quando o host é da Neon ou a string pede sslmode=require.
  const needsSsl =
    url.includes("neon.tech") || url.includes("sslmode=require");
  pool = new Pool({
    connectionString: url,
    max: 5,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  db = drizzle(pool, { schema });
  return db;
}

export async function closeDb(): Promise<void> {
  if (pool) {
    const p = pool;
    pool = undefined;
    db = undefined;
    await p.end();
  }
}

// ---------------------------------------------------------------------------
// Blobs em disco local (uploads do Admin). No Muse isto era o blob storage
// do artefato; aqui os arquivos ficam em `data/blobs/` e são servidos
// pelo servidor em `/blobs/<key>`. Atenção: no Render gratuito o disco é
// efêmero — uploads somem num novo deploy/restart. As mídias da loja
// (fotos do produto, Antes/Depois, avaliações) NÃO passam por aqui: elas
// já estão no Git, em `client/src/assets/`.
// ---------------------------------------------------------------------------

const BLOB_DIR =
  process.env.BLOB_DIR ??
  join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "blobs");

function blobPath(key: string): string {
  // Evita path traversal: a chave vira só o nome do arquivo.
  const safe = key.replace(/[^A-Za-z0-9._-]/g, "_");
  return join(BLOB_DIR, safe);
}

export const blobs: BlobClient = {
  async put(key, data, _options) {
    const path = blobPath(key);
    await mkdir(dirname(path), { recursive: true });
    const bytes =
      typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
    await writeFile(path, bytes);
  },
  async getUrl(key) {
    return `/blobs/${encodeURIComponent(key.replace(/[^A-Za-z0-9._-]/g, "_"))}`;
  },
  async delete(key) {
    await rm(blobPath(key), { force: true });
  },
  async head(key) {
    try {
      const { stat } = await import("node:fs/promises");
      const st = await stat(blobPath(key));
      return { key, size: st.size };
    } catch {
      return null;
    }
  },
  async list(prefix = "") {
    const { readdir, stat } = await import("node:fs/promises");
    try {
      const names = await readdir(BLOB_DIR);
      const out: { key: string; size: number }[] = [];
      for (const name of names) {
        if (prefix && !name.startsWith(prefix)) continue;
        const st = await stat(join(BLOB_DIR, name));
        out.push({ key: name, size: st.size });
      }
      return out;
    } catch {
      return [];
    }
  },
};

let invocationCounter = 0;

export function createCtx(): Ctx {
  invocationCounter += 1;
  return {
    slug: "vf-shop",
    invocationId: `standalone-${Date.now()}-${invocationCounter}`,
    spaceDir: process.cwd(),
    db: () => getDb() as never,
    blobs,
    invalidateQueries: () => {
      /* no-op fora do Muse */
    },
  };
}

export async function readBlobFile(key: string): Promise<Buffer | null> {
  try {
    return await readFile(blobPath(key));
  } catch {
    return null;
  }
}
