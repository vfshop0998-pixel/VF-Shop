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
import { eq } from "drizzle-orm";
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
//
// Persistência de verdade (2026-12-09): todo upload do Admin agora é
// guardado PRIMEIRO na tabela `media` do Postgres (Neon, coluna bytea)
// — fotos, GIFs animados (bytes originais, sem reencodar) e vídeos —
// e só cai para o disco quando o banco não está disponível. A leitura
// (`readBlobFile` / `readBlobMeta`) procura no banco primeiro e depois
// no disco, então arquivos antigos enviados antes desta mudança
// continuam funcionando. O tamanho é limitado pelas actions
// (imagem até 10 MB, vídeo até 25 MB); o Neon gratuito tem 1 GB por
// projeto, então uploads muito grandes ou em grande quantidade podem
// encher o banco — o Admin mostra esse aviso.

const BLOB_DIR =
  process.env.BLOB_DIR ??
  join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "blobs");

function blobPath(key: string): string {
  // Evita path traversal: a chave vira só o nome do arquivo.
  const safe = key.replace(/[^A-Za-z0-9._-]/g, "_");
  return join(BLOB_DIR, safe);
}

/** Guarda um arquivo no banco (tabela media) e, como reserva, no disco. */
async function putMedia(key: string, bytes: Buffer, mime: string): Promise<void> {
  try {
    const db = getDb();
    await db
      .insert(schema.media)
      .values({ key, mime, data: bytes, size: bytes.length })
      .onConflictDoUpdate({
        target: schema.media.key,
        set: { mime, data: bytes, size: bytes.length },
      });
    return;
  } catch {
    /* sem banco (ou tabela ainda não criada): cai para o disco */
  }
  const path = blobPath(key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
}

/** Lê um arquivo do banco (primeiro) ou do disco (reserva/legado). */
async function getMedia(key: string): Promise<{ data: Buffer; mime: string } | null> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.media)
      .where(eq(schema.media.key, key))
      .limit(1);
    const row = rows[0];
    if (row) {
      const data = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data as unknown as Uint8Array);
      return { data, mime: row.mime || "application/octet-stream" };
    }
  } catch {
    /* sem banco: tenta o disco abaixo */
  }
  try {
    return { data: await readFile(blobPath(key)), mime: "application/octet-stream" };
  } catch {
    return null;
  }
}

export const blobs: BlobClient = {
  async put(key, data, options) {
    const bytes = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
    await putMedia(key, bytes, options?.contentType ?? "application/octet-stream");
  },
  async getUrl(key) {
    // A chave tem "/" (ex.: uploads/admin-....png) e a rota /blobs/
    // recebe a chave inteira: codifica cada trecho, sem trocar a "/"
    // por "_" — senão a leitura não acha a linha no banco.
    return `/blobs/${key.split("/").map(encodeURIComponent).join("/")}`;
  },
  async delete(key) {
    try {
      const db = getDb();
      await db.delete(schema.media).where(eq(schema.media.key, key));
    } catch {
      /* sem banco: só o disco */
    }
    await rm(blobPath(key), { force: true });
  },
  async head(key) {
    const found = await getMedia(key);
    return found ? { key, size: found.data.length } : null;
  },
  async list(prefix = "") {
    const out: { key: string; size: number }[] = [];
    try {
      const db = getDb();
      const rows = await db.select().from(schema.media);
      for (const row of rows) {
        if (prefix && !row.key.startsWith(prefix)) continue;
        out.push({ key: row.key, size: row.size });
      }
    } catch {
      /* sem banco: só o disco */
    }
    try {
      const { readdir, stat } = await import("node:fs/promises");
      const names = await readdir(BLOB_DIR);
      for (const name of names) {
        if (prefix && !name.startsWith(prefix)) continue;
        if (out.some((o) => o.key === name)) continue;
        const st = await stat(join(BLOB_DIR, name));
        out.push({ key: name, size: st.size });
      }
    } catch {
      /* sem disco: nada a listar */
    }
    return out;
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
  const found = await getMedia(key);
  return found ? found.data : null;
}

/** Lê um upload com o tipo de mídia, para o servidor responder com o
 * Content-Type certo em /blobs/<key> (imagem, GIF animado ou vídeo). */
export async function readBlobMeta(
  key: string,
): Promise<{ data: Buffer; mime: string } | null> {
  return getMedia(key);
}
