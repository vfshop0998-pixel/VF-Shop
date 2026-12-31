// VF Shop em formato de aplicativo instalável (PWA).
//
// Manifesto, service worker, tela sem internet e ícones são gerados por
// código aqui no servidor: o push de arquivos do projeto não sobe
// binários novos, então nenhum PNG precisa existir no repositório.
// O ícone usa o símbolo oficial aprovado da VF Shop (sacola VF azul
// com seta verde), em PNG nos tamanhos que o Android/Chrome pede.

import { deflateSync } from "node:zlib";
import {
  VF_SHOP_BADGE_96,
  VF_SHOP_ICON_180,
  VF_SHOP_ICON_192,
  VF_SHOP_ICON_512,
  VF_SHOP_ICON_MASKABLE_512,
} from "./brand-icons";

export const PWA_MANIFEST = {
  name: "VF Shop",
  short_name: "VF Shop",
  description: "VF Shop",
  lang: "pt-BR",
  dir: "ltr",
  id: "/",
  start_url: "/?source=app",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  background_color: "#ffffff",
  theme_color: "#07507e",
  categories: ["shopping", "lifestyle"],
  icons: [
    { src: "/icons/icon-192-vf7.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512-vf7.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/icon-maskable-512-vf7.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
  shortcuts: [
    {
      name: "Oferta do dia",
      short_name: "Oferta do dia",
      url: "/#/",
      icons: [{ src: "/icons/icon-192-vf7.png", sizes: "192x192", type: "image/png" }],
    },
    {
      name: "Rastrear pedido",
      short_name: "Rastrear",
      url: "/#/rastrear",
      icons: [{ src: "/icons/icon-192-vf7.png", sizes: "192x192", type: "image/png" }],
    },
    {
      name: "Painel do afiliado",
      short_name: "Afiliado",
      url: "/#/afiliado",
      icons: [{ src: "/icons/icon-192-vf7.png", sizes: "192x192", type: "image/png" }],
    },
    {
      name: "Admin VF Shop",
      short_name: "Admin",
      url: "/#/admin",
      icons: [{ src: "/icons/icon-192-vf7.png", sizes: "192x192", type: "image/png" }],
    },
  ],
};

export const PWA_OFFLINE_HTML = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#07507e" />
    <title>VF Shop — sem internet</title>
    <style>
      body { margin:0; min-height:100dvh; display:grid; place-items:center; font-family:system-ui,-apple-system,"Segoe UI",sans-serif; background:#fff; color:#0f2436; padding:24px; box-sizing:border-box; text-align:center; }
      img { width:96px; height:96px; border-radius:22px; }
      h1 { font-size:22px; margin:18px 0 8px; }
      p { margin:0 auto 20px; max-width:340px; line-height:1.5; color:#476173; }
      button { border:0; border-radius:12px; background:#3483fa; color:#fff; font-size:16px; font-weight:700; padding:14px 22px; cursor:pointer; }
    </style>
  </head>
  <body>
    <main>
      <img src="/icons/icon-192-vf7.png" alt="VF Shop" />
      <h1>Você está sem internet</h1>
      <p>A VF Shop precisa de conexão para mostrar preços e finalizar a compra com segurança. Confira sua internet e tente de novo.</p>
      <button type="button" onclick="location.reload()">Tentar novamente</button>
    </main>
  </body>
</html>
`;

// Service worker: guarda só a casca da loja (página, arquivos com hash,
// ícones e tela offline). Produto, preço, pedido e checkout vêm sempre
// da rede (/api/ nunca entra em cache), então nada velho é vendido
// como se fosse atual.
export const PWA_SERVICE_WORKER = `
const CACHE = "vf-shop-shell-v28";
const SHELL = [
  "/",
  "/index.html",
  "/manifest.webmanifest?v=vf7",
  "/offline.html",
  "/icons/icon-192-vf7.png",
  "/icons/icon-512-vf7.png",
  "/icons/icon-maskable-512-vf7.png",
  "/icons/apple-touch-icon-vf7.png",
  "/icons/badge-96-vf7.png",
  "/icons/transparent-96-vf7.png",
  "/cash-register.mp3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // Um arquivo que falhe não pode derrubar a instalação inteira:
      // sem service worker ativo não chega notificação nenhuma.
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// Notificação de venda: mostra título/corpo que o servidor mandou e,
// ao tocar, abre o Admin (pedidos) no aplicativo.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "VF Shop — nova venda";
  // Som de caixa registradora: Web Push não tem som personalizado com
  // aplicativo fechado (Android usa som do canal/sistema). Com o
  // aplicativo aberto, avisamos a página para tocar o som da caixa registradora.
  const soundPromise =
    data.sound === "cash-register"
      ? clients
          .matchAll({ type: "window", includeUncontrolled: true })
          .then((list) => {
            for (const client of list) {
              client.postMessage({ type: "VF_CASH_REGISTER_SOUND" });
            }
          })
          .catch(() => {})
      : Promise.resolve();
  event.waitUntil(
    Promise.all([
      soundPromise,
      self.registration.showNotification(title, {
      body: data.body || "",
      // Ícone grande transparente de propósito: sem "icon", o Chrome
      // Android gera automaticamente um ícone à direita (segunda
      // logomarca). Com PNG transparente, esse espaço fica vazio e só
      // restam o ícone do aplicativo à esquerda e o badge.
      icon: "/icons/transparent-96-vf7.png",
      // Badge da barra de status: silhueta transparente da bolsinha.
      // Ícone colorido com fundo branco opaco vira quadradinho branco
      // no Android, que usa só o canal alfa do badge.
      badge: "/icons/badge-96-vf7.png",
        tag: data.tag || "vf-shop-venda",
        // Sem renotify, uma notificação com a mesma tag substitui a
        // anterior em silêncio (sem banner, som nem vibração) — o
        // teste repetido parecia "não chegar".
        renotify: true,
        // Fixa: não some sozinha da tela; fica até o Flavio tocar
        // nela ou dispensar. Onde o Android ignora requireInteraction,
        // ela continua na gaveta de notificações até ser dispensada —
        // o sistema não deixa site criar notificação impossível de
        // apagar, e tocar nela abre o Admin.
        requireInteraction: true,
        timestamp: Date.now(),
        silent: false,
        vibrate: data.sound === "cash-register" ? [90, 45, 90] : undefined,
        data: { url: data.url || "/#/admin" },
      }),
    ])
  );
});

// O navegador pode trocar a inscrição (pushsubscriptionchange):
// reinscreve com a mesma chave e avisa o servidor do endereço novo,
// para o aparelho continuar recebendo venda sem ninguém precisar
// abrir o Admin ou ativar de novo depois de uma atualização.
self.addEventListener("pushsubscriptionchange", (event) => {
  const oldSub = event.oldSubscription || null;
  const key = oldSub && oldSub.options
    ? oldSub.options.applicationServerKey
    : null;
  event.waitUntil(
    (async () => {
      try {
        const sub =
          event.newSubscription ||
          (await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key || undefined,
          }));
        const json = sub && sub.toJSON ? sub.toJSON() : null;
        if (!oldSub || !json || !json.endpoint || !json.keys) return;
        // A loja pode estar acordando (Render grátis dorme): tenta de
        // novo algumas vezes antes de desistir, senão a inscrição nova
        // nunca chega ao servidor e a notificação "some" até o Admin
        // ser aberto de novo.
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            const res = await fetch("/api/actions", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "renewPushSubscription",
                args: {
                  oldEndpoint: oldSub.endpoint,
                  endpoint: json.endpoint,
                  p256dh: json.keys.p256dh,
                  auth: json.keys.auth,
                },
              }),
            });
            if (res.ok) return;
          } catch (e) {}
          await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
        }
      } catch (e) {
        // Se a renovação falhar, o painel regrava sozinho ao abrir.
      }
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/#/admin";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Dados da loja (produto, preço, pedido, checkout): sempre da rede.
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put("/index.html", copy));
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (await cache.match("/index.html")) || (await cache.match("/offline.html"));
        })
    );
    return;
  }

  // Arquivos com hash no nome e ícones: cache primeiro (nunca mudam).
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then((cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
      )
    );
    return;
  }

  // Resto (mídia enviada pelo Admin etc.): rede primeiro, cache de reserva.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
`;

// ---------------------------------------------------------------------------
// Ícone PNG oficial da VF Shop (símbolo VF azul/verde aprovado)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = (CRC_TABLE[(c ^ (buf[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

type RGBA = [number, number, number, number];
const WHITE: RGBA = [255, 255, 255, 255];
const BLUE: RGBA = [11, 122, 184, 255]; // azul da sacola da logo
const ORANGE: RGBA = [245, 130, 32, 255]; // laranja do raio/SHOP

function insideRoundedRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function insidePolygon(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i] ?? [0, 0];
    const [xj, yj] = pts[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const BOLT: [number, number][] = [
  [0.56, 0.39],
  [0.37, 0.63],
  [0.485, 0.63],
  [0.425, 0.79],
  [0.635, 0.545],
  [0.515, 0.545],
];

function badgePixel(u: number, v: number): RGBA {
  // Silhueta monocromática com fundo transparente: sacola cheia com o
  // raio vazado. O Android tinge o badge e usa só o alfa; fundo
  // transparente é o que faz a bolsinha aparecer na barra de status
  // em vez de um quadrado branco.
  const x = 0.5 + (u - 0.5) / 0.92;
  const y = 0.5 + (v - 0.5) / 0.92;
  const handleDist = Math.hypot(x - 0.5, y - 0.315);
  if (y <= 0.33 && handleDist >= 0.105 && handleDist <= 0.155) return WHITE;
  if (insideRoundedRect(x, y, 0.21, 0.295, 0.79, 0.85, 0.11)) {
    return insidePolygon(x, y, BOLT) ? [0, 0, 0, 0] : WHITE;
  }
  return [0, 0, 0, 0];
}

function iconPixel(u: number, v: number, maskable: boolean): RGBA {
  // Maskable: conteúdo dentro da zona segura (80% centrais).
  const s = maskable ? 0.8 : 1;
  const x = 0.5 + (u - 0.5) / s;
  const y = 0.5 + (v - 0.5) / s;
  // Alça da sacola (arco superior).
  const handleDist = Math.hypot(x - 0.5, y - 0.315);
  if (y <= 0.33 && handleDist >= 0.105 && handleDist <= 0.155) return BLUE;
  // Corpo da sacola.
  if (insideRoundedRect(x, y, 0.21, 0.295, 0.79, 0.85, 0.11)) {
    return insidePolygon(x, y, BOLT) ? ORANGE : BLUE;
  }
  return WHITE;
}

const iconCache = new Map<string, Buffer>();

export function pwaIconPng(size: number, maskable = false, badge = false, transparent = false): Buffer {
  if (!transparent) {
    if (badge) return Buffer.from(VF_SHOP_BADGE_96, "base64");
    if (maskable) return Buffer.from(VF_SHOP_ICON_MASKABLE_512, "base64");
    if (size <= 180) return Buffer.from(VF_SHOP_ICON_180, "base64");
    if (size <= 192) return Buffer.from(VF_SHOP_ICON_192, "base64");
    return Buffer.from(VF_SHOP_ICON_512, "base64");
  }
  const key = `${size}:${transparent ? "transparent" : badge ? "badge" : maskable ? "maskable" : "any"}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const raw = Buffer.alloc(size * (1 + size * 4));
  let p = 0;
  for (let row = 0; row < size; row++) {
    raw[p++] = 0; // filtro: nenhum
    for (let col = 0; col < size; col++) {
      // 2x2 de supersampling para borda suave.
      let r = 0, g = 0, b = 0, a = 0;
      for (const dy of [0.25, 0.75]) {
        for (const dx of [0.25, 0.75]) {
          const px = transparent
            ? ([0, 0, 0, 0] as RGBA)
            : badge
              ? badgePixel((col + dx) / size, (row + dy) / size)
              : iconPixel((col + dx) / size, (row + dy) / size, maskable);
          r += px[0]; g += px[1]; b += px[2]; a += px[3];
        }
      }
      raw[p++] = Math.round(r / 4);
      raw[p++] = Math.round(g / 4);
      raw[p++] = Math.round(b / 4);
      raw[p++] = Math.round(a / 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  iconCache.set(key, png);
  return png;
}

export const PWA_ICON_ROUTES: Record<
  string,
  { size: number; maskable?: boolean; badge?: boolean; transparent?: boolean }
> = {
  "/icons/icon-192-vf7.png": { size: 192 },
  "/icons/icon-512-vf7.png": { size: 512 },
  "/icons/icon-maskable-512-vf7.png": { size: 512, maskable: true },
  "/icons/apple-touch-icon-vf7.png": { size: 180 },
  "/icons/badge-96-vf7.png": { size: 96, badge: true },
  "/icons/transparent-96-vf7.png": { size: 96, transparent: true },
  // Versões anteriores mantidas como rota de compatibilidade, mas
  // servindo o ícone normal atual (sem chapéuzinho de Natal). A vf7
  // existe para o celular buscar o ícone novo sem reaproveitar o
  // cache antigo com chapéuzinho.
  "/icons/icon-192-vf6.png": { size: 192 },
  "/icons/icon-512-vf6.png": { size: 512 },
  "/icons/icon-maskable-512-vf6.png": { size: 512, maskable: true },
  "/icons/apple-touch-icon-vf6.png": { size: 180 },
  "/icons/badge-96-vf6.png": { size: 96, badge: true },
  "/icons/transparent-96-vf6.png": { size: 96, transparent: true },
  "/icons/icon-192-vf5.png": { size: 192 },
  "/icons/icon-512-vf5.png": { size: 512 },
  "/icons/icon-maskable-512-vf5.png": { size: 512, maskable: true },
  "/icons/apple-touch-icon-vf5.png": { size: 180 },
  "/icons/badge-96-vf5.png": { size: 96, badge: true },
  "/icons/transparent-96-vf5.png": { size: 96, transparent: true },
  // Rotas antigas mantidas só como compatibilidade; manifesto, HTML e
  // service worker apontam para as URLs versionadas acima para o Chrome
  // não reaproveitar o ícone antigo guardado com cache immutable.
  "/icons/icon-192.png": { size: 192 },
  "/icons/icon-512.png": { size: 512 },
  "/icons/icon-maskable-512.png": { size: 512, maskable: true },
  "/icons/apple-touch-icon.png": { size: 180 },
  "/icons/badge-96.png": { size: 96, badge: true },
  "/icons/transparent-96.png": { size: 96, transparent: true },
};
