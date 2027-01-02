// Servidor standalone da VF Shop (Node).
//
// Substitui o worker do Muse: serve o cliente empacotado em
// `client/dist/`, expõe as actions em POST /api/actions e serve os
// uploads do Admin em /blobs/<key>.
//
// POST /api/actions — corpo `{action, args}`:
//   - valida `args` com o schema Zod da action (400 com issues se
//     inválido, igual ao worker fazia);
//   - executa o handler com o Ctx standalone (Postgres via DATABASE_URL);
//   - valida a resposta com o schema Zod da action e devolve o JSON.
// GET /healthz — `{ok: true}` (health check do Render).
// Na inicialização, se DATABASE_URL estiver configurada, o servidor
// cria as tabelas (SQL idempotente em server/src/pg-schema.ts), então
// o Neon fica pronto sem migração manual. Sem DATABASE_URL, o servidor
// sobe mesmo assim e as actions respondem 500 explicando que falta
// configurar o banco — a página de vendas carrega, mas sem dados.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { z } from "zod";
import { Actions, handleAppmaxWebhook, handlePagarmeWebhook, handlePayPalWebhook, handleStripeWebhook, handleEmailUnsubscribe, runCjReviewsAutoImport, runEmailRemarketing, runAppmaxReconciliation, appmaxSyncStatus } from "./actions";
import { PG_SCHEMA_SQL } from "./pg-schema";
import { MEDIA_EN } from "./media-en";
import { MEDIA_EN_VIDEO } from "./media-en-video";
import { MEDIA_ES } from "./media-es";
import { MEDIA_PT } from "./media-pt";
import { MEDIA_INCLUDED } from "./media-included";
import { MEDIA_CATALOG_I18N } from "./media-catalog-i18n";
import { MEDIA_CATALOG_I18N_2 } from "./media-catalog-i18n-2";
import { MEDIA_CATALOG_I18N_3 } from "./media-catalog-i18n-3";
import { createCtx, readBlobMeta } from "./sdk";
import {
  PWA_ICON_ROUTES,
  PWA_MANIFEST,
  PWA_OFFLINE_HTML,
  PWA_SERVICE_WORKER,
  pwaIconPng,
} from "./pwa";
import { CASH_REGISTER_MP3_BASE64 } from "./cash-register-sound";
import { DEPILADOR_4EM1_GIF } from "./bulk-products";
import { DEPILADOR_LOTES_1 } from "./depilador-lotes-1";
import { DEPILADOR_LOTES_2 } from "./depilador-lotes-2";
import { DEPILADOR_VIDEO_MARIANA_VIDEO_0 } from "./depilador-mariana-video-0";
import { DEPILADOR_VIDEO_MARIANA_VIDEO_1A } from "./depilador-mariana-video-1";
import { DEPILADOR_VIDEO_MARIANA_VIDEO_1B } from "./depilador-mariana-video-1b";
import { DEPILADOR_VIDEO_LOTE1_VIDEO_0 } from "./depilador-lote1-video-0";
import { DEPILADOR_VIDEO_LOTE1_VIDEO_1 } from "./depilador-lote1-video-1";
import { DEPILADOR_VIDEO_LOTE1_VIDEO_2 } from "./depilador-lote1-video-2";
import { DEPILADOR_VIDEO_ANTONELLA_VIDEO_0 } from "./depilador-antonella-video-0";
import { DEPILADOR_VIDEO_ANTONELLA_VIDEO_1 } from "./depilador-antonella-video-1";
import { EMAIL_LOGO_JPG_BASE64 } from "./email-logo";
import { DEPILADOR_MIDIA_DETALHADA, DEPILADOR_VIDEO_PRINCIPAL } from "./depilador-midia-detalhada";
import {
  appmaxWebhookRegistrationStatus,
  ensureAppmaxWebhookRegistration,
} from "./appmax-webhook-registration";

const __dirname = join(fileURLToPath(import.meta.url), "..");
const DIST_DIR = resolve(__dirname, "..", "..", "client", "dist");
const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY_BYTES = 40_000_000;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readableIssues(error: z.ZodError): { path: string; message: string }[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw new Error("Corpo da requisição muito grande.");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf-8");
}

async function handleActions(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readBody(req));
  } catch {
    sendJson(res, 400, { error: { message: "Corpo JSON inválido." } });
    return;
  }
  const { action, args } = (parsed ?? {}) as { action?: unknown; args?: unknown };
  if (typeof action !== "string" || !(action in Actions)) {
    sendJson(res, 404, { error: { message: `Action desconhecida: ${String(action)}.` } });
    return;
  }
  const def = Actions[action as keyof typeof Actions] as {
    request: z.ZodType;
    response: z.ZodType;
    handler: (ctx: ReturnType<typeof createCtx>, args: never) => Promise<unknown>;
  };
  const reqParsed = def.request.safeParse(args ?? {});
  if (!reqParsed.success) {
    const issues = readableIssues(reqParsed.error);
    const message = issues.map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)).join("; ");
    sendJson(res, 400, {
      error: { message: message || "Dados inválidos.", issues, code: "validation" },
    });
    return;
  }
  try {
    const result = await def.handler(createCtx(), reqParsed.data as never);
    const resParsed = def.response.safeParse(result);
    if (!resParsed.success) {
      console.error(`Action ${action}: resposta inválida`, resParsed.error.issues);
      sendJson(res, 500, { error: { message: "Resposta inválida do servidor." } });
      return;
    }
    sendJson(res, 200, resParsed.data);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro interno do servidor.";
    console.error(`Action ${action}: ${message}`);
    sendJson(res, 500, { error: { message } });
  }
}

function cacheControlFor(pathname: string): string {
  // A página de entrada nunca pode ficar guardada em cache: ela aponta
  // para os arquivos com hash do build atual. Se o navegador guardar a
  // página antiga, o cliente antigo continua sendo servido mesmo depois
  // do deploy (era o bug: index.html com max-age=31536000, immutable).
  if (pathname === "/index.html") return "no-cache, must-revalidate";
  // Arquivos com hash no nome mudam de nome a cada build, então podem
  // ficar em cache por muito tempo sem risco de versão velha.
  if (pathname.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  return "public, max-age=3600";
}

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const filePath = resolve(join(DIST_DIR, normalize(pathname).replace(/^(\.\.[/\\])+/, "")));
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[extname(filePath)] ?? "application/octet-stream",
      "Cache-Control": cacheControlFor(pathname),
    });
    res.end(data);
  } catch {
    // SPA com hash routing: qualquer rota desconhecida volta ao index.
    try {
      const index = await readFile(join(DIST_DIR, "index.html"));
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": cacheControlFor("/index.html"),
      });
      res.end(index);
    } catch {
      res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("VF Shop ainda não foi empacotada (rode `bun run build`).");
    }
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    // Retorno do PayPal (e links sem cerquilha do pedido): redireciona
    // no servidor para a página do pedido. Servir o index direto em
    // /paypal/cancel quebrava os assets relativos (./assets/...) e o
    // cliente caía numa página em branco, sem conseguir voltar.
    if (req.method === "GET") {
      const paypalReturn = url.pathname.match(/^\/paypal\/(return|cancel)\/?$/);
      const pedidoPath = url.pathname.match(/^\/pedido\/([^/]+)\/?$/);
      const code = (
        paypalReturn
          ? (url.searchParams.get("code") ?? "")
          : pedidoPath
            ? decodeURIComponent(pedidoPath[1] ?? "")
            : url.pathname === "/rastrear"
              ? (url.searchParams.get("code") ?? "")
              : ""
      ).trim().toUpperCase();
      if ((paypalReturn || pedidoPath || url.pathname === "/rastrear") && code) {
        const suffix = paypalReturn ? `?paypal=${paypalReturn[1]}` : "";
        res.writeHead(302, {
          Location: `/#/pedido/${encodeURIComponent(code)}${suffix}`,
          "Cache-Control": "no-store",
        });
        res.end();
        return;
      }
    }
    if (req.method === "GET" && url.pathname === "/healthz") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === "GET" && url.pathname === "/healthz/appmax-webhook") {
      // Diagnóstico sem segredo: nunca devolve credencial, token ou a
      // URL completa do webhook, só o estado da última conferência.
      sendJson(res, 200, { ...appmaxWebhookRegistrationStatus(), sync: appmaxSyncStatus() });
      return;
    }
    // Aplicativo instalável (PWA): manifesto, service worker, tela
    // offline e ícones gerados em código (server/src/pwa.ts).
    if (req.method === "GET" && url.pathname === "/manifest.webmanifest") {
      res.writeHead(200, {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "no-cache, must-revalidate",
      });
      res.end(JSON.stringify(PWA_MANIFEST));
      return;
    }
    if (req.method === "GET" && url.pathname === "/sw.js") {
      res.writeHead(200, {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "no-cache, must-revalidate",
        "Service-Worker-Allowed": "/",
      });
      res.end(PWA_SERVICE_WORKER);
      return;
    }
    if (req.method === "GET" && url.pathname === "/offline.html") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-cache, must-revalidate",
      });
      res.end(PWA_OFFLINE_HTML);
      return;
    }
    if (req.method === "GET" && url.pathname === "/email-logo.jpg") {
      res.writeHead(200, {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      res.end(Buffer.from(EMAIL_LOGO_JPG_BASE64, "base64"));
      return;
    }
    if (req.method === "GET" && url.pathname === "/depilador-4em1.gif") {
      res.writeHead(200, { "Content-Type": "image/gif", "Cache-Control": "public, max-age=86400" });
      res.end(Buffer.from(DEPILADOR_4EM1_GIF.replace(/^data:image\/gif;base64,/, ""), "base64"));
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/depilador-avaliacao/")) {
      const key = url.pathname.slice("/depilador-avaliacao/".length).replace(/\.jpg$/, "");
      const photo = DEPILADOR_LOTES_1[key] ?? DEPILADOR_LOTES_2[key];
      if (photo) {
        res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" });
        res.end(Buffer.from(photo, "base64"));
        return;
      }
    }
    if (req.method === "GET" && url.pathname.startsWith("/depilador-avaliacao-video/")) {
      const key = url.pathname.slice("/depilador-avaliacao-video/".length).replace(/\.mp4$/, "");
      const video = DEPILADOR_VIDEO_MARIANA_VIDEO_0[key] ?? (key === "mariana-video-1" ? DEPILADOR_VIDEO_MARIANA_VIDEO_1A + DEPILADOR_VIDEO_MARIANA_VIDEO_1B : undefined) ?? DEPILADOR_VIDEO_LOTE1_VIDEO_0[key] ?? DEPILADOR_VIDEO_LOTE1_VIDEO_1[key] ?? DEPILADOR_VIDEO_LOTE1_VIDEO_2[key] ?? DEPILADOR_VIDEO_ANTONELLA_VIDEO_0[key] ?? DEPILADOR_VIDEO_ANTONELLA_VIDEO_1[key];
      if (video) {
        const buf = Buffer.from(video, "base64");
        const range = req.headers.range;
        const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
        if (m && (m[1] || m[2])) {
          const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2]));
          const end = m[1] && m[2] ? Math.min(buf.length - 1, Number(m[2])) : buf.length - 1;
          if (start <= end && start < buf.length) {
            res.writeHead(206, {
              "Content-Type": "video/mp4",
              "Cache-Control": "public, max-age=86400",
              "Accept-Ranges": "bytes",
              "Content-Range": `bytes ${start}-${end}/${buf.length}`,
              "Content-Length": String(end - start + 1),
            });
            res.end(buf.subarray(start, end + 1));
            return;
          }
        }
        res.writeHead(200, {
          "Content-Type": "video/mp4",
          "Cache-Control": "public, max-age=86400",
          "Accept-Ranges": "bytes",
          "Content-Length": String(buf.length),
        });
        res.end(buf);
        return;
      }
    }
    if (req.method === "GET" && url.pathname.startsWith("/depilador-midia/")) {
      const name = url.pathname.slice("/depilador-midia/".length);
      if (name === "video-principal.mp4") {
        const buf = Buffer.from(DEPILADOR_VIDEO_PRINCIPAL, "base64");
        const range = req.headers.range;
        const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range) : null;
        if (m && (m[1] || m[2])) {
          const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2]));
          const end = m[1] && m[2] ? Math.min(buf.length - 1, Number(m[2])) : buf.length - 1;
          if (start <= end && start < buf.length) {
            res.writeHead(206, { "Content-Type": "video/mp4", "Cache-Control": "public, max-age=86400", "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${buf.length}`, "Content-Length": String(end - start + 1) });
            res.end(buf.subarray(start, end + 1));
            return;
          }
        }
        res.writeHead(200, { "Content-Type": "video/mp4", "Cache-Control": "public, max-age=86400", "Accept-Ranges": "bytes", "Content-Length": String(buf.length) });
        res.end(buf);
        return;
      }
      const key = name.replace(/\.webp$/, "");
      const photo = DEPILADOR_MIDIA_DETALHADA[key];
      if (photo) {
        res.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400" });
        res.end(Buffer.from(photo, "base64"));
        return;
      }
    }
    if (req.method === "GET" && url.pathname === "/cash-register.mp3") {
      res.writeHead(200, {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      res.end(Buffer.from(CASH_REGISTER_MP3_BASE64, "base64"));
      return;
    }
    if (req.method === "GET" && url.pathname in PWA_ICON_ROUTES) {
      const icon = PWA_ICON_ROUTES[url.pathname]!;
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      res.end(pwaIconPng(icon.size, icon.maskable, icon.badge, icon.transparent));
      return;
    }
    if (req.method === "POST" && url.pathname.startsWith("/webhooks/appmax/")) {
      const token = decodeURIComponent(url.pathname.slice("/webhooks/appmax/".length));
      let body: unknown = {};
      try { body = JSON.parse(await readBody(req)); } catch { body = {}; }
      try {
        const r = await handleAppmaxWebhook(createCtx(), token, body);
        sendJson(res, r.ok ? 200 : 401, r);
      } catch (e) {
        console.error("[appmax webhook]", e instanceof Error ? e.message : e);
        sendJson(res, 500, { ok: false });
      }
      return;
    }
    if (req.method === "POST" && url.pathname.startsWith("/webhooks/pagarme/")) {
      const token = decodeURIComponent(url.pathname.slice("/webhooks/pagarme/".length));
      let body: unknown = {};
      try { body = JSON.parse(await readBody(req)); } catch { body = {}; }
      try {
        const r = await handlePagarmeWebhook(createCtx(), token, body);
        sendJson(res, r.ok ? 200 : 401, r);
      } catch (e) {
        console.error("[pagarme webhook]", e instanceof Error ? e.message : e);
        sendJson(res, 500, { ok: false });
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/webhooks/paypal") {
      let body: unknown = {};
      try { body = JSON.parse(await readBody(req)); } catch { body = {}; }
      try {
        const r = await handlePayPalWebhook(createCtx(), body);
        sendJson(res, r.ok ? 200 : 401, r);
      } catch (e) {
        console.error("[paypal webhook]", e instanceof Error ? e.message : e);
        sendJson(res, 500, { ok: false });
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/webhooks/stripe") {
      const raw = await readBody(req);
      try {
        const r = await handleStripeWebhook(createCtx(), raw, String(req.headers["stripe-signature"] ?? ""));
        sendJson(res, r.ok ? 200 : 401, r);
      } catch (e) {
        console.error("[stripe webhook]", e instanceof Error ? e.message : e);
        sendJson(res, 500, { ok: false });
      }
      return;
    }
    if ((req.method === "GET" || req.method === "POST") && url.pathname === "/unsubscribe") {
      const token = url.searchParams.get("token") ?? "";
      const r = token ? await handleEmailUnsubscribe(createCtx(), token) : { ok: false, locale: "pt" as const };
      const msg = r.locale === "en"
        ? (r.ok ? "You have been unsubscribed from VF Shop offer emails. Order emails will still be sent." : "This unsubscribe link is invalid or expired.")
        : r.locale === "es"
          ? (r.ok ? "Tu baja de los e-mails de ofertas de VF Shop fue registrada. Los e-mails de pedidos seguirán llegando." : "Este enlace de baja no es válido o venció.")
          : (r.ok ? "Seu descadastro dos e-mails de ofertas da VF Shop foi registrado. E-mails de pedido continuam sendo enviados." : "Este link de descadastro é inválido ou venceu.");
      res.writeHead(r.ok ? 200 : 400, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body style="font-family:Arial,sans-serif;max-width:560px;margin:40px auto;padding:16px;color:#1e293b"><h2 style="color:#0b7ab8">VF Shop</h2><p>${msg}</p><p><a href="https://vf-shop-zmeb.onrender.com">vf-shop-zmeb.onrender.com</a></p></body></html>`);
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/actions") {
      await handleActions(req, res);
      return;
    }
    if (req.method === "GET" && (url.pathname.startsWith("/media-en/") || url.pathname.startsWith("/media-es/"))) {
      const isEs = url.pathname.startsWith("/media-es/");
      const name = decodeURIComponent(url.pathname.slice(isEs ? "/media-es/".length : "/media-en/".length));
      const media = (isEs ? MEDIA_ES[name] : MEDIA_EN[name] ?? MEDIA_EN_VIDEO[name]) ?? MEDIA_CATALOG_I18N[name] ?? MEDIA_CATALOG_I18N_2[name] ?? MEDIA_CATALOG_I18N_3[name] ?? MEDIA_PT[name] ?? MEDIA_INCLUDED[name];
      if (!media) { res.writeHead(404); res.end(); return; }
      const data = Buffer.from(media.base64, "base64");
      const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
      if (range) {
        const start = Number(range[1]);
        const end = range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
        res.writeHead(206, { "Content-Type": media.mime, "Content-Range": `bytes ${start}-${end}/${data.length}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1, "Cache-Control": "public, max-age=31536000, immutable" });
        res.end(data.subarray(start, end + 1));
        return;
      }
      res.writeHead(200, { "Content-Type": media.mime, "Accept-Ranges": "bytes", "Content-Length": data.length, "Cache-Control": "public, max-age=31536000, immutable" });
      res.end(data);
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/blobs/")) {
      const key = decodeURIComponent(url.pathname.slice("/blobs/".length));
      const found = await readBlobMeta(key);
      if (!found) {
        res.writeHead(404);
        res.end();
        return;
      }
      // O tipo vem do banco (guardado no upload); a extensão é só reserva
      // para arquivos antigos que só existem no disco.
      res.writeHead(200, {
        "Content-Type":
          found.mime !== "application/octet-stream"
            ? found.mime
            : (MIME[extname(key)] ?? "application/octet-stream"),
        // Mídia enviada pelo Admin: o navegador pode guardar em cache —
        // o nome da chave muda a cada upload, então não há risco de
        // versão velha.
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      res.end(found.data);
      return;
    }
    if (req.method === "GET") {
      await serveStatic(req, res);
      return;
    }
    res.writeHead(405);
    res.end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: { message: "Erro interno do servidor." } });
  }
});

async function ensureSchema(): Promise<void> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.warn("[vf-shop] DATABASE_URL não configurada — actions vão falhar até configurar o banco.");
    return;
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
    console.log("[vf-shop] Tabelas do Postgres conferidas/criadas.");
  } catch (e) {
    console.error(
      "[vf-shop] Não foi possível criar as tabelas no Postgres:",
      e instanceof Error ? e.message : e,
    );
  } finally {
    await pool.end();
  }
}

await ensureSchema();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`[vf-shop] Ouvindo em http://0.0.0.0:${PORT}`);
  // Avaliações reais da CJ: com chave salva e fornecedor ligado no
  // Admin, importa automática no máximo 1x por dia (marcador no banco),
  // sem duplicar. Sem chave, a rotina não faz nada. A primeira
  // conferência espera 1 minuto para não pesar a abertura da loja;
  // depois confere a cada 6 horas (o marcador limita a 1x/dia).
  // Webhook da Appmax: com a Appmax ligada e as credenciais salvas no
  // Admin, o servidor confere/cadastra o webhook usando a configuração
  // do banco ao vivo, sem expor segredo. Se a API não permitir esse
  // cadastro, o diagnóstico fica em /healthz/appmax-webhook.
  const appmaxWebhookTimer = setTimeout(() => {
    void ensureAppmaxWebhookRegistration()
      .then((result) => console.log(`[appmax webhook cadastro] ${result.state}: ${result.message}`))
      .catch((e) => console.error("[appmax webhook cadastro]", e instanceof Error ? e.message : e));
  }, 10_000);
  appmaxWebhookTimer.unref?.();
  // Reconciliação Appmax: reconsulta a API oficial para pedidos
  // recentes ainda não aprovados (Pix pago com webhook perdido não
  // fica preso em "aguardando pagamento"). Primeira conferência logo
  // após subir — é ela que destrava pedido pago antes do deploy — e
  // depois a cada 3 minutos, com throttle interno de 1 minuto.
  const appmaxReconcileTimer = setTimeout(() => {
    void runAppmaxReconciliation(createCtx(), true)
      .then((result) => console.log(`[appmax reconciliacao abertura] ${result}`))
      .catch((e) => console.error("[appmax reconciliacao abertura]", e instanceof Error ? e.message : e));
    const appmaxReconcileInterval = setInterval(
      () => void runAppmaxReconciliation(createCtx()),
      3 * 60 * 1000,
    );
    appmaxReconcileInterval.unref?.();
  }, 15_000);
  appmaxReconcileTimer.unref?.();
  const cjTimer = setTimeout(() => {
    void runCjReviewsAutoImport(createCtx());
    const cjInterval = setInterval(
      () => void runCjReviewsAutoImport(createCtx()),
      6 * 60 * 60 * 1000,
    );
    cjInterval.unref?.();
  }, 60_000);
  cjTimer.unref?.();
  // Remarketing por e-mail: confere a cada hora; desligado ou sem SMTP
  // no Admin, a rotina não faz nada. Antidup/limites no servidor.
  const remarketingTimer = setTimeout(() => {
    void runEmailRemarketing(createCtx()).catch((e) => console.error("[remarketing]", e instanceof Error ? e.message : e));
    const remarketingInterval = setInterval(
      () => void runEmailRemarketing(createCtx()).catch((e) => console.error("[remarketing]", e instanceof Error ? e.message : e)),
      60 * 60 * 1000,
    );
    remarketingInterval.unref?.();
  }, 5 * 60_000);
  remarketingTimer.unref?.();
});
