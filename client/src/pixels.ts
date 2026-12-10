// Pixels de anúncio da VF Shop — Meta (Facebook), Google Ads e TikTok.
//
// Os IDs são configurados no Admin (Anúncios / Pixels) e salvos nas
// settings; sem ID preenchido, nada é carregado. Tudo aqui é
// best-effort: se o navegador bloquear o script (adblock etc.), a loja
// continua funcionando normalmente — nenhum erro vaza para o cliente.
//
// - PageView: disparado em cada mudança de página (App.tsx).
// - Purchase: disparado uma vez por pedido, na página de pedido
//   confirmado (Tracking.tsx), com valor em R$ e moeda BRL (o total do
//   pedido é guardado em centavos de real).
//
// Regras de formato dos IDs (iguais às do servidor, em
// server/src/actions.ts > validateAdPixels):
// - Meta Pixel: só números, ex.: 123456789012345.
// - Google Ads / Google Tag: AW- + números (AW-123456789) ou G- +
//   letras e números (G-ABC1234567).
// - TikTok Pixel: letras e números, ex.: C1234567890123456.

export type AdPixels = {
  metaPixelId: string;
  googleAdsId: string;
  tiktokPixelId: string;
};

export const EMPTY_PIXELS: AdPixels = {
  metaPixelId: "",
  googleAdsId: "",
  tiktokPixelId: "",
};

// ---------------------------------------------------------------------------
// Consentimento de cookies (LGPD): os pixels só carregam e só disparam
// eventos DEPOIS que o visitante aceitar os cookies no banner. Sem
// aceite (ou com recusa), nenhum script de anúncio é carregado e nenhum
// evento é enviado. A escolha fica salva em localStorage e pode ser
// mudada no rodapé ("Preferências de cookies").
// ---------------------------------------------------------------------------

export const COOKIE_CONSENT_KEY = "vf-cookie-consent";

export type CookieConsent = "accepted" | "declined" | null;

export function getCookieConsent(): CookieConsent {
  try {
    const v = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (v === "accepted" || v === "declined") return v;
    return null;
  } catch {
    return null;
  }
}

export function setCookieConsent(v: "accepted" | "declined"): void {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, v);
  } catch {
    /* storage unavailable */
  }
}

export function clearCookieConsent(): void {
  try {
    localStorage.removeItem(COOKIE_CONSENT_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Só com aceite explícito os pixels podem carregar. */
export function hasCookieConsent(): boolean {
  return getCookieConsent() === "accepted";
}

/** Validação de formato de cada ID; devolve o erro por campo ("" = ok). */
export function validateAdPixels(p: AdPixels): {
  metaPixelId: string;
  googleAdsId: string;
  tiktokPixelId: string;
} {
  const out = { metaPixelId: "", googleAdsId: "", tiktokPixelId: "" };
  const meta = p.metaPixelId.trim();
  if (meta && !/^\d{5,20}$/.test(meta)) {
    out.metaPixelId =
      "ID do Meta Pixel inválido: use só números (ex.: 123456789012345).";
  }
  const g = p.googleAdsId.trim();
  if (g && !/^(AW-\d{5,12}|G-[A-Z0-9]{5,15})$/i.test(g)) {
    out.googleAdsId =
      "ID do Google Ads inválido: use AW- seguido de números (ex.: AW-123456789) ou G- seguido de letras e números (ex.: G-ABC1234567).";
  }
  const tt = p.tiktokPixelId.trim();
  if (tt && !/^[A-Za-z0-9]{8,32}$/.test(tt)) {
    out.tiktokPixelId =
      "ID do Pixel do TikTok inválido: use letras e números (ex.: C1234567890123456).";
  }
  return out;
}

type GtagFn = (...args: unknown[]) => void;
type FbqFn = (...args: unknown[]) => void;
type TtqFn = { page: () => void; track: (event: string, params?: Record<string, unknown>) => void; load: (id: string) => void };

declare global {
  interface Window {
    fbq?: FbqFn & { loaded?: boolean };
    gtag?: GtagFn;
    dataLayer?: unknown[];
    ttq?: TtqFn;
  }
}

function loadScript(src: string, id: string): boolean {
  try {
    if (document.getElementById(id)) return false;
    const s = document.createElement("script");
    s.id = id;
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
    return true;
  } catch {
    return false;
  }
}

const loaded = {
  meta: new Set<string>(),
  google: new Set<string>(),
  tiktok: new Set<string>(),
};

/** Normaliza um ou vários conjuntos de pixels (loja + afiliado). */
function asPixelList(pixels: AdPixels | AdPixels[]): AdPixels[] {
  return Array.isArray(pixels) ? pixels : [pixels];
}

/** Carrega os scripts dos pixels configurados (só uma vez por ID).
 *  Aceita vários conjuntos (ex.: pixels da loja + pixels do afiliado
 *  do link): cada ID distinto é carregado e recebe os eventos.
 *  Sem aceite de cookies, não carrega nada (ver getCookieConsent). */
export function initAdPixels(pixels: AdPixels | AdPixels[]): void {
  try {
    if (!hasCookieConsent()) return;
    for (const set of asPixelList(pixels)) {
      const meta = set.metaPixelId.trim();
      if (meta && !loaded.meta.has(meta)) {
        loaded.meta.add(meta);
        // Snippet oficial do Meta Pixel (fbevents.js).
        const w = window as unknown as Record<string, unknown>;
        if (!w.fbq) {
          const fbq = ((...args: unknown[]) => {
            const q = (fbq as unknown as { queue?: unknown[][] }).queue ?? [];
            q.push(args);
            (fbq as unknown as { queue?: unknown[][] }).queue = q;
          }) as FbqFn;
          (fbq as unknown as { queue?: unknown[][] }).queue = [];
          w.fbq = fbq;
        }
        loadScript(
          "https://connect.facebook.net/en_US/fbevents.js",
          "vf-meta-pixel",
        );
        window.fbq?.("init", meta);
      }
      const google = set.googleAdsId.trim();
      if (google && !loaded.google.has(google)) {
        loaded.google.add(google);
        window.dataLayer = window.dataLayer ?? [];
        const gtag: GtagFn = (...args: unknown[]) => {
          (window.dataLayer as unknown[]).push(args);
        };
        window.gtag = window.gtag ?? gtag;
        loadScript(
          `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(google)}`,
          `vf-google-tag-${google}`,
        );
        window.gtag?.("js", new Date());
        window.gtag?.("config", google);
      }
      const tiktok = set.tiktokPixelId.trim();
      if (tiktok && !loaded.tiktok.has(tiktok)) {
        loaded.tiktok.add(tiktok);
        // Snippet oficial do TikTok Pixel: ttq é uma fila — cada chamada
        // empilha [método, ...args] e o events.js processa a fila ao
        // carregar. É o mesmo padrão do código de instalação do TikTok.
        const w = window as unknown as Record<string, unknown>;
        if (!w.ttq) {
          const methods = ["page", "track", "identify", "ready"];
          const ttq = [] as unknown as TtqFn & unknown[];
          for (const m of methods) {
            (ttq as unknown as Record<string, unknown>)[m] =
              (...args: unknown[]) => {
                (ttq as unknown as unknown[]).push([m, ...args]);
                return ttq;
              };
          }
          (ttq as unknown as Record<string, unknown>).load = (id: string) => {
            loadScript(
              `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(id)}`,
              `vf-tiktok-pixel-${id}`,
            );
          };
          w.ttq = ttq;
        }
        (window.ttq as unknown as { load?: (id: string) => void })?.load?.(tiktok);
      }
    }
  } catch {
    /* pixel nunca pode quebrar a loja */
  }
}

/** PageView em todos os pixels configurados (cada mudança de página). */
export function trackPageView(pixels: AdPixels | AdPixels[]): void {
  try {
    initAdPixels(pixels);
    const list = asPixelList(pixels);
    if (list.some((p) => p.metaPixelId.trim())) window.fbq?.("track", "PageView");
    if (list.some((p) => p.googleAdsId.trim())) {
      window.gtag?.("event", "page_view", {
        page_path: window.location.hash || "/",
      });
    }
    if (list.some((p) => p.tiktokPixelId.trim())) window.ttq?.page();
  } catch {
    /* ignorar */
  }
}

/** Compra confirmada: valor em reais, moeda BRL, nº do pedido. */
export function trackPurchase(
  pixels: AdPixels | AdPixels[],
  opts: { valueBRL: number; currency?: string; transactionId: string },
): void {
  try {
    initAdPixels(pixels);
    const list = asPixelList(pixels);
    const value = Math.round(opts.valueBRL * 100) / 100;
    const currency = opts.currency ?? "BRL";
    if (list.some((p) => p.metaPixelId.trim())) {
      window.fbq?.("track", "Purchase", { value, currency });
    }
    if (list.some((p) => p.googleAdsId.trim())) {
      // Google Tag (G-): evento purchase; Google Ads (AW-): o mesmo
      // evento purchase é enviado para a tag configurada. A contagem
      // como conversão no Google Ads depende da conversão configurada
      // na conta (o Admin pede o ID da tag de conversão).
      window.gtag?.("event", "purchase", {
        transaction_id: opts.transactionId,
        value,
        currency,
      });
    }
    if (list.some((p) => p.tiktokPixelId.trim())) {
      window.ttq?.track("Purchase", {
        value,
        currency,
        content_id: opts.transactionId,
      });
    }
  } catch {
    /* ignorar */
  }
}

/** Cadastro no popup de boas-vindas: Lead / CompleteRegistration.
 *  Só dispara com aceite de cookies (initAdPixels é a trava). */
export function trackLead(pixels: AdPixels | AdPixels[]): void {
  try {
    initAdPixels(pixels);
    const list = asPixelList(pixels);
    if (list.some((p) => p.metaPixelId.trim())) {
      window.fbq?.("track", "Lead");
      window.fbq?.("track", "CompleteRegistration");
    }
    if (list.some((p) => p.googleAdsId.trim())) {
      window.gtag?.("event", "generate_lead");
    }
    if (list.some((p) => p.tiktokPixelId.trim())) {
      window.ttq?.track("CompleteRegistration");
    }
  } catch {
    /* ignorar */
  }
}
