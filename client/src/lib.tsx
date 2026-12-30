import { useEffect, useRef, useState, type ReactNode, type TouchEvent as ReactTouchEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, Lock, BadgeCheck, Star, ChevronLeft, Truck, X, RotateCcw, Award, Zap, MoveHorizontal, Flame, Download, Check, MessageSquare, Bot, Send, Menu, Search, ShoppingBag } from "lucide-react";
import { translate, useLocale, type Locale } from "./i18n";
import {
  canInstallWithPrompt,
  isIOS,
  isStandaloneApp,
  onInstallAvailabilityChange,
  promptInstall,
} from "./pwa";
import { api, type ApiResponse } from "./api";
import { APP_COUPON_CODE, CouponReveal } from "./WelcomePopup";
import { VF_SHOP_LOGO } from "./logo";
import heroImg from "./assets/product-hero.jpg";
import vsImg from "./assets/vs-clean.jpg";
import speedsImg from "./assets/speeds.jpg";
import batteryImg from "./assets/battery.jpg";
import headsImg from "./assets/heads-9in1.jpg";
import rotationImg from "./assets/rotation.jpg";
import sizesImg from "./assets/sizes.jpg";
import usesImg from "./assets/uses.jpg";
import specsImg from "./assets/specs.jpg";
import beforeImg from "./assets/before.jpg";
import afterImg from "./assets/after.jpg";
import tileBeforeImg from "./assets/tile-before.jpg";
import tileAfterImg from "./assets/tile-after.jpg";
import glassBeforeImg from "./assets/glass-before.jpg";
import glassAfterImg from "./assets/glass-after.jpg";
import floorBeforeImg from "./assets/floor-before.jpg";
import floorAfterImg from "./assets/floor-after.jpg";
import wheelBeforeImg from "./assets/wheel-before.jpg";
import wheelAfterImg from "./assets/wheel-after.jpg";
import seatBeforeImg from "./assets/seat-before.jpg";
import seatAfterImg from "./assets/seat-after.jpg";
import sofaBeforeImg from "./assets/sofa-before.jpg";
import sofaAfterImg from "./assets/sofa-after.jpg";
import engineBeforeImg from "./assets/engine-before.jpg";
import engineAfterImg from "./assets/engine-after.jpg";
import demoGif from "./assets/demo.gif";

/** Product demo video supplied by the owner (26s, scrubber in action). */
export const PRODUCT_VIDEO = "/media-en/product-video-pt-v3.mp4";
export const PRODUCT_VIDEO_POSTER = "/media-en/product-video-pt-v3-poster.jpg";
import review1 from "./assets/review-1.webp";
import review2 from "./assets/review-2.webp";
import review3 from "./assets/review-3.webp";
import review4 from "./assets/review-4.webp";
import review5 from "./assets/review-5.webp";
import review6 from "./assets/review-6.webp";
import review7 from "./assets/review-7.webp";
import review8 from "./assets/review-8.png";
import review9 from "./assets/review-9.webp";
import review10 from "./assets/review-10.webp";
import review11 from "./assets/review-11.webp";
import review12 from "./assets/review-12.webp";
import review13 from "./assets/review-13.webp";
import review14 from "./assets/review-14.webp";
import review15 from "./assets/review-15.webp";
import review16 from "./assets/review-16.webp";
import reviewVideo1 from "./assets/review-video-1.mp4";
import reviewVideo1Poster from "./assets/review-video-1-poster.jpg";
import reviewVideo2 from "./assets/review-video-2.mp4";
import reviewVideo2Poster from "./assets/review-video-2-poster.jpg";
import reviewVideo3 from "./assets/review-video-3.mp4";
import reviewVideo3Poster from "./assets/review-video-3-poster.jpg";
import reviewVideo4 from "./assets/review-video-4.mp4";
import reviewVideo4Poster from "./assets/review-video-4-poster.jpg";
import reviewVideo5 from "./assets/review-video-5.mp4";
import reviewVideo5Poster from "./assets/review-video-5-poster.jpg";
import reviewVideo6 from "./assets/review-video-6.mp4";
import reviewVideo6Poster from "./assets/review-video-6-poster.jpg";
import review17 from "./assets/review-17.webp";
import review18 from "./assets/review-18.webp";
import review19 from "./assets/review-19.webp";
import reviewVideo7 from "./assets/review-video-7.mp4";
import reviewVideo7Poster from "./assets/review-video-7-poster.jpg";
import reviewVideo8 from "./assets/review-video-8.mp4";
import reviewVideo8Poster from "./assets/review-video-8-poster.jpg";
import reviewVideo9 from "./assets/review-video-9.mp4";
import reviewVideo9Poster from "./assets/review-video-9-poster.jpg";
import reviewVideo10 from "./assets/review-video-10.mp4";
import reviewVideo10Poster from "./assets/review-video-10-poster.jpg";
import reviewVideo11 from "./assets/review-video-11.mp4";
import reviewVideo11Poster from "./assets/review-video-11-poster.jpg";
import reviewVideo12 from "./assets/review-video-12.mp4";
import reviewVideo12Poster from "./assets/review-video-12-poster.jpg";
import reviewVideo13 from "./assets/review-video-13.mp4";
import reviewVideo13Poster from "./assets/review-video-13-poster.jpg";
import reviewVideo14 from "./assets/review-video-14.mp4";
import reviewVideo14Poster from "./assets/review-video-14-poster.jpg";

/** Customer review photos supplied by the owner (delivered package + box + product in use). */
export const REVIEW_PHOTOS: Record<string, string> = {
  "review-1": review1,
  "review-2": review2,
  "review-3": review3,
  "review-4": review4,
  "review-5": review5,
  "review-6": review6,
  "review-7": review7,
  "review-8": review8,
  "review-9": review9,
  "review-10": review10,
  "review-11": review11,
  "review-12": review12,
  "review-13": review13,
  "review-14": review14,
  "review-15": review15,
  "review-16": review16,
  "review-17": review17,
  "review-18": review18,
  "review-19": review19,
};

/** Customer review videos supplied by the owner (unboxing + in-use clips). */
export const REVIEW_VIDEOS: Record<string, { src: string; poster: string }> = {
  "review-video-1": { src: reviewVideo1, poster: reviewVideo1Poster },
  "review-video-2": { src: reviewVideo2, poster: reviewVideo2Poster },
  "review-video-3": { src: reviewVideo3, poster: reviewVideo3Poster },
  "review-video-4": { src: reviewVideo4, poster: reviewVideo4Poster },
  "review-video-5": { src: reviewVideo5, poster: reviewVideo5Poster },
  "review-video-6": { src: reviewVideo6, poster: reviewVideo6Poster },
  "review-video-7": { src: reviewVideo7, poster: reviewVideo7Poster },
  "review-video-8": { src: reviewVideo8, poster: reviewVideo8Poster },
  "review-video-9": { src: reviewVideo9, poster: reviewVideo9Poster },
  "review-video-10": { src: reviewVideo10, poster: reviewVideo10Poster },
  "review-video-11": { src: reviewVideo11, poster: reviewVideo11Poster },
  "review-video-12": { src: reviewVideo12, poster: reviewVideo12Poster },
  "review-video-13": { src: reviewVideo13, poster: reviewVideo13Poster },
  "review-video-14": { src: reviewVideo14, poster: reviewVideo14Poster },
};

/**
 * Resolves a review's video field to a playable source + poster. Accepts an
 * `asset:review-video-N` reference (owner-supplied clips bundled with the
 * store) or a direct video URL saved in the Admin panel. Several videos can
 * be listed separated by "|" — the first one is used.
 */
export function reviewVideoOf(videoUrl: string): { src: string; poster: string } | null {
  const first = videoUrl.split("|").map((v) => v.trim()).filter(Boolean)[0];
  if (!first) return null;
  if (first.startsWith("asset:")) {
    return REVIEW_VIDEOS[first.slice(6)] ?? null;
  }
  return { src: first, poster: "" };
}

/** Progressive quantity discount: the best (highest) percent whose minQty the quantity reaches. */
/** Frete internacional embutido no preço da escova (Admin > Mercado
 * Internacional, ligado por padrão desde 2026-12-22): fora do Brasil
 * o cliente vê preço único + frete grátis, com o MESMO total de
 * antes (preço + um frete por pedido). Retorna o valor do frete a
 * embutir (centavos de real) ou 0 quando desligado/no Brasil. */
export function brushIntlIncludedCents(
  settings: { brushIntlShippingIncluded?: boolean; intlShippingCents: number },
  isIntl: boolean,
): number {
  return isIntl && settings.brushIntlShippingIncluded !== false
    ? settings.intlShippingCents
    : 0;
}

/** Título/texto da avaliação no idioma do visitante: ES usa a
 * tradução espanhola, EN a inglesa, PT o original. Sem tradução no
 * idioma, cai para a outra tradução (nunca inventa texto). */
export function reviewTitleOf(
  r: { title: string; titleEn?: string; titleEs?: string },
  locale: Locale,
): string {
  if (locale === "es") return r.titleEs || r.titleEn || r.title;
  if (locale === "en") return r.titleEn || r.titleEs || r.title;
  return r.title;
}
export function reviewBodyOf(
  r: { body: string; bodyEn?: string; bodyEs?: string },
  locale: Locale,
): string {
  if (locale === "es") return r.bodyEs || r.bodyEn || r.body;
  if (locale === "en") return r.bodyEn || r.bodyEs || r.body;
  return r.body;
}

export function tierPercentFor(
  tiers: ReadonlyArray<{ minQty: number; percent: number }>,
  qty: number,
): number {
  let best = 0;
  for (const t of tiers) {
    if (qty >= t.minQty && t.percent > best) best = t.percent;
  }
  return best;
}


/** Bolinha com a cor real da opção (PT/EN/ES), para o cliente ver a cor
 *  do produto ao lado do nome — ex.: "Rosa" com bolinha rosa. Sem cor
 *  conhecida no rótulo, não mostra bolinha (nunca inventa cor). */
const COLOR_SWATCHES: Array<[RegExp, string]> = [
  [/preto|black|negro/i, "#1f2937"],
  [/branco|white|blanco|off-white|milky/i, "#ffffff"],
  [/rosa|pink|rosé|rose/i, "#f9a8d4"],
  [/vermelho|red|rojo|vinho|wine|brick/i, "#dc2626"],
  [/azul|blue|royal|navy|celeste/i, "#2563eb"],
  [/verde|green|jade|avocado|army/i, "#16a34a"],
  [/amarelo|yellow|amarillo/i, "#facc15"],
  [/laranja|orange|naranja|coral/i, "#f97316"],
  [/roxo|purple|morado|taro/i, "#9333ea"],
  [/cinza|gray|grey|silver|prata|inox/i, "#9ca3af"],
  [/bege|beige|champagne|custard|apricot|khaki|camel|caramel/i, "#d6b48c"],
  [/marrom|brown|coffee|café|amadeirado|bambu/i, "#92400e"],
];
export function colorSwatches(label: string): string[] {
  const found: string[] = [];
  for (const [re, hex] of COLOR_SWATCHES) {
    if (re.test(label) && !found.includes(hex)) found.push(hex);
    if (found.length >= 2) break;
  }
  return found;
}
export function ColorSwatch({ label }: { label: string }) {
  const colors = colorSwatches(label);
  if (colors.length === 0) return null;
  return (
    <span aria-hidden="true" className="flex shrink-0 -space-x-1">
      {colors.map((c) => (
        <span key={c} className="h-4 w-4 rounded-full border border-black/25 shadow-inner" style={{ backgroundColor: c }} />
      ))}
    </span>
  );
}

/**
 * Seletor de kits em quadradinhos (estilo Velo, nas cores da VF Shop):
 * um cartão quadradinho por kit (1/2/3 unidades), lado a lado, com
 * selo de desconto, total do kit, preço por unidade e economia.
 * Componente único: escova, produto genérico e cópia do afiliado.
 * Só muda a apresentação — a seleção continua chamando onSelect(minQty)
 * e o preço grande/Pix/parcelas/checkout seguem como estavam.
 */
export function KitSelector({
  tiers,
  unitPriceCents,
  activeMinQty,
  onSelect,
  money,
  locale,
  includedShippingCents = 0,
}: {
  tiers: ReadonlyArray<{ minQty: number; percent: number }>;
  unitPriceCents: number;
  activeMinQty: number;
  onSelect: (minQty: number) => void;
  money: (cents: number) => string;
  locale: Locale;
  /** Frete embutido uma vez por pedido (escova na gringa): entra no
   * total do kit sem desconto de kit sobre ele. */
  includedShippingCents?: number;
}) {
  const shown = tiers.slice(0, 3);
  if (!shown.some((t) => t.percent > 0) || unitPriceCents <= 0) return null;
  const bestPercent = Math.max(...shown.map((t) => t.percent));
  return (
    <div className="mt-2" role="group" aria-label={translate(locale, "store.qtyGroupAria")}>
      <div className="mt-1.5 grid grid-cols-3 items-stretch gap-2">
        {shown.map((t) => {
          const productTotal = Math.round(unitPriceCents * t.minQty * (1 - t.percent / 100));
          const total = productTotal + includedShippingCents;
          const unit = Math.round(total / t.minQty);
          const savings = unitPriceCents * t.minQty - productTotal;
          const selected = activeMinQty === t.minQty;
          const isBest = t.percent > 0 && t.percent === bestPercent && t.minQty > 1;
          return (
            <button
              key={t.minQty}
              type="button"
              onClick={() => onSelect(t.minQty)}
              aria-pressed={selected}
              aria-label={translate(locale, t.percent > 0 ? "store.tierAriaDiscount" : "store.tierAria", {
                n: t.minQty,
                u: translate(locale, t.minQty === 1 ? "store.unit" : "store.units"),
                p: t.percent,
              })}
              className={`relative flex min-h-[82px] flex-col items-center justify-center rounded-xl border-2 px-1.5 pb-1.5 pt-2.5 text-center transition ${
                selected
                  ? "border-[var(--accent)] bg-[var(--accent)]/10 shadow-sm"
                  : "border-[var(--border)] bg-[var(--surface,#fff)]"
              }`}
            >
              {t.percent > 0 && (
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-black text-white">
                  −{t.percent}%
                </span>
              )}
              <span
                aria-hidden="true"
                className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                  selected ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-transparent"
                }`}
              >
                <Check size={12} strokeWidth={3.5} />
              </span>
              <span className="font-display text-base font-black leading-tight">
                {translate(locale, "store.kitTake", { n: t.minQty })}
              </span>
              <span className="text-[11px] font-semibold text-[var(--dim)]">
                {t.minQty} {translate(locale, t.minQty === 1 ? "store.unit" : "store.units")}
              </span>
              <span className="font-display mt-1 text-[15px] font-extrabold leading-tight">{money(total)}</span>
              <span className="text-[11px] text-[var(--dim)]">
                {translate(locale, "store.perUnit", { v: money(unit) })}
              </span>
              {savings > 0 && (
                <span className="mt-0.5 text-[11px] font-bold text-emerald-600">
                  {translate(locale, "store.kitSave", { v: money(savings) })}
                </span>
              )}
              {isBest && (
                <span className="mt-1 rounded-full bg-[var(--accent)] px-1.5 py-px text-[10px] font-black uppercase tracking-wide text-white">
                  {translate(locale, "store.kitBestDiscount")}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export type StoreData = ApiResponse<typeof api, "getStore">;
export type Settings = StoreData["settings"];
export type Review = StoreData["reviews"][number];
export type OrderT = NonNullable<ApiResponse<typeof api, "getOrder">["order"]>;

export const ASSETS: Record<string, string> = {
  hero: heroImg,
  included: "/media-en/included-pt.jpg",
  "vs-clean": vsImg,
  speeds: speedsImg,
  battery: batteryImg,
  heads: headsImg,
  rotation: rotationImg,
  sizes: sizesImg,
  uses: usesImg,
  specs: specsImg,
  "demo-gif": demoGif,
  "demo-video": PRODUCT_VIDEO,
  ...REVIEW_PHOTOS,
};

/** Default gallery (owner's uploaded photos) used until Admin adds URLs. */
export const DEFAULT_GALLERY: string[] = [
  heroImg,
  "/media-en/included-pt.jpg",
  headsImg,
  speedsImg,
  batteryImg,
  sizesImg,
  rotationImg,
  usesImg,
  specsImg,
];

export function resolveMedia(content: string): string {
  if (content.startsWith("asset:")) {
    return ASSETS[content.slice(6)] ?? heroImg;
  }
  // Fotos das avaliações do depilador ganharam nitidez em 2026-12-29;
  // a versão na URL evita o celular mostrar a cópia antiga do cache.
  if (content.startsWith("/depilador-avaliacao/") && !content.includes("?")) {
    return `${content}?v=hq-29-12`;
  }
  return content;
}

/** Galeria/vídeo da escova em inglês (2026-12-16): visitante fora do
 * Brasil vê as imagens com texto traduzido e o vídeo EN servidos em
 * /media-en/; Brasil continua com as imagens/vídeo PT originais.
 * Imagem sem texto (hero) é reaproveitada. */
const MEDIA_EN_BY_ASSET: Record<string, string> = {
  included: "/media-en/included-en.jpg",
  heads: "/media-en/heads-en.jpg",
  speeds: "/media-en/speeds-en.jpg",
  battery: "/media-en/battery-en-v2.jpg",
  sizes: "/media-en/sizes-en.jpg",
  rotation: "/media-en/rotation-en-v2.jpg",
  uses: "/media-en/uses-en.jpg",
  specs: "/media-en/specs-en-v2.jpg",
};
/** Galeria da escova em espanhol (2026-12-22): Espanha/hispânicos
 * veem as imagens com texto ES servidas em /media-es/; inglês segue
 * em /media-en/ e Brasil/Portugal nas imagens PT originais. */
const MEDIA_ES_BY_ASSET: Record<string, string> = {
  included: "/media-es/included-es.jpg",
  heads: "/media-es/heads-es.jpg",
  speeds: "/media-es/speeds-es.jpg",
  battery: "/media-es/battery-es.jpg",
  sizes: "/media-es/sizes-es.jpg",
  rotation: "/media-es/rotation-es.jpg",
  uses: "/media-es/uses-es.jpg",
  specs: "/media-es/specs-es.jpg",
};
export function resolveMediaLocale(content: string, locale: Locale): string {
  if (locale !== "pt" && content.startsWith("asset:")) {
    const localized = (locale === "es" ? MEDIA_ES_BY_ASSET : MEDIA_EN_BY_ASSET)[content.slice(6)];
    if (localized) return localized;
  }
  return resolveMedia(content);
}
export const PRODUCT_VIDEO_EN = "/media-en/product-video-en-v3.mp4";
export const PRODUCT_VIDEO_EN_POSTER = "/media-en/product-video-en-v3-poster.jpg";
export const PRODUCT_VIDEO_ES = "/media-es/product-video-es.mp4";
export const PRODUCT_VIDEO_ES_POSTER = "/media-es/product-video-es-poster.jpg";

/**
 * A review's photo field can hold several photos of the same place grouped
 * into one comment, separated by "|" (e.g. "asset:review-10|asset:review-11").
 * A single photo stays a plain value, so older reviews keep working as-is.
 */
export function photoList(photoUrl: string): string[] {
  return photoUrl
    .split("|")
    .map((p) => p.trim())
    .filter(Boolean);
}

/** The default gallery as `asset:` references, used by the Admin media
 * editor so the photos that already ship with the store can be previewed,
 * reordered and kept when the owner adds uploaded/linked images. */
export const DEFAULT_GALLERY_ASSETS: string[] = [
  "asset:hero",
  "asset:included",
  "asset:heads",
  "asset:speeds",
  "asset:battery",
  "asset:sizes",
  "asset:rotation",
  "asset:uses",
  "asset:specs",
];

export function withIncludedGallery(refs: string[]): string[] {
  if (!refs.includes("asset:heads") || refs.includes("asset:included")) return refs;
  const heroAt = refs.indexOf("asset:hero");
  const at = heroAt >= 0 ? heroAt + 1 : Math.min(1, refs.length);
  return [...refs.slice(0, at), "asset:included", ...refs.slice(at)];
}

export function galleryOf(s: Settings, locale: Locale = "pt"): string[] {
  const urls = withIncludedGallery(s.photos.map((p) => p.trim()).filter(Boolean));
  if (urls.length > 0) return urls.map((u) => resolveMediaLocale(u, locale));
  return locale === "pt"
    ? DEFAULT_GALLERY
    : DEFAULT_GALLERY_ASSETS.map((u) => resolveMediaLocale(u, locale));
}

/** Bundled default Before/After halves (Admin preview fallback). */
export const DEFAULT_BEFORE = beforeImg;
export const DEFAULT_AFTER = afterImg;

export function beforeSrc(s: Settings): string {
  return s.beforeUrl.trim() ? s.beforeUrl.trim() : beforeImg;
}
export function afterSrc(s: Settings): string {
  return s.afterUrl.trim() ? s.afterUrl.trim() : afterImg;
}

export type BeforeAfterPair = { id: string; before: string; after: string };

/**
 * Before/After comparisons for the sales-page slider. The owner's black
 * stove photo (top-down, dirty left half / clean right half of the same
 * image, split at its center line into before.jpg/after.jpg) is the main
 * comparison; the white ceramic tile photo is the second one; the glass
 * shower door photo (dirty left half / clean right half) is the third.
 * Four generated composites follow in the same center-split convention:
 * floor tiles, car wheel, car seat and car engine (each dirty left half /
 * clean right half), and finally a sofa composite whose left cushion has
 * only light stains (coffee ring, juice splash, cracker crumbs) and whose
 * right cushion is clean. When the owner saves custom Before/After URLs
 * in Admin, those form a single comparison instead.
 */
export function beforeAfterPairs(s: Settings): BeforeAfterPair[] {
  const customBefore = s.beforeUrl.trim();
  const customAfter = s.afterUrl.trim();
  if (customBefore || customAfter) {
    return [
      {
        id: "custom",
        before: customBefore ? resolveMedia(customBefore) : beforeImg,
        after: customAfter ? resolveMedia(customAfter) : afterImg,
      },
    ];
  }
  return [
    { id: "stove", before: beforeImg, after: afterImg },
    { id: "tile", before: tileBeforeImg, after: tileAfterImg },
    { id: "glass", before: glassBeforeImg, after: glassAfterImg },
    { id: "floor", before: floorBeforeImg, after: floorAfterImg },
    { id: "wheel", before: wheelBeforeImg, after: wheelAfterImg },
    { id: "seat", before: seatBeforeImg, after: seatAfterImg },
    { id: "engine", before: engineBeforeImg, after: engineAfterImg },
    { id: "sofa", before: sofaBeforeImg, after: sofaAfterImg },
  ];
}

/**
 * Antes e Depois em slider de arrastar — componente ÚNICO da loja
 * inteira (pedido do Flavio em 2026-12-15): página da escova, página
 * de qualquer produto importado/clonado/manual (depilador incluído),
 * cópia do afiliado e prévia do editor visual usam este mesmo slider.
 * Nada de antes/depois parado lado a lado.
 *
 * Como funciona: a foto do DEPOIS é a base e a foto do ANTES fica por
 * cima recortada pela divisória (clip-path). Passar o dedo voltando
 * (para a esquerda) revela o depois; passar o dedo indo (para a
 * direita) revela o antes — ex.: cabeludo de um lado, lisinho do
 * outro. As duas fotos dividem exatamente a mesma caixa quadrada e o
 * mesmo enquadramento, então o reveal fica alinhado.
 *
 * Arrastar: Pointer Events com captura do ponteiro (dedo no celular e
 * mouse no computador, sem travar se o dedo sair da imagem) e
 * touch-action: pan-y — o arrasto horizontal move a divisória sem a
 * página rolar junto, e o arrasto vertical continua rolando a página.
 * A alça é focável e responde às setas do teclado (←/→, Home/End).
 *
 * Toque curto (sem arrastar) NÃO é engolido: o clique continua
 * subindo, para no editor visual o toque abrir a edição do bloco.
 * Só o clique que vem depois de um arrasto de verdade é suprimido.
 */
export function BeforeAfterSlider({
  before,
  after,
  beforeLabel,
  afterLabel,
  beforeAlt,
  afterAlt,
  dragAriaLabel,
  dividerAriaLabel,
  fit = "cover",
  className = "",
}: {
  before: string;
  after: string;
  beforeLabel: string;
  afterLabel: string;
  beforeAlt?: string;
  afterAlt?: string;
  dragAriaLabel: string;
  dividerAriaLabel: string;
  /** "contain" mostra a foto inteira sem corte (escova); "cover" preenche a caixa. */
  fit?: "contain" | "cover";
  className?: string;
}) {
  const [pos, setPos] = useState(50);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const clamp = (pct: number) => Math.min(98, Math.max(2, pct));
  const setFromClientX = (clientX: number) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0) return;
    setPos(clamp(((clientX - rect.left) / rect.width) * 100));
  };

  const imgCls = `pointer-events-none absolute inset-0 h-full w-full ${
    fit === "contain" ? "object-contain" : "object-cover"
  }`;

  return (
    <div
      ref={ref}
      data-before-after-slider=""
      className={`relative mx-auto aspect-square w-full max-w-[540px] cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-2xl bg-[var(--space-surface-alt)] shadow-sm ${className}`}
      onPointerDown={(e) => {
        drag.current = { pointerId: e.pointerId, startX: e.clientX, moved: false };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* captura é só um reforço; sem ela o arrasto ainda funciona */
        }
        setFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.pointerId !== e.pointerId) return;
        if (Math.abs(e.clientX - d.startX) > 6) d.moved = true;
        setFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (d && d.pointerId === e.pointerId) {
          suppressClick.current = d.moved;
          drag.current = null;
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          suppressClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <img src={after} alt={afterAlt ?? afterLabel} className={imgCls} draggable={false} />
      <img
        src={before}
        alt={beforeAlt ?? beforeLabel}
        className={imgCls}
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        draggable={false}
      />
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
        {afterLabel}
      </span>
      <div
        className="pointer-events-none absolute inset-y-0 z-10"
        style={{ left: `calc(${pos}% - 2px)` }}
      >
        <div className="h-full w-1 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.15)]" />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={dragAriaLabel}
        aria-valuemin={2}
        aria-valuemax={98}
        aria-valuenow={Math.round(pos)}
        aria-valuetext={`${dividerAriaLabel}: ${Math.round(pos)}%`}
        data-before-after-handle=""
        className="absolute top-1/2 z-20 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full bg-white text-[var(--accent)] shadow-lg outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent)]/50"
        style={{ left: `${pos}%` }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 2;
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            e.stopPropagation();
            setPos((p) => clamp(p - step));
          } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            setPos((p) => clamp(p + step));
          } else if (e.key === "Home") {
            e.preventDefault();
            e.stopPropagation();
            setPos(2);
          } else if (e.key === "End") {
            e.preventDefault();
            e.stopPropagation();
            setPos(98);
          }
        }}
      >
        <MoveHorizontal size={22} />
      </div>
    </div>
  );
}

/** Texto/cor dos botões de compra editáveis (Admin ou cópia do
 * afiliado); vazio = texto padrão traduzido / azul da loja. */
export function buyButtonLabel(
  settings: Settings,
  locale: string,
  kind: "buyNow" | "addToBag",
  fallback: string,
): string {
  const b = settings.buttons;
  if (!b) return fallback;
  const key = `${kind}${locale === "en" ? "En" : locale === "es" ? "Es" : "Pt"}` as keyof typeof b;
  const v = b[key];
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}
export function buyButtonStyle(settings: Settings): { backgroundColor: string } | undefined {
  const c = settings.buttons?.color ?? "";
  return /^#[0-9a-fA-F]{6}$/.test(c) ? { backgroundColor: c } : undefined;
}

export function fmtBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function fmtDateTime(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Ofertas editáveis no Admin (Configurações > Ofertas): nome, subtítulo
 * e itens da faixinha rolante vêm de settings.offer; os textos fixos do
 * i18n são só reserva para configuração antiga sem o campo.
 */
export type OfferConfig = Settings["offer"];

export function offerName(settings: Settings, locale: Locale): string {
  const o = settings.offer;
  const v = locale === "en" ? o?.nameEn : locale === "es" ? o?.nameEs : o?.namePt;
  return (v ?? "").trim() || (locale === "en" ? "DEAL OF THE DAY" : locale === "es" ? "OFERTA DEL DÍA" : "OFERTA DO DIA");
}

/** Nome da oferta para frase corrida ("Oferta do dia termina em…"):
 *  nome todo em maiúsculas vira caixa de frase; nome já escrito pelo
 *  dono com maiúsculas/minúsculas é respeitado como está. */
export function offerNameSentence(settings: Settings, locale: Locale): string {
  const name = offerName(settings, locale);
  if (name === name.toUpperCase()) {
    const lower = name.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return name;
}

export function offerSubtitle(settings: Settings, locale: Locale): string {
  const o = settings.offer;
  const v = locale === "en" ? o?.subtitleEn : locale === "es" ? o?.subtitleEs : o?.subtitlePt;
  return (v ?? "").trim();
}

export function offerMarqueeItems(settings: Settings, locale: Locale): string[] {
  const o = settings.offer;
  const items = locale === "en" ? o?.marqueeEn : locale === "es" ? o?.marqueeEs : o?.marqueePt;
  return (items ?? []).map((x) => x.trim()).filter(Boolean);
}

/** Fim do dia de hoje em America/Sao_Paulo (23:59:59-03:00); se já
 *  passou, o fim do dia seguinte — a oferta do dia reinicia sozinha. */
export function endOfDayDeadlineMs(now: number): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now));
  const get = (type: string) => parts.find((x) => x.type === type)?.value ?? "";
  let deadline = new Date(`${get("year")}-${get("month")}-${get("day")}T23:59:59-03:00`).getTime();
  if (deadline <= now) deadline += 86_400_000;
  return deadline;
}

export function offerDeadlineMs(settings: Settings, now: number): number {
  const o = settings.offer;
  if (o?.countdownMode === "fixed") {
    const raw = (o.countdownEndsAt ?? "").trim();
    if (raw) {
      // Valor do Admin é datetime-local em horário de Brasília.
      const iso = /(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)
        ? raw
        : `${raw.length === 16 ? `${raw}:00` : raw}-03:00`;
      const t = new Date(iso).getTime();
      if (!Number.isNaN(t)) return t;
    }
    return endOfDayDeadlineMs(now);
  }
  if (o?.countdownMode === "minutes") {
    const mins = Math.min(240, Math.max(1, settings.countdownMinutes || 30));
    const cycle = mins * 60_000;
    return now + (cycle - (now % cycle));
  }
  return endOfDayDeadlineMs(now);
}

export function formatCountdown(leftMs: number): string {
  const totalSec = Math.max(0, Math.floor(leftMs / 1000));
  const d = Math.floor(totalSec / 86_400);
  const h = Math.floor((totalSec % 86_400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  const hms = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  if (d > 0) return `${d}d ${hms}`;
  // Ciclo curto (ex.: 30 minutos) lê melhor como MM:SS — 30:00, 29:59…
  if (totalSec <= 3600) return `${String(m + h * 60).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return hms;
}

/**
 * Cronômetro da oferta, conforme o modo salvo no Admin: duração em
 * minutos em ciclo (padrão vigente: 30 minutos, reinicia em 30:00,
 * igual para todos os visitantes pelo relógio), fim do dia ou
 * data/hora fixa.
 */
export function useCountdown(settings: Settings): string {
  const [label, setLabel] = useState("00:00:00");
  const mode = settings.offer?.countdownMode ?? "minutes";
  const endsAt = settings.offer?.countdownEndsAt ?? "";
  const minutes = settings.countdownMinutes;
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      setLabel(formatCountdown(offerDeadlineMs(settings, now) - now));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // settings inteiro muda a cada render do pai; os campos que mandam
    // no cronômetro são estes três.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, endsAt, minutes]);
  return label;
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const { t } = useLocale();
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={t("reviews.starsAria", { v: value })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "fill-gray-200 text-gray-200"}
        />
      ))}
    </span>
  );
}

// Barra superior limpa da página de produto (pedido 29/12/2026):
// menu hambúrguer de um lado, logomarca no meio, pesquisa e
// sacolinha do outro. Não é fixa/pesada: rola junto com a página.
// Barra fixa do rodapé só depois da rolagem (pedido 29/12/2026):
// escondida na primeira tela, aparece suavemente ao rolar.
export function useScrolledPast(threshold = 420) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return past;
}


// Barra fixa do rodapé (pedido 29/12/2026, prints do dono): ela
// aparece sempre que a área de compra (quantidade + Comprar Agora +
// Adicionar à Sacola) está fora da tela — na primeira tela, com o
// preço visível e os botões ainda abaixo, e de novo depois de rolar
// além dos botões. Quando os botões da área de compra estão visíveis,
// a barra fixa some, para nunca aparecerem os dois juntos.
export function useBuyAreaOutOfView(ref: { current: HTMLElement | null }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    let obs: IntersectionObserver | null = null;
    let observed: HTMLElement | null = null;
    const check = () => {
      const el = ref.current;
      if (!el) {
        setOut(false);
        return;
      }
      // A área de compra só monta depois que o produto carrega;
      // observa assim que ela existir, sem depender de rolagem.
      if (obs && observed !== el) {
        if (observed) obs.unobserve(observed);
        obs.observe(el);
        observed = el;
      }
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const visiblePx = Math.min(rect.bottom, vh) - Math.max(rect.top, 0);
      setOut((prev) => {
        // Fora da tela por completo (acima ou abaixo): barra aparece.
        if (visiblePx <= 0) return true;
        // Botões visíveis de verdade: barra some.
        if (visiblePx >= 32) return false;
        // Faixa de transição (só a pontinha da área espiando):
        // mantém o estado anterior para não piscar.
        return prev;
      });
    };
    if (typeof IntersectionObserver !== "undefined") {
      obs = new IntersectionObserver(check, { threshold: [0, 0.25, 0.5, 1] });
    }
    check();
    const t = window.setTimeout(check, 300);
    // Conferência periódica leve: pega a montagem tardia da área de
    // compra e mudanças de layout (imagens carregando) sem rolagem.
    const interval = window.setInterval(check, 400);
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    window.addEventListener("orientationchange", check);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      window.removeEventListener("orientationchange", check);
      obs?.disconnect();
    };
  }, [ref]);
  return out;
}

export function ProductTopBar({ onBag, bagCount = 0 }: { onBag: () => void; bagCount?: number }) {
  const { locale } = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const L = (pt: string, es: string, en: string) => (locale === "pt" ? pt : locale === "es" ? es : en);
  const go = (hash: string) => { window.location.hash = hash; };
  const links: Array<[string, string]> = [
    [L("Início", "Inicio", "Home"), "#/"],
    [L("Ofertas", "Ofertas", "Deals"), "#/ofertas"],
    [L("Rastrear pedido", "Rastrear pedido", "Track order"), "#/rastrear"],
  ];
  return (
    <div className="relative border-b border-[var(--border)] bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-3 py-2">
        <button type="button" aria-label={L("Menu", "Menú", "Menu")} aria-expanded={menuOpen} onClick={() => { setMenuOpen((v) => !v); setSearchOpen(false); }} className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--accent)] active:scale-[0.97]">
          <Menu size={24} />
        </button>
        <a href="#/" aria-label="VF Shop" className="flex items-center justify-center">
          <Logo height={36} />
        </a>
        <div className="flex items-center gap-1">
          <button type="button" aria-label={L("Pesquisar", "Buscar", "Search")} aria-expanded={searchOpen} onClick={() => { setSearchOpen((v) => !v); setMenuOpen(false); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)] active:scale-[0.97]">
            <Search size={20} />
          </button>
          <button type="button" aria-label={L("Sacola", "Bolsa", "Bag")} onClick={onBag} className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)] active:scale-[0.97]">
            <ShoppingBag size={20} />
            {bagCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#00a650] px-1 text-[11px] font-black text-white">{bagCount}</span>}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav className="absolute left-3 top-full z-50 w-52 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-[var(--border)]">
          {links.map(([label, hash]) => (
            <button key={hash} type="button" onClick={() => { setMenuOpen(false); go(hash); }} className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-bold text-[var(--text)] active:bg-[var(--accent)]/10">
              {label}
            </button>
          ))}
        </nav>
      )}
      {searchOpen && (
        <form className="mx-auto max-w-5xl px-3 pb-3" role="search" onSubmit={(e) => { e.preventDefault(); const term = q.trim(); if (term) go(`#/busca?q=${encodeURIComponent(term)}`); }}>
          <label className="relative block">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("Pesquisar na VF Shop", "Buscar en VF Shop", "Search VF Shop")} className="min-h-11 w-full rounded-full border border-[var(--border)] bg-white py-2.5 pl-10 pr-4 text-[15px] outline-none focus:ring-2 focus:ring-[var(--accent)]" />
          </label>
        </form>
      )}
    </div>
  );
}

export function Logo({ height = 44, src, name }: { height?: number; src?: string; name?: string }) {
  if (src) {
    return <img src={resolveMedia(src)} alt={name || "Loja"} style={{ height, maxWidth: 220 }} className="w-auto object-contain" />;
  }
  if (name && name !== "VF Shop") {
    return <span translate="no" className="notranslate font-display font-black text-[var(--accent)]" style={{ fontSize: Math.round(height * 0.52), lineHeight: 1.1 }}>{name}</span>;
  }
  return (
    <img
      src={VF_SHOP_LOGO}
      alt="VF Shop"
      style={{ height }}
      className="w-auto object-contain"
    />
  );
}


// ---------------------------------------------------------------------------
// Proteção contra tradução automática (ex.: Google Tradutor do Chrome)
// ---------------------------------------------------------------------------
// O Chrome traduz a página em inglês e reescreve nomes próprios: "BLACK 12/12"
// vira "PRETO 12/12". O Google Tradutor respeita o atributo translate="no" e
// a classe "notranslate", então tudo que é nome próprio da promoção, código de
// cupom ou marca vai dentro de <NoTranslate>. O resto da página continua
// traduzível normalmente — e o texto dentro já vem no idioma da loja (i18n),
// então marcar como não-traduzível não muda nada na língua original.
export function NoTranslate({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span translate="no" className={className ? `notranslate ${className}` : "notranslate"}>
      {children}
    </span>
  );
}

/** Renderiza uma frase já traduzida mantendo cada ocorrência de `token`
    (ex.: "VF Shop" em "Vendido por VF Shop", ou o código do cupom em
    "Desconto do cupom (VFSHOP10 · 10%)") fora da tradução automática. */
export function withNoTranslate(text: string, token: string): ReactNode {
  if (!token || !text.includes(token)) return text;
  const parts = text.split(token);
  return parts.flatMap((part, i) =>
    i < parts.length - 1 ? [part, <NoTranslate key={i}>{token}</NoTranslate>] : [part],
  );
}

/** Faixinha rolante do topo ("ledzinho"): itens editáveis no Admin
 *  (Configurações > Ofertas), nos três idiomas. */
export function OfferMarquee({ settings, intlFreeShipping = false }: { settings: Settings; intlFreeShipping?: boolean }) {
  const { t, locale, isIntl, money } = useLocale();
  if (settings.offer?.topBarEnabled !== true || settings.offer?.showMarquee === false) return null;
  const configured = offerMarqueeItems(settings, locale);
  const rawItems = configured.length > 0
    ? configured
    : [t("mq.1"), t("mq.2"), t("mq.3"), t("mq.4"),
       // Frete do ledzinho na moeda do visitante (US$/€), nunca fixo.
       isIntl ? t("mq.5intl", { price: money(settings.intlShippingCents) }) : t("mq.5")];
  // Escova com frete incluso: o ledzinho anuncia frete grátis em vez
  // do valor do frete separado (texto editável do Admin é trocado só
  // nesta página; nas outras o frete separado continua valendo).
  const items = isIntl && intlFreeShipping
    ? rawItems.map((item) =>
        /international delivery|entrega internacional|env[ií]o internacional/i.test(item)
          ? t("mq.5free")
          : item,
      )
    : rawItems;
  const row = (ariaHidden: boolean) => (
    <div aria-hidden={ariaHidden} className="flex shrink-0 items-center">
      {items.concat(items).map((item, i) => (
        <span key={i} className="flex items-center whitespace-nowrap">
          <span className="px-3">{item}</span>
          <Zap size={11} className="shrink-0 text-[#ffd34d]" />
        </span>
      ))}
    </div>
  );
  return (
    <div
      className="notranslate overflow-hidden bg-[#7a0d0d] pt-safe text-white"
      role="note"
      translate="no"
      aria-label={offerName(settings, locale)}
    >
      <div className="vf-marquee-track py-[3px] font-display text-[11px] font-extrabold uppercase leading-[14px] tracking-wider">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/**
 * Topo padrão de TODA página de venda: ledzinho rolante + barra escura
 * da oferta com o nome editável e o cronômetro contando (print do dono,
 * 2026-12-15). Um componente só, alimentado pela seção Ofertas do Admin:
 * editar uma vez vale para inicial, categoria, busca, escova, qualquer
 * produto importado/clonado, cópia do afiliado, prévia do editor e
 * checkout. Interruptores do Admin são respeitados; padrão é ligado.
 */
export function OfferTopBar({ settings, sticky = true, intlFreeShipping = false }: { settings: Settings; sticky?: boolean; intlFreeShipping?: boolean }) {
  const { t, locale } = useLocale();
  const countdown = useCountdown(settings);
  // Desligado por padrão (2026-12-18): só volta se o dono ligar no
  // Admin > Configurações > Ofertas. Oferta interna da página fica.
  if (settings.offer?.topBarEnabled !== true) return null;
  return (
    <>
      <OfferMarquee settings={settings} intlFreeShipping={intlFreeShipping} />
      {settings.offer?.showOfferBar !== false && (
        <div className={`${sticky ? "sticky top-0 z-40 " : ""}bg-[#0e1b2c] pt-safe text-white`}>
          <p className="flex items-center justify-center gap-2 px-3 py-2 text-center text-sm font-semibold">
            <Flame size={16} className="vf-pulse text-[var(--orange)]" />
            <span translate="no" className="notranslate">
              {offerNameSentence(settings, locale)} {t("store.offerEndsIn")}
            </span>
            <span className="font-display rounded bg-[var(--orange)] px-2 py-0.5 text-base font-black tabular-nums" aria-live="off">
              {countdown}
            </span>
          </p>
        </div>
      )}
    </>
  );
}

/**
 * Faixinha vermelha da oferta embaixo da galeria, igual à da escova:
 * foguinho, nome editável da oferta · essa oferta expira em e o mesmo
 * cronômetro da barra de cima (mesma fonte, sem contadores brigando).
 */
export function OfferRedStrip({ settings, className = "mx-3 mb-1.5" }: { settings: Settings; className?: string }) {
  const { t, locale } = useLocale();
  const countdown = useCountdown(settings);
  if (settings.offer?.showOfferBar === false) return null;
  return (
    <div className={`${className} flex items-center gap-2 rounded-lg bg-[#b91c1c] px-3 py-1 text-white`}>
      <Flame size={17} className="vf-pulse shrink-0" />
      <p translate="no" className="notranslate font-display min-w-0 flex-1 text-[11px] font-black uppercase leading-tight tracking-wide sm:text-xs">
        {offerName(settings, locale)} · {t("store.offerExpiresIn")}
      </p>
      <span className="font-display shrink-0 rounded-md bg-black/30 px-2 py-0.5 text-sm font-black tabular-nums" aria-label={t("store.offerTimeAria", { v: countdown })}>
        {countdown}
      </span>
    </div>
  );
}


/**
 * Cronômetro grande HH:MM:SS da mesma Oferta do Dia, para repetir a
 * contagem no meio da página (acima do Antes e Depois, pedido do dono
 * em 2026-12-23). Usa exatamente a mesma regra do Admin e o mesmo
 * interruptor da faixinha vermelha (showOfferBar); não religa o
 * ledzinho/cronômetro do topo (topBarEnabled continua separado).
 */
export function OfferCountdownClock({ settings, className = "mb-4" }: { settings: Settings; className?: string }) {
  const { t, locale } = useLocale();
  const [label, setLabel] = useState("00:00:00");
  const mode = settings.offer?.countdownMode ?? "minutes";
  const endsAt = settings.offer?.countdownEndsAt ?? "";
  const minutes = settings.countdownMinutes;
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const totalSec = Math.max(0, Math.floor((offerDeadlineMs(settings, now) - now) / 1000));
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const sec = totalSec % 60;
      setLabel(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, endsAt, minutes]);
  if (settings.offer?.showOfferBar === false) return null;
  return (
    <div className={`${className} flex flex-col items-center gap-1`} role="timer" aria-label={t("store.offerTimeAria", { v: label })}>
      <p translate="no" className="notranslate font-display flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-[#b91c1c]">
        <Flame size={14} className="vf-pulse" />
        {offerName(settings, locale)} · {t("store.offerExpiresIn")}
      </p>
      <span className="font-display rounded-xl bg-[#0e1b2c] px-4 py-1.5 text-3xl font-black tabular-nums tracking-wider text-white shadow-sm" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

/**
 * Deslizar o dedo na galeria do produto (swipe horizontal), além das
 * setinhas. Só troca de mídia quando o gesto é claramente horizontal
 * (≥45px e mais horizontal que vertical), então a rolagem vertical da
 * página continua normal (touch-pan-y no contêiner) e toque/clique,
 * miniaturas e controles do vídeo não são quebrados: gesto começando
 * num botão ou na faixa de controles do vídeo (parte de baixo) é
 * ignorado.
 */
export function useGallerySwipe(onPrev: () => void, onNext: () => void) {
  const startRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const onTouchStart = (e: ReactTouchEvent<HTMLElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    const target = e.target as HTMLElement;
    const rect = e.currentTarget.getBoundingClientRect();
    const onVideoControls =
      target.tagName === "VIDEO" && touch.clientY > rect.bottom - 64;
    startRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      ignore: !!target.closest("button") || onVideoControls,
    };
  };
  const onTouchEnd = (e: ReactTouchEvent<HTMLElement>) => {
    const start = startRef.current;
    startRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || start.ignore || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;
    if (dx < 0) onNext();
    else onPrev();
  };
  return { onTouchStart, onTouchEnd };
}

export const BANNER_THEMES = ["coupon", "app", "signup", "shipping", "week", "category", "featured"] as const;
export type BannerTheme = (typeof BANNER_THEMES)[number];

/** Cupom real e ativo da loja (nunca anunciar cupom que não funciona). */
function activeCoupon(settings: Settings, code: string) {
  return (settings.coupons ?? []).find(
    (c) => c.code.toUpperCase() === code && c.active !== false,
  );
}

/** Temas disponíveis hoje: cupom só entra se existir e estiver ativo. */
export function availableBannerThemes(settings: Settings): BannerTheme[] {
  return BANNER_THEMES.filter((th) => {
    if (th === "coupon") return !!activeCoupon(settings, "VFSHOP10");
    if (th === "app") return !!activeCoupon(settings, "VFAPP20");
    if (th === "signup") return !!activeCoupon(settings, "VF15");
    return true;
  });
}

/**
 * Tema do banner do dia: rotação automática por data (dia do ano em
 * America/Sao_Paulo), estável no mesmo dia e diferente no dia
 * seguinte. Tema manual do Admin vence a rotação.
 */
export function bannerThemeForDate(
  settings: Settings,
  date: Date = new Date(),
): BannerTheme {
  const themes = availableBannerThemes(settings);
  const manual = settings.banners?.manualTheme as BannerTheme | undefined;
  if (manual && themes.includes(manual)) return manual;
  const sp = new Date(
    date.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }),
  );
  const start = new Date(sp.getFullYear(), 0, 0);
  const day = Math.floor((sp.getTime() - start.getTime()) / 86400000);
  return themes[day % themes.length] ?? "week";
}

const BANNER_GRADIENT: Record<BannerTheme, string> = {
  coupon: "from-[#07507e] to-[#0b7ea8]",
  app: "from-[#7c2d12] to-[#ea580c]",
  signup: "from-[#07507e] to-[#2563eb]",
  shipping: "from-[#065f46] to-[#059669]",
  week: "from-[#7a0d0d] to-[#b91c1c]",
  category: "from-[#312e81] to-[#07507e]",
  featured: "from-[#831843] to-[#db2777]",
};

/**
 * Banner promocional do dia (arte em CSS, leve): troca sozinho todo
 * dia, textos PT/EN/ES, cupom só real/ativo, dispensável na visita.
 * Nunca aparece no checkout (quem monta decide onde entra).
 */
export function PromoBanner({ settings, className = "mt-4" }: { settings: Settings; className?: string }) {
  const { t, locale, isIntl } = useLocale();
  const [dismissed, setDismissed] = useState(false);
  const countdown = useCountdown(settings);
  if (settings.banners?.enabled === false || dismissed) return null;
  const theme = bannerThemeForDate(settings);
  const ov = settings.banners?.overrides?.[theme];
  const lang = locale === "en" ? "En" : locale === "es" ? "Es" : "Pt";
  const couponCode = theme === "app" ? "VFAPP20" : theme === "signup" ? "VF15" : "VFSHOP10";
  const coupon = activeCoupon(settings, couponCode);
  const vars = { code: couponCode, p: coupon?.percent ?? 0 };
  const keyBase = theme === "shipping" && isIntl ? "shippingIntl" : theme;
  const title = ov?.[`title${lang}` as keyof typeof ov]?.trim() || t(`banner.${keyBase}Title`, vars);
  const subtitle = ov?.[`subtitle${lang}` as keyof typeof ov]?.trim() || t(`banner.${keyBase}Sub`, vars);
  const button = ov?.[`button${lang}` as keyof typeof ov]?.trim() || t(`banner.${keyBase}Btn`, vars);
  const link = ov?.link?.trim() || (theme === "app" ? "?instalar=1" : theme === "category" ? "#/categorias" : theme === "featured" ? "#/escova" : "#ofertas");
  return (
    <section aria-label={title} className={`${className} relative overflow-hidden rounded-3xl bg-gradient-to-r ${BANNER_GRADIENT[theme]} text-white shadow-sm`}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/15" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-14 right-24 h-32 w-32 rounded-full bg-black/10" />
      <button type="button" aria-label={t("welcome.close")} onClick={() => setDismissed(true)}
        className="absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/20 text-white">
        <X size={16} />
      </button>
      <div className="relative p-5 sm:p-7">
        <p className="font-display max-w-[85%] text-2xl font-black leading-tight sm:text-3xl">{title}</p>
        <p className="mt-1 max-w-[85%] text-sm font-semibold text-white/90">{subtitle}</p>
        {settings.offer?.showOfferBar !== false && (
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-black/25 px-3 py-1 text-sm font-bold">
            <Flame size={15} className="vf-pulse text-[#ffd34d]" />
            <span translate="no" className="notranslate">{offerNameSentence(settings, locale)} {t("store.offerEndsIn")}</span>
            <span className="font-display tabular-nums">{countdown}</span>
          </p>
        )}
        <a href={link} className="font-display mt-4 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-black uppercase text-[#07507e] active:scale-[0.98]">
          {button}
        </a>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Payment badges (inline SVG, rounded white chips)
// ---------------------------------------------------------------------------

function Badge({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="flex h-9 w-14 items-center justify-center rounded-md bg-white px-1 shadow-sm"
    >
      {children}
    </span>
  );
}

/**
 * Selos das formas de pagamento no rodapé e na seção "Parcele suas
 * compras nas melhores bandeiras".
 *
 * Ordem das bandeiras do Brasil, sem boleto (desativado pelo dono em
 * 2026-12-18): American Express, Visa, Diners Club, Mastercard,
 * Discover, Aura, Elo, Hipercard e Pix. Definida uma única vez aqui,
 * valendo para rodapé e seção de bandeiras.
 * Fora do Brasil aparecem só Visa, Mastercard, Amex, Discover e
 * PayPal — nada de boleto, Pix, Elo, Aura, Hipercard ou Diners, que
 * não são meios da venda internacional (PayPal).
 */
type PaymentBrandId =
  | "boleto"
  | "amex"
  | "visa"
  | "diners"
  | "mastercard"
  | "discover"
  | "aura"
  | "elo"
  | "hipercard"
  | "pix"
  | "paypal";

const PAYMENT_BRAND_ORDER: PaymentBrandId[] = [
  "amex",
  "visa",
  "diners",
  "mastercard",
  "discover",
  "aura",
  "elo",
  "hipercard",
  "pix",
];

const PAYMENT_BRAND_LABELS: Record<PaymentBrandId, string> = {
  boleto: "Boleto Bancário",
  amex: "American Express",
  visa: "Visa",
  diners: "Diners Club",
  mastercard: "Mastercard",
  discover: "Discover",
  aura: "Aura",
  elo: "Elo",
  hipercard: "Hipercard",
  pix: "Pix",
  paypal: "PayPal",
};

const INTL_PAYMENT_BRANDS: PaymentBrandId[] = [
  "visa",
  "mastercard",
  "amex",
  "discover",
  "paypal",
];

function visiblePaymentBrands(isIntl: boolean): PaymentBrandId[] {
  return isIntl ? INTL_PAYMENT_BRANDS : PAYMENT_BRAND_ORDER;
}

function BarcodeMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 30 16" className={className} aria-hidden="true">
      <rect x="1" y="1" width="3" height="14" fill="#333" />
      <rect x="6" y="1" width="2" height="14" fill="#333" />
      <rect x="10" y="1" width="4" height="14" fill="#333" />
      <rect x="16" y="1" width="2" height="14" fill="#333" />
      <rect x="20" y="1" width="3" height="14" fill="#333" />
      <rect x="25" y="1" width="2" height="14" fill="#333" />
    </svg>
  );
}

function MastercardMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 36 22" className={className} aria-hidden="true">
      <circle cx="13" cy="11" r="8" fill="#eb001b" />
      <circle cx="23" cy="11" r="8" fill="#f79e1b" fillOpacity="0.85" />
    </svg>
  );
}

function DinersMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 36 22" className={className} aria-hidden="true">
      <circle cx="18" cy="11" r="9" fill="#0079be" />
      <path d="M18 2 a9 9 0 0 1 0 18 z" fill="#ffffff" />
    </svg>
  );
}

function PixMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#32bcad"
        d="M12 2.7 21.3 12 12 21.3 2.7 12zm0 3.1L6.1 12l5.9 6.2 5.9-6.2z"
        opacity="0.95"
      />
    </svg>
  );
}

/** Selo da Aura: retângulo amarelo, faixa vermelha no topo, sol e "Aura" em azul. */
function AuraMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 22" className={className} aria-hidden="true">
      <rect width="40" height="22" rx="2" fill="#ffde00" />
      <rect width="40" height="7" fill="#e42313" />
      <circle cx="20" cy="7" r="4" fill="#ffde00" />
      <text
        x="20"
        y="18.5"
        textAnchor="middle"
        fontSize="8.5"
        fontStyle="italic"
        fontWeight="bold"
        fill="#00427a"
      >
        Aura
      </text>
    </svg>
  );
}

/** Logo da bandeira dentro do selo branco do rodapé. */
function FooterBrandMark({ id }: { id: PaymentBrandId }) {
  const t = "text-[10px] font-extrabold italic tracking-tight";
  switch (id) {
    case "boleto":
      return (
        <span className="flex items-center gap-1" aria-hidden="true">
          <BarcodeMark className="h-4 w-7" />
          <span className="text-[7px] font-bold uppercase leading-none text-gray-700">
            Boleto
          </span>
        </span>
      );
    case "amex":
      return (
        <span className="flex h-5 w-10 items-center justify-center rounded-sm bg-[#2e77bc] text-[8px] font-extrabold tracking-wide text-white">
          AMEX
        </span>
      );
    case "visa":
      return <span className={`${t} text-[#1a1f71]`}>VISA</span>;
    case "diners":
      return <DinersMark className="h-5 w-8" />;
    case "mastercard":
      return <MastercardMark className="h-5 w-8" />;
    case "discover":
      return (
        <span className="flex flex-col items-center leading-none">
          <span className="text-[8px] font-extrabold uppercase tracking-tight text-[#222]">
            DISCOVER
          </span>
          <span className="mt-[2px] h-[3px] w-9 rounded-full bg-[#f48120]" />
        </span>
      );
    case "aura":
      return <AuraMark className="h-5 w-9" />;
    case "elo":
      return (
        <span className={`${t} text-[#0a5c36]`}>
          elo<span className="text-[#fdb913]">.</span>
        </span>
      );
    case "hipercard":
      return (
        <span className="flex h-5 w-10 items-center justify-center rounded-sm bg-[#f36f21] text-[9px] font-black italic text-white">
          Hiper
        </span>
      );
    case "pix":
      return (
        <span className="flex items-center gap-1">
          <PixMark className="h-4 w-4" />
          <span className="text-[10px] font-bold text-[#32bcad]">pix</span>
        </span>
      );
    case "paypal":
      return (
        <span className="flex h-5 w-12 items-center justify-center rounded-sm bg-[#003087] text-[9px] font-black italic tracking-tight text-white">
          PayPal
        </span>
      );
  }
}

export function PaymentBadges({ intl }: { intl?: boolean } = {}) {
  const { isIntl: localeIntl } = useLocale();
  const isIntl = intl ?? localeIntl;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {visiblePaymentBrands(isIntl).map((id) => (
        <Badge key={id} label={PAYMENT_BRAND_LABELS[id]}>
          <FooterBrandMark id={id} />
        </Badge>
      ))}
    </div>
  );
}

/** Logomarcas verdadeiras das formas de envio dos Correios.
 *  Identidade visual de cada serviço, sem ícone genérico de caminhão:
 *  Correios no amarelo com as setas azuis, SEDEX azul com o traço
 *  amarelo e PAC azul. Só serviços que a loja já mostrava. */
function ShippingBrandMark({ id, large }: { id: "correios" | "sedex" | "pac"; large?: boolean }) {
  const h = large ? "h-7" : "h-5";
  if (id === "correios") {
    return (
      <svg viewBox="0 0 96 28" className={`${h} w-auto`} role="img" aria-label="Correios">
        <rect x="0" y="0" width="96" height="28" rx="4" fill="#FFD200" />
        <path d="M6 7 L20 14 L6 21 L10 14 Z" fill="#004B8D" />
        <path d="M14 7 L28 14 L14 21 L18 14 Z" fill="#004B8D" opacity="0.55" />
        <text x="31" y="19" fontFamily="Arial, Helvetica, sans-serif" fontSize="13" fontWeight="800" fill="#004B8D">Correios</text>
      </svg>
    );
  }
  if (id === "sedex") {
    return (
      <svg viewBox="0 0 76 28" className={`${h} w-auto`} role="img" aria-label="SEDEX">
        <rect x="0" y="0" width="76" height="28" rx="4" fill="#004B8D" />
        <text x="8" y="19" fontFamily="Arial, Helvetica, sans-serif" fontSize="15" fontWeight="900" fontStyle="italic" letterSpacing="0.5" fill="#FFFFFF">SEDEX</text>
        <path d="M8 23 Q38 18 68 23" stroke="#FFD200" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 62 28" className={`${h} w-auto`} role="img" aria-label="PAC">
      <rect x="0" y="0" width="62" height="28" rx="4" fill="#FFFFFF" />
      <path d="M4 6 L16 14 L4 22 L8 14 Z" fill="#FFD200" stroke="#004B8D" strokeWidth="1" />
      <text x="19" y="20" fontFamily="Arial, Helvetica, sans-serif" fontSize="16" fontWeight="900" fontStyle="italic" letterSpacing="1" fill="#004B8D">PAC</text>
    </svg>
  );
}

const SHIPPING_INFO: Record<"correios" | "sedex" | "pac", { name: string; text: string }> = {
  correios: {
    name: "Correios",
    text: "Seu pedido pode ser enviado pelos Correios, com código de rastreio para acompanhar a entrega. O prazo estimado aparece nesta página e no checkout.",
  },
  sedex: {
    name: "SEDEX",
    text: "O SEDEX é a forma de envio mais rápida dos Correios. Na VF Shop, a Entrega Expressa tem prazo estimado de 2 a 3 dias úteis, podendo variar conforme a região.",
  },
  pac: {
    name: "PAC",
    text: "O PAC é a forma de envio econômica dos Correios. Na VF Shop, a Entrega Padrão tem prazo estimado de 3 a 5 dias úteis, podendo variar conforme a região.",
  },
};

export function ShippingBadges({ large }: { large?: boolean } = {}) {
  const [open, setOpen] = useState<"correios" | "sedex" | "pac" | null>(null);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Formas de envio: Correios, SEDEX e PAC">
        {(["correios", "sedex", "pac"] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setOpen((v) => (v === id ? null : id))}
            aria-expanded={open === id}
            aria-label={`Ver explicação sobre ${SHIPPING_INFO[id].name}`}
            title={SHIPPING_INFO[id].name}
            className="inline-flex min-h-11 items-center overflow-hidden rounded-md bg-white shadow-sm ring-1 ring-black/5 transition active:scale-[0.97]"
          >
            <ShippingBrandMark id={id} large={large} />
          </button>
        ))}
      </div>
      {open && (
        <p className="mt-2 max-w-md rounded-lg bg-white/95 p-2.5 text-left text-[13px] leading-relaxed text-gray-700 shadow-sm ring-1 ring-black/5">
          <strong>{SHIPPING_INFO[open].name}: </strong>
          {SHIPPING_INFO[open].text}
        </p>
      )}
    </div>
  );
}

/** Fundo do chip de cada bandeira na seção "Parcele suas compras". */
const INSTALLMENT_CHIP_BG: Record<PaymentBrandId, string> = {
  boleto: "bg-white",
  amex: "bg-[#2e77bc]",
  visa: "bg-[#1a1f71]",
  diners: "bg-white",
  mastercard: "bg-[#25272b]",
  discover: "bg-white",
  aura: "bg-[#ffde00]",
  elo: "bg-black",
  hipercard: "bg-[#f36f21]",
  pix: "bg-white",
  paypal: "bg-[#003087]",
};

/** Logo da bandeira dentro do chip colorido da seção "Parcele suas compras". */
function InstallmentBrandMark({ id }: { id: PaymentBrandId }) {
  switch (id) {
    case "boleto":
      return <BarcodeMark className="h-6 w-11" />;
    case "amex":
      return (
        <span className="px-1 text-center text-[8px] font-extrabold leading-tight tracking-wide text-white">
          AMERICAN EXPRESS
        </span>
      );
    case "visa":
      return (
        <span className="font-display text-[15px] font-black italic tracking-tight text-white">
          VISA
        </span>
      );
    case "diners":
      return <DinersMark className="h-6 w-10" />;
    case "mastercard":
      return <MastercardMark className="h-6 w-10" />;
    case "discover":
      return (
        <span className="flex flex-col items-center leading-none">
          <span className="text-[10px] font-extrabold uppercase tracking-tight text-[#222]">
            DISCOVER
          </span>
          <span className="mt-[2px] h-[3px] w-10 rounded-full bg-[#f48120]" />
        </span>
      );
    case "aura":
      return <AuraMark className="h-6 w-11" />;
    case "elo":
      return (
        <span className="font-display text-[15px] font-black lowercase italic tracking-tight text-white">
          <span className="text-[#00a4a6]">e</span>lo
          <span className="text-[#fdb913]">.</span>
        </span>
      );
    case "hipercard":
      return (
        <span className="font-display text-[15px] font-black italic tracking-tight text-white">
          Hiper
        </span>
      );
    case "pix":
      return (
        <span className="flex items-center gap-1.5">
          <PixMark className="h-5 w-5" />
          <span className="font-display text-lg font-bold lowercase text-[#32bcad]">
            pix
          </span>
        </span>
      );
    case "paypal":
      return (
        <span className="font-display text-lg font-black italic tracking-tight text-white">
          PayPal
        </span>
      );
  }
}

/**
 * Seção "Parcele suas compras nas melhores bandeiras" — mesmo design da
 * loja de referência: cartão cinza claro, ícone de cartão em círculo
 * branco, título com a segunda linha em verde e as 10 bandeiras, na
 * ordem do print do dono. No mercado internacional (EN/ES), boleto, Elo
 * e Pix não existem: saem boleto, Aura, Elo, Hipercard e Pix e entra o
 * PayPal, e o título vira "Pague com PayPal ou cartão".
 */
export function InstallmentBrands({ intl }: { intl?: boolean } = {}) {
  const { t, isIntl: localeIntl } = useLocale();
  // Mercado manda nas bandeiras: produto internacional aberto do Brasil
  // mostra só PayPal e as bandeiras que o PayPal aceita (Visa,
  // Mastercard, Amex, Discover) — nada de Aura/Elo/Hipercard/Pix/Diners.
  const isIntl = intl ?? localeIntl;
  const chip =
    "flex h-11 w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-lg shadow-sm ring-1 ring-black/5 sm:w-[76px]";
  return (
    <section
      aria-label={t("store.payBrandsAria")}
      className="rounded-3xl bg-[#eef1f4] px-4 py-6 text-center"
    >
      <div className="flex items-center justify-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-gray-500" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
            <path d="M2.5 10h19" />
          </svg>
        </span>
        <p className="text-left font-display text-[19px] font-bold leading-tight text-[#22282e]">
          {isIntl ? t("store.payBrandsIntl") : t("store.payBrandsA")}
          <span className="block text-[#1d9e57]">{t("store.payBrandsB")}</span>
        </p>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        {visiblePaymentBrands(isIntl).map((id) => (
          <span
            key={id}
            role="img"
            aria-label={PAYMENT_BRAND_LABELS[id]}
            title={PAYMENT_BRAND_LABELS[id]}
            className={`${chip} ${INSTALLMENT_CHIP_BG[id]}`}
          >
            <InstallmentBrandMark id={id} />
          </span>
        ))}
      </div>
    </section>
  );
}
/**
 * Selos genéricos de terceiros (Reclame Aqui, Google Site Seguro e
 * Norton) foram removidos do rodapé em 2026-12-23: eram apenas textos
 * desenhados na página, sem link nem comprovação de certificação.
 * Permanecem as bandeiras reais de pagamento e os avisos de compra
 * protegida/SSL do próprio checkout.
 */

// ---------------------------------------------------------------------------
// Suporte internacional dentro da própria loja (2026-12-22): fora do
// Brasil NÃO aparece WhatsApp. O cliente vê um ícone quadradinho de
// chat e fala com um robozinho de respostas prontas no idioma do
// mercado (inglês, espanhol ou português de Portugal). Não é
// atendimento humano ao vivo: quando o robozinho não resolve, o
// cliente deixa nome, e-mail e mensagem, que ficam registrados na
// loja (Admin > WhatsApp / Atendimento) para resposta posterior.
// ---------------------------------------------------------------------------

type SupportTopic = "product" | "delivery" | "payment" | "tracking" | "returns" | "message";

const SUPPORT_COPY = {
  en: {
    title: "VF Shop support",
    subtitle: "Automated assistant · replies here in the store",
    hello: "Hi! I can help with product questions, delivery, PayPal/card payment, tracking and returns. Choose a topic or type your question.",
    placeholder: "Type your question…",
    send: "Send",
    leave: "Leave a message",
    topics: { product: "Product", delivery: "Delivery", payment: "Payment", tracking: "Track my order", returns: "Returns", message: "Leave a message" },
    answers: {
      product: "Product details, options, photos and customer reviews are on each product page. Check the selected option before checkout. If you still need help, leave a message with the product name and we will reply by email.",
      delivery: "International delivery usually takes 5 to 15 business days. The delivery estimate and any shipping cost for your country are shown at checkout before you pay, so there are no surprise charges after payment.",
      payment: "International orders are paid with PayPal or by card on PayPal's secure page, in the currency shown at checkout. If you cancel or the payment is not completed, nothing is charged and the order stays pending. Never send card details in this chat.",
      tracking: "Use the tracking page with your order code to see the latest status. You can open it here: #/rastrear. If your order code is not working, leave a message with the code and the email used at checkout.",
      returns: "If an item arrives damaged, defective or different from your order, leave a message with your order code and a short description. Our team will review the case and reply by email with the exchange or refund steps.",
      fallback: "I could not answer that automatically. Please leave your name, email and message below and our team will reply by email. This is not live human chat.",
    },
    formTitle: "Leave a message for our team",
    formNote: "We reply by email. This is not live human chat.",
    name: "Your name",
    email: "Your email",
    order: "Order code (optional)",
    message: "How can we help?",
    submit: "Send message",
    sending: "Sending…",
    sent: "Message received. Our team will reply to your email.",
    error: "We could not send it now. Please check your email and try again.",
    open: "Open store support chat",
    close: "Close support chat",
    reopen: "Pull to show support chat again",
  },
  es: {
    title: "Soporte de VF Shop",
    subtitle: "Asistente automático · responde aquí en la tienda",
    hello: "¡Hola! Puedo ayudarte con productos, entrega, pago con PayPal/tarjeta, rastreo y devoluciones. Elige un tema o escribe tu pregunta.",
    placeholder: "Escribe tu pregunta…",
    send: "Enviar",
    leave: "Dejar un mensaje",
    topics: { product: "Producto", delivery: "Entrega", payment: "Pago", tracking: "Rastrear mi pedido", returns: "Devoluciones", message: "Dejar un mensaje" },
    answers: {
      product: "Los detalles, opciones, fotos y opiniones de clientes están en la página de cada producto. Revisa la opción elegida antes de pagar. Si aún necesitas ayuda, deja un mensaje con el nombre del producto y te responderemos por correo.",
      delivery: "La entrega internacional suele tardar de 5 a 15 días hábiles. El plazo estimado y cualquier costo de envío para tu país se muestran en el pago antes de confirmar, sin cargos sorpresa después.",
      payment: "Los pedidos internacionales se pagan con PayPal o con tarjeta en la página segura de PayPal, en la moneda mostrada al pagar. Si cancelas o el pago no se completa, no se cobra nada y el pedido queda pendiente. Nunca envíes datos de tu tarjeta en este chat.",
      tracking: "Usa la página de rastreo con tu código de pedido para ver el estado más reciente. Puedes abrirla aquí: #/rastrear. Si el código no funciona, deja un mensaje con el código y el correo usado en la compra.",
      returns: "Si un producto llega dañado, defectuoso o diferente de tu pedido, deja un mensaje con tu código de pedido y una descripción breve. Nuestro equipo revisará el caso y te responderá por correo con los pasos de cambio o reembolso.",
      fallback: "No pude responder eso automáticamente. Deja tu nombre, correo y mensaje abajo y nuestro equipo te responderá por correo. Este no es un chat humano en vivo.",
    },
    formTitle: "Deja un mensaje para nuestro equipo",
    formNote: "Respondemos por correo. Este no es un chat humano en vivo.",
    name: "Tu nombre",
    email: "Tu correo",
    order: "Código de pedido (opcional)",
    message: "¿Cómo podemos ayudarte?",
    submit: "Enviar mensaje",
    sending: "Enviando…",
    sent: "Mensaje recibido. Nuestro equipo responderá a tu correo.",
    error: "No pudimos enviarlo ahora. Revisa tu correo e inténtalo de nuevo.",
    open: "Abrir chat de soporte de la tienda",
    close: "Cerrar chat de soporte",
    reopen: "Toca para ver de nuevo el chat de soporte",
  },
  pt: {
    title: "Suporte VF Shop",
    subtitle: "Assistente automático · responde aqui na loja",
    hello: "Olá! Posso ajudar com produtos, entrega, pagamento PayPal/cartão, rastreio e trocas. Escolha um tema ou escreva a sua pergunta.",
    placeholder: "Escreva a sua pergunta…",
    send: "Enviar",
    leave: "Deixar mensagem",
    topics: { product: "Produto", delivery: "Entrega", payment: "Pagamento", tracking: "Rastrear pedido", returns: "Trocas", message: "Deixar mensagem" },
    answers: {
      product: "Os detalhes, opções, fotos e avaliações estão na página de cada produto. Confira a opção escolhida antes de finalizar. Se ainda precisar de ajuda, deixe uma mensagem com o nome do produto e responderemos por e-mail.",
      delivery: "A entrega internacional costuma levar de 5 a 15 dias úteis. O prazo estimado e qualquer custo de envio para o seu país aparecem no checkout antes do pagamento, sem surpresa depois.",
      payment: "Pedidos internacionais são pagos com PayPal ou cartão na página segura do PayPal, na moeda mostrada no checkout. Se cancelar ou o pagamento não concluir, nada é cobrado e o pedido fica pendente. Nunca envie dados do cartão neste chat.",
      tracking: "Use a página de rastreio com o código do pedido para ver o estado mais recente. Pode abrir aqui: #/rastrear. Se o código não funcionar, deixe uma mensagem com o código e o e-mail usado na compra.",
      returns: "Se o produto chegar danificado, com defeito ou diferente do pedido, deixe uma mensagem com o código do pedido e uma descrição curta. A nossa equipa analisa o caso e responde por e-mail com os passos de troca ou reembolso.",
      fallback: "Não consegui responder automaticamente. Deixe nome, e-mail e mensagem abaixo e a nossa equipa responderá por e-mail. Isto não é atendimento humano ao vivo.",
    },
    formTitle: "Deixe uma mensagem para a nossa equipa",
    formNote: "Respondemos por e-mail. Isto não é atendimento humano ao vivo.",
    name: "O seu nome",
    email: "O seu e-mail",
    order: "Código do pedido (opcional)",
    message: "Como podemos ajudar?",
    submit: "Enviar mensagem",
    sending: "A enviar…",
    sent: "Mensagem recebida. A nossa equipa responderá para o seu e-mail.",
    error: "Não foi possível enviar agora. Confira o e-mail e tente outra vez.",
    open: "Abrir chat de suporte da loja",
    close: "Fechar chat de suporte",
    reopen: "Puxar para rever o chat de suporte",
  },
} as const;

function supportTopicOf(text: string): Exclude<SupportTopic, "message"> | null {
  const q = text.toLowerCase();
  if (/(track|tracking|order status|where is|rastrea|rastre|seguimiento|estado del pedido|onde está|onde esta)/.test(q)) return "tracking";
  if (/(paypal|card|payment|pay|charged|tarjeta|pago|pagar|cartão|cartao|pagamento|cobrado)/.test(q)) return "payment";
  if (/(deliver|shipping|ship|arrive|entrega|envío|envio|llega|prazo|chega)/.test(q)) return "delivery";
  if (/(return|refund|exchange|damaged|defect|devol|reembolso|cambio|dañado|troca|devolução|defeito|danificado)/.test(q)) return "returns";
  if (/(product|size|color|colour|option|producto|tamaño|color|produto|tamanho|cor|opção)/.test(q)) return "product";
  return null;
}

function IntlSupportChat({ lifted = false }: { lifted?: boolean }) {
  const { t, locale, currency } = useLocale();
  const copy = SUPPORT_COPY[locale];
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Array<{ from: "bot" | "user"; text: string }>>([]);
  const [form, setForm] = useState({ name: "", email: "", orderCode: "", message: "" });
  const [formState, setFormState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const tabDragX = useRef<number | null>(null);
  const bottomClass = lifted ? "bottom-[92px]" : "bottom-4";

  useEffect(() => {
    const onOpen = () => { setCollapsed(false); setOpen(true); };
    window.addEventListener("vf-open-support-chat", onOpen);
    return () => window.removeEventListener("vf-open-support-chat", onOpen);
  }, []);

  const answer = (topic: SupportTopic, label?: string) => {
    if (topic === "message") {
      setShowForm(true);
      setMessages((m) => [...m, { from: "user", text: label ?? copy.leave }, { from: "bot", text: copy.formNote }]);
      return;
    }
    setMessages((m) => [...m, { from: "user", text: label ?? copy.topics[topic] }, { from: "bot", text: copy.answers[topic] }]);
  };

  const ask = () => {
    const text = question.trim();
    if (!text) return;
    setQuestion("");
    const topic = supportTopicOf(text);
    if (topic) {
      setMessages((m) => [...m, { from: "user", text }, { from: "bot", text: copy.answers[topic] }]);
    } else {
      setShowForm(true);
      setForm((f) => ({ ...f, message: f.message || text }));
      setMessages((m) => [...m, { from: "user", text }, { from: "bot", text: copy.answers.fallback }]);
    }
  };

  const submit = async () => {
    if (formState === "sending") return;
    setFormState("sending");
    try {
      await api.submitSupportMessage({
        name: form.name.trim(),
        email: form.email.trim(),
        orderCode: form.orderCode.trim(),
        message: form.message.trim(),
        locale,
        market: "intl",
        currency,
        pageUrl: window.location.href.slice(0, 500),
      });
      setFormState("sent");
      setMessages((m) => [...m, { from: "bot", text: copy.sent }]);
    } catch {
      setFormState("error");
    }
  };

  if (collapsed && !open) {
    return (
      <button type="button" aria-label={copy.reopen} title={copy.reopen}
        onClick={() => setCollapsed(false)}
        onPointerDown={(e) => { tabDragX.current = e.clientX; }}
        onPointerMove={(e) => { if (tabDragX.current !== null && tabDragX.current - e.clientX > 36) { tabDragX.current = null; setCollapsed(false); } }}
        onPointerUp={() => { tabDragX.current = null; }}
        className={`fixed right-0 z-40 flex h-11 w-[20px] touch-none items-center justify-center rounded-l-lg bg-[#07507e] shadow-md ring-1 ring-black/10 transition-all duration-300 ${bottomClass}`}>
        <ChevronLeft size={14} className="shrink-0 text-white" />
      </button>
    );
  }

  return (
    <div className={`fixed right-3 z-50 flex flex-col items-end transition-all duration-300 ${bottomClass}`}>
      {open && (
        <section aria-label={copy.title} className="mb-3 flex max-h-[76dvh] w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_18px_50px_rgba(0,0,0,0.32)] ring-1 ring-black/10">
          <header className="flex items-center gap-3 bg-[#07507e] px-4 py-3 text-white">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15"><Bot size={22} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[15px] font-extrabold leading-tight">{copy.title}</span>
              <span className="block text-xs leading-tight text-white/85">{copy.subtitle}</span>
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label={copy.close} title={copy.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
              <X size={17} />
            </button>
          </header>
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#f4f7fa] px-3.5 py-3.5">
            <p className="max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0e1b2c] shadow-sm">{copy.hello}</p>
            {messages.map((m, i) => (
              <p key={i} className={m.from === "user"
                ? "ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[#07507e] px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-sm"
                : "max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0e1b2c] shadow-sm"}>
                {m.text}
              </p>
            ))}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(Object.keys(copy.topics) as SupportTopic[]).map((topic) => (
                <button key={topic} type="button" onClick={() => answer(topic)}
                  className="min-h-9 rounded-full bg-white px-3 text-[13px] font-bold text-[#07507e] shadow-sm ring-1 ring-[#07507e]/20 active:scale-[0.98]">
                  {copy.topics[topic]}
                </button>
              ))}
            </div>
            {showForm && formState !== "sent" && (
              <div className="space-y-2 rounded-2xl bg-white p-3.5 shadow-sm">
                <p className="font-display text-sm font-extrabold text-[#0e1b2c]">{copy.formTitle}</p>
                <p className="text-xs leading-relaxed text-[#5b6b7f]">{copy.formNote}</p>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={copy.name} autoComplete="name" maxLength={100}
                  className="min-h-11 w-full rounded-xl border border-[#dde5ee] px-3 text-sm outline-none focus:border-[#07507e]" />
                <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={copy.email} autoComplete="email" inputMode="email" maxLength={160}
                  className="min-h-11 w-full rounded-xl border border-[#dde5ee] px-3 text-sm outline-none focus:border-[#07507e]" />
                <input value={form.orderCode} onChange={(e) => setForm({ ...form, orderCode: e.target.value })} placeholder={copy.order} maxLength={40}
                  className="min-h-11 w-full rounded-xl border border-[#dde5ee] px-3 text-sm outline-none focus:border-[#07507e]" />
                <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder={copy.message} rows={3} maxLength={2000}
                  className="w-full rounded-xl border border-[#dde5ee] px-3 py-2.5 text-sm outline-none focus:border-[#07507e]" />
                {formState === "error" && <p className="text-xs font-semibold text-red-700">{copy.error}</p>}
                <button type="button" disabled={formState === "sending" || form.name.trim().length < 2 || !form.email.includes("@") || form.message.trim().length < 5}
                  onClick={() => void submit()}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#07507e] px-4 text-sm font-extrabold text-white disabled:opacity-50">
                  <Send size={15} /> {formState === "sending" ? copy.sending : copy.submit}
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-[#dde5ee] bg-white px-3 py-2.5">
            <input value={question} onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") ask(); }}
              placeholder={copy.placeholder} maxLength={500}
              className="min-h-11 min-w-0 flex-1 rounded-full border border-[#dde5ee] px-3.5 text-sm outline-none focus:border-[#07507e]" />
            <button type="button" onClick={ask} aria-label={copy.send} title={copy.send}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#07507e] text-white">
              <Send size={17} />
            </button>
          </div>
        </section>
      )}
      <span className="mb-0.5 rounded-full bg-white/95 px-1 py-[1px] text-[7px] font-bold uppercase leading-tight tracking-wide text-[#07507e] shadow-sm ring-1 ring-black/5">
        {t("common.support")}
      </span>
      <div className="relative">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-label={copy.open} title={copy.open}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#07507e] text-white shadow-[0_6px_20px_rgba(0,0,0,0.28)]">
          <MessageSquare size={21} />
        </button>
        {!open && (
          <button type="button" onClick={() => setCollapsed(true)} aria-label={t("welcome.close")} title={copy.close}
            className="absolute -right-1 -top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-gray-600 shadow-md ring-1 ring-black/10">
            <X size={11} />
          </button>
        )}
      </div>
    </div>
  );
}

const WHATSAPP_SUPPORT_NUMBER = "5587991545250";

function whatsappSupportUrl(message: string) {
  // O link curto wa.me/message ignora o parâmetro de texto. O link direto
  // pelo número é o que abre o WhatsApp do cliente com a mensagem pronta.
  return `https://wa.me/${WHATSAPP_SUPPORT_NUMBER}?text=${encodeURIComponent(message)}`;
}

/**
 * Botão flutuante de WhatsApp para suporte (só Brasil): abre o WhatsApp
 * do dono (número (87) 99154-5250, exibido no botão) com a mensagem pronta
 * "Olá! Preciso de ajuda com minha compra na VF Shop.".
 * Fica no canto inferior direito; com `lifted`, sobe para não ficar
 * atrás da barra inferior de compra da página de vendas.
 */
export function WhatsAppSupport({ lifted = false }: { lifted?: boolean; genericIcon?: boolean }) {
  const { t, locale, isIntl } = useLocale();
  // Fora do Brasil: chat interno com robozinho, sem WhatsApp.
  if (isIntl) return <IntlSupportChat lifted={lifted} />;
  const [collapsed, setCollapsed] = useState(false);
  const tabDragX = useRef<number | null>(null);
  // Mensagem que já abre preenchida no WhatsApp do cliente: editável
  // no Admin (WhatsApp / Atendimento). Usa a mesma consulta da loja,
  // já em cache nas páginas que mostram o botão.
  const store = useQuery({ queryKey: ["store"], queryFn: () => api.getStore({}) });
  // A mensagem editável do Admin é em português: só vale para o
  // visitante em português. EN/ES abrem com a mensagem no idioma deles.
  const message =
    (locale === "pt"
      ? store.data?.settings.whatsappWelcomeMessage?.trim()
      : "") || t("common.whatsappMessage");
  const bottomClass = lifted ? "bottom-[92px]" : "bottom-4";
  const reopen = () => setCollapsed(false);

  // Gavetinha: apertou o X, o botão some e fica só uma abinha pequena
  // na lateral direita (igual à gavetinha do storyzinho); puxar a
  // abinha para dentro (ou tocar nela) traz o botão de volta.
  if (collapsed) {
    return (
      <button
        type="button"
        aria-label={t("common.whatsappReopen")}
        title={t("common.whatsappReopen")}
        onClick={reopen}
        onPointerDown={(e) => {
          tabDragX.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (tabDragX.current !== null && tabDragX.current - e.clientX > 36) {
            tabDragX.current = null;
            reopen();
          }
        }}
        onPointerUp={() => {
          tabDragX.current = null;
        }}
        className={`fixed right-0 z-40 flex h-11 w-[20px] touch-none items-center justify-center rounded-l-lg bg-[#25d366] shadow-md ring-1 ring-black/10 transition-all duration-300 ${bottomClass}`}
      >
        <ChevronLeft size={14} className="shrink-0 text-white" />
      </button>
    );
  }

  return (
    <div
      className={`fixed right-3 z-40 flex flex-col items-center transition-all duration-300 ${bottomClass}`}
    >
      <span className="mb-0.5 rounded-full bg-white/95 px-1 py-[1px] text-[7px] font-bold uppercase leading-tight tracking-wide text-[#128c4a] shadow-sm ring-1 ring-black/5">
        {t("common.support")}
      </span>
      <div className="relative">
        <a
          href={whatsappSupportUrl(message)}
          target="_blank"
          rel="noreferrer"
          aria-label={`${t("common.whatsappSupport")} (87) 99154-5250`}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#25d366] text-white shadow-[0_6px_20px_rgba(0,0,0,0.28)]"
        >
          {/* Ícone do WhatsApp menorzinho (29/12/2026): balão com telefone, verde reconhecível, nome suporte bem pequeno acima e X para recolher para a gavetinha. */}
          <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /><g transform="translate(7.2 7.2) scale(0.4)" fill="currentColor" stroke="none"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></g></svg>
        </a>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label={t("welcome.close")}
          title={t("common.whatsappClose")}
          className="absolute -right-1 -top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-gray-600 shadow-md ring-1 ring-black/10"
        >
          <X size={11} />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bloco de benefícios de entrega na página de vendas, no modelo do
// print enviado pelo dono (frete grátis circulado em vermelho).
//
// Mostra, logo abaixo do preço:
//   1. "Frete Grátis para <Cidade> (UF) e Região" + "Prazo de entrega
//      de 3 a 5 dias úteis (Podendo haver variações)" — prazo de
//      ENTREGA, não de envio. A cidade é a detectada automaticamente
//      (geolocalização do navegador, depois IP, depois texto genérico
//      "para todo o Brasil"); nunca inventa cidade.
//   2. "Devolução grátis. Até 7 dias a partir do recebimento"
//   3. "Compra Garantida. Saia satisfeito ou devolvemos o dinheiro"
//   4. "Mais vendido entre os produtos da coleção."
// A detecção tenta, nesta ordem, sem travar a página:
//   1. Geolocalização do navegador (pede permissão quando for o caso) +
//      geocodificação reversa no Nominatim (OpenStreetMap, sem chave);
//   2. Localização por IP (ipapi.co, sem chave) — só vale se for no Brasil;
//   3. Se nada for confiável, texto genérico "Frete Grátis para todo o
//      Brasil e Região".
// O resultado fica guardado na sessão (sessionStorage `vf-delivery-city`)
// para não pedir de novo a cada troca de página. O prazo vem do frete
// padrão configurado no Admin (campo `eta`, ex. "3 a 5 dias úteis");
// sem números no prazo, usa 3 a 5 dias úteis.
// ---------------------------------------------------------------------------

const DELIVERY_CITY_KEY = "vf-delivery-city";

export type DeliveryLocation = { city: string; uf: string };

/** Extrai o prazo (mín., máx.) em dias de um texto de frete do Admin. */
export function parseDeliveryEta(eta: string): [number, number] {
  const range = eta.match(/(\d+)\s*(?:a|to|-|–)\s*(\d+)/i);
  if (range) return [Number(range[1]), Number(range[2])];
  const single = eta.match(/(\d+)/);
  if (single) return [Number(single[1]), Number(single[1])];
  return [3, 5];
}

// ---------------------------------------------------------------------------
// Estimativa de entrega no formato curto do Mercado Livre: "Chegará entre
// 14 e 16/dez" — as datas são hoje + o prazo do Admin (em dias ÚTEIS,
// ex. 3 a 5), pulando sábado e domingo. Nunca inventa cidade nem data:
// o prazo vem do frete configurado no Admin e a data de hoje é a do
// navegador do visitante.
// ---------------------------------------------------------------------------

const MONTH_SHORT: Record<Locale, string[]> = {
  pt: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
};

/** Soma dias úteis (pula sábado e domingo) a partir de uma data. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let remaining = Math.max(0, days);
  while (remaining > 0) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) remaining -= 1;
  }
  return d;
}

/** Um dia no formato curto do idioma: "14/dez" (PT/ES) ou "Dec 14" (EN), sempre com dia de dois dígitos ("07/jan"). */
function formatShortDayMonth(d: Date, locale: Locale): string {
  const month = MONTH_SHORT[locale][d.getMonth()] ?? "";
  const day = String(d.getDate()).padStart(2, "0");
  return locale === "en" ? `${month} ${day}` : `${day}/${month}`;
}

/**
 * As duas pontas da estimativa ("de" e "até") para hoje + prazo.
 * No mesmo mês, a primeira ponta sai só com o dia ("14") e a segunda
 * com dia/mês ("16/dez"), como no Mercado Livre; em meses diferentes,
 * as duas saem com dia/mês ("28/dez" e "2/jan"). Em inglês, o mês vai
 * na primeira ponta ("Dec 14" e "16").
 */
export function deliveryRangeParts(
  minDays: number,
  maxDays: number,
  locale: Locale,
): { from: string; to: string } {
  const today = new Date();
  const fromDate = addBusinessDays(today, minDays);
  const toDate = addBusinessDays(today, Math.max(minDays, maxDays));
  const sameMonth =
    fromDate.getMonth() === toDate.getMonth() &&
    fromDate.getFullYear() === toDate.getFullYear();
  if (locale === "en") {
    return {
      from: formatShortDayMonth(fromDate, locale),
      to: sameMonth ? String(toDate.getDate()).padStart(2, "0") : formatShortDayMonth(toDate, locale),
    };
  }
  return {
    from: sameMonth ? String(fromDate.getDate()).padStart(2, "0") : formatShortDayMonth(fromDate, locale),
    to: formatShortDayMonth(toDate, locale),
  };
}

function cleanCityName(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim().replace(/\s+/g, " ");
  // Só nomes plausíveis de cidade: letras (com acento), espaços e hífen.
  if (s.length < 2 || s.length > 60) return "";
  if (!/^[\p{L}\s.'-]+$/u.test(s)) return "";
  return s;
}

function cleanUf(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(s) ? s : "";
}

async function fetchJson(
  url: string,
  timeoutMs: number,
): Promise<Record<string, unknown> | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Detecta a cidade/UF do visitante no Brasil só pela localização por
 * IP, sem pedir permissão ao navegador. Devolve null quando não dá
 * para detectar com confiança.
 */
export async function detectDeliveryLocation(): Promise<DeliveryLocation | null> {
  // Sem pedir permissão de localização na página de vendas: o aviso do
  // navegador assusta cliente frio e pode cobrir preço/botão. A cidade
  // é só um reforço do texto de frete; a detecção silenciosa por IP
  // basta e, sem cidade confiável, o texto genérico continua correto.
  // Localização por IP (só vale se for no Brasil).
  const ip = await fetchJson("https://ipapi.co/json/", 6000);
  if (ip && String(ip.country_code ?? "").toUpperCase() === "BR") {
    const city = cleanCityName(ip.city);
    if (city) return { city, uf: cleanUf(ip.region_code) };
  }
  return null;
}


/** Chat de devolução (30/12/2026): perguntas automáticas passo a passo,
 *  foto do produto quando faz sentido e resumo final para a loja analisar.
 *  Não promete reembolso automático: a loja analisa e decide. */
export function ReturnChat({ isIntl }: { isIntl: boolean }) {
  const [step, setStep] = useState(0);
  const [reason, setReason] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const reasons = isIntl
    ? ["Arrived broken or damaged", "Arrived with a defect / not working", "Different from what I ordered", "I changed my mind"]
    : ["Chegou quebrado ou danificado", "Chegou com defeito / não funciona", "Veio diferente do que pedi", "Mudei de ideia"];
  const needsPhoto = /quebrado|defeito|diferente|broken|defect|Different/i.test(reason);
  const bubble = "max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3 py-2 text-[13px] leading-relaxed text-gray-800 shadow-sm ring-1 ring-black/5";
  const chip = "min-h-11 rounded-full bg-white px-3 py-2 text-left text-[13px] font-semibold text-[#07507e] ring-1 ring-[#07507e]/25 active:bg-blue-50";
  const inputCls = "min-h-11 w-full rounded-xl bg-white px-3 py-2 text-sm text-gray-900 ring-1 ring-black/10 outline-none focus:ring-2 focus:ring-[#07507e]";
  const summary = isIntl
    ? `Hello! I would like to request a return analysis at VF Shop.\nOrder code: ${orderCode}\nName: ${name}\nWhat happened: ${reason}\nDetails: ${detail || "-"}\n${photoName ? "I have a photo of the product to send here in this chat." : ""}`
    : `Olá! Quero pedir a análise de devolução na VF Shop.\nCódigo do pedido: ${orderCode}\nNome: ${name}\nO que aconteceu: ${reason}\nDetalhes: ${detail || "-"}\n${photoName ? "Tenho a foto do produto para enviar aqui nesta conversa." : ""}`;
  return (
    <div className="mt-2 space-y-2 rounded-2xl bg-[#eef6fb] p-3 ring-1 ring-black/5" aria-live="polite">
      <div className={bubble}>{isIntl ? "Hi! I will help with your return. What happened with your product?" : "Oi! Vou te ajudar com a devolução. O que aconteceu com o seu produto?"}</div>
      {step === 0 && (
        <div className="flex flex-wrap gap-2">
          {reasons.map((r) => (
            <button key={r} type="button" className={chip} onClick={() => { setReason(r); setStep(1); }}>{r}</button>
          ))}
        </div>
      )}
      {reason && <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[#07507e] px-3 py-2 text-[13px] font-semibold text-white">{reason}</div>}
      {step >= 1 && (
        <>
          <div className={bubble}>{isIntl ? "Got it. What is your order code and your name?" : "Entendi. Qual é o código do seu pedido e o seu nome?"}</div>
          {step === 1 ? (
            <div className="space-y-2">
              <input className={inputCls} value={orderCode} onChange={(e) => setOrderCode(e.target.value)} placeholder={isIntl ? "Order code" : "Código do pedido"} autoComplete="off" />
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={isIntl ? "Your name" : "Seu nome"} autoComplete="name" />
              <button type="button" disabled={!orderCode.trim() || !name.trim()} onClick={() => setStep(2)} className="min-h-11 w-full rounded-full bg-[#00a650] px-4 font-bold text-white disabled:opacity-40">{isIntl ? "Continue" : "Continuar"}</button>
            </div>
          ) : (
            <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[#07507e] px-3 py-2 text-[13px] font-semibold text-white">{orderCode} · {name}</div>
          )}
        </>
      )}
      {step >= 2 && (
        <>
          <div className={bubble}>{needsPhoto
            ? (isIntl ? "Can you send a photo showing how the product arrived? That helps our team analyze it." : "Você consegue enviar uma foto mostrando como o produto está? Isso ajuda nossa equipe a analisar.")
            : (isIntl ? "Tell us a little more about what happened." : "Conta um pouquinho mais sobre o que aconteceu.")}</div>
          {step === 2 ? (
            <div className="space-y-2">
              {needsPhoto && (
                <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-white px-4 text-[13px] font-bold text-[#07507e] ring-1 ring-[#07507e]/25">
                  {photoName ? (isIntl ? "Change photo" : "Trocar foto") : (isIntl ? "Choose product photo" : "Escolher foto do produto")}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhotoName(f.name); setPhotoUrl(URL.createObjectURL(f)); } }} />
                </label>
              )}
              {photoUrl && <img src={photoUrl} alt={isIntl ? "Product photo" : "Foto do produto"} className="max-h-44 w-full rounded-xl object-cover" />}
              <textarea className={inputCls} value={detail} onChange={(e) => setDetail(e.target.value)} rows={3} placeholder={isIntl ? "Describe what happened (optional)" : "Descreva o que aconteceu (opcional)"} />
              <button type="button" onClick={() => setStep(3)} className="min-h-11 w-full rounded-full bg-[#00a650] px-4 font-bold text-white">{isIntl ? "See summary" : "Ver resumo"}</button>
            </div>
          ) : null}
        </>
      )}
      {step >= 3 && (
        <>
          <div className={bubble}>
            <p className="font-bold">{isIntl ? "Summary for analysis" : "Resumo para análise"}</p>
            <p className="mt-1 whitespace-pre-line">{summary}</p>
            <p className="mt-2 text-gray-500">{isIntl ? "Our team will analyze your case and guide the next steps. The refund is not automatic." : "Nossa equipe vai analisar o seu caso e orientar os próximos passos. O reembolso não é automático."}</p>
          </div>
          {!isIntl ? (
            <a href={whatsappSupportUrl(summary)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center rounded-full bg-[#00a650] px-4 text-center font-bold text-white">
              Enviar para análise no suporte
            </a>
          ) : (
            <a href={`mailto:suporte.vfshop@gmail.com?subject=${encodeURIComponent("Return analysis - VF Shop")}&body=${encodeURIComponent(summary)}`} className="flex min-h-11 items-center justify-center rounded-full bg-[#00a650] px-4 text-center font-bold text-white">
              Send for analysis to support
            </a>
          )}
          {photoName && <p className="text-center text-[12px] text-gray-500">{isIntl ? "Attach the chosen photo in the support chat." : "Anexe a foto escolhida na conversa com o suporte."}</p>}
          <button type="button" onClick={() => { setStep(0); setReason(""); setDetail(""); setPhotoName(""); setPhotoUrl(""); }} className="min-h-11 w-full text-[13px] font-semibold text-[#07507e] underline underline-offset-2">{isIntl ? "Start over" : "Começar de novo"}</button>
        </>
      )}
    </div>
  );
}

export function DeliveryEstimate({ settings, intlShippingIncluded = false }: { settings: Settings; intlShippingIncluded?: boolean }) {
  const { t, isIntl, locale, money } = useLocale();
  const [loc, setLoc] = useState<DeliveryLocation | null>(null);
  const [done, setDone] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showReturn, setShowReturn] = useState(false);

  // Prazo do frete padrão configurado no Admin (campo `eta`); padrão 3 a 5.
  // No mercado internacional o prazo NÃO é o do Brasil: é o do frete
  // internacional (5 a 15 dias úteis, igual ao checkout internacional),
  // e o preço é o frete internacional do Admin (exibido em US$).
  // Antes este bloco usava o prazo brasileiro (3 a 5) também para fora,
  // mostrando "Chegará entre 15 e 22/dez" numa entrega internacional.
  const INTL_ETA: [number, number] = [5, 15];
  const standard =
    settings.shippingOptions.find((o) => o.id === "padrao") ??
    settings.shippingOptions[0];
  const [minDays, maxDays] = isIntl
    ? INTL_ETA
    : parseDeliveryEta(standard?.eta ?? "");
  // Estimativa estilo Mercado Livre: "Chegará entre 14 e 16/dez" —
  // hoje + prazo do Admin em dias úteis. Não depende da cidade, então
  // aparece na hora, sem esperar a detecção de localização.
  const range = deliveryRangeParts(minDays, maxDays, locale);
  const arrives = t("store.deliveryArrives", { from: range.from, to: range.to });

  useEffect(() => {
    // Fora do Brasil não pede localização brasileira: o bloco
    // internacional não usa cidade/UF.
    if (isIntl) { setDone(true); return; }
    let cancelled = false;
    // Cidade já detectada nesta sessão: não pede de novo.
    try {
      const cached = sessionStorage.getItem(DELIVERY_CITY_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as DeliveryLocation;
        if (parsed?.city) {
          setLoc(parsed);
          setDone(true);
          return;
        }
      }
    } catch {
      /* cache corrompido — detecta de novo */
    }
    void detectDeliveryLocation().then((found) => {
      if (cancelled) return;
      if (found) {
        try {
          sessionStorage.setItem(DELIVERY_CITY_KEY, JSON.stringify(found));
        } catch {
          /* sem storage — a detecção roda de novo na próxima página */
        }
        setLoc(found);
      }
      setDone(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Título do frete: cidade detectada, ou genérico enquanto detecta
  // ou quando não dá para detectar com confiança.
  const freeTitle = isIntl
    ? intlShippingIncluded
      ? t("store.deliveryFreeIntlIncluded", { min: minDays, max: maxDays })
      : t("store.deliveryFreeIntl", {
          price: money(settings.intlShippingCents),
          min: minDays,
          max: maxDays,
        })
    : !done || !loc
      ? t("store.deliveryFreeAll")
      : t("store.deliveryFreeTo", {
          city: loc.uf ? `${loc.city} (${loc.uf})` : loc.city,
        });

  return (
    <div className="mt-2">
      <div className="flex items-start gap-2">
        <Truck size={20} className="mt-0.5 shrink-0 text-[#00a650]" />
        <div className="min-w-0">
          <p className="text-[15px] font-bold leading-snug text-[#00a650]">{arrives}</p>
          <p className="mt-0.5 text-sm leading-snug text-[var(--text)]">{freeTitle}</p>
          {!isIntl && (
            <div className="mt-1.5">
              <ShippingBadges />
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            aria-expanded={showDetails}
            className="mt-0.5 text-left text-sm font-semibold text-[#3483fa] hover:underline"
          >
            {showDetails ? t("store.deliveryDetailsHide") : t("store.deliveryDetails")}
          </button>
        </div>
      </div>
      {showDetails && (
        <div className="mt-2 rounded-xl bg-[#f4f6f7] p-3 text-sm">
          <p className="text-[var(--dim)]">
            {t("store.deliveryEta", { min: minDays, max: maxDays })}
          </p>
          <ul className="mt-2 space-y-1.5">
            {isIntl ? (
              <li className="flex items-center justify-between gap-2">
                <span className="font-semibold">{t("checkout.intlShipping")}</span>
                <span className="text-[var(--dim)]">
                  {t("checkout.intlShippingEta")} · {intlShippingIncluded ? t("checkout.free") : money(settings.intlShippingCents)}
                </span>
              </li>
            ) : (
              settings.shippingOptions.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{o.name}</span>
                  <span className="text-[var(--dim)]">
                    {o.eta} · {o.priceCents === 0 ? t("checkout.free") : money(o.priceCents)}
                  </span>
                </li>
              ))
            )}
          </ul>
          <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
            <div>
              <button
                type="button"
                onClick={() => setShowReturn((v) => !v)}
                aria-expanded={showReturn}
                className="flex min-h-11 w-full items-start gap-2 text-left"
              >
                <RotateCcw size={18} className="mt-0.5 shrink-0 text-[#00a650]" />
                <span>
                  <span className="font-bold text-[#00a650] underline decoration-dotted underline-offset-2">{t("store.deliveryReturnTitle")}</span>{" "}
                  <span className="text-gray-500">{t("store.deliveryReturnText")}</span>
                </span>
              </button>
              {showReturn && <ReturnChat isIntl={isIntl} />}
            </div>
            <p className="flex items-start gap-2">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#2563eb]" />
              <span>
                <span className="font-bold text-[#2563eb]">{t("store.deliveryGuaranteeTitle")}</span>{" "}
                <span className="text-gray-500">{t("store.deliveryGuaranteeText")}</span>
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Award size={18} className="mt-0.5 shrink-0 text-[#2563eb]" />
              <span>
                <span className="font-bold text-[#2563eb]">{t("store.deliveryBestTitle")}</span>{" "}
                <span className="text-gray-500">{t("store.deliveryBestText")}</span>
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Convite discreto para instalar a VF Shop como aplicativo (PWA).
 *  No Android/Chrome abre a instalação de verdade; no iPhone mostra o
 *  passo a passo curto. Some quando já está aberto pelo ícone. Nada de
 *  popup cobrindo a compra — mora no rodapé. */
export function InstallAppButton({
  settings,
  variant = "dark",
  localeOverride,
}: {
  settings?: Settings;
  /** "dark" = rodapé azul; "light" = painel do afiliado/Admin. */
  variant?: "dark" | "light";
  localeOverride?: Locale;
} = {}) {
  const { t: localeT } = useLocale();
  const t = localeOverride
    ? (key: string, vars?: Record<string, string | number>) => translate(localeOverride, key, vars)
    : localeT;
  const [, setTick] = useState(0);
  const [showSteps, setShowSteps] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => onInstallAvailabilityChange(() => setTick((n) => n + 1)), []);
  // Instalou (pelo botão ou pelo menu): o cupom do aplicativo aparece
  // aqui mesmo, com copiar e aplicar no checkout.
  useEffect(() => {
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);
  if (isStandaloneApp()) return null;
  const couponEnabled = settings?.appCouponEnabled !== false;
  const couponPercent = settings?.appCouponPercent ?? 20;
  const onClick = async () => {
    if (canInstallWithPrompt()) {
      const accepted = await promptInstall();
      if (accepted) setInstalled(true);
      else setShowSteps(true);
      return;
    }
    setShowSteps((v) => !v);
  };
  const light = variant === "light";
  return (
    <div className={`mx-auto flex max-w-md flex-col items-center gap-2 ${light ? "" : "mt-6"}`}>
      <button
        type="button"
        onClick={onClick}
        className={
          light
            ? "font-display flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#07507e] px-5 font-black text-white active:scale-[0.98]"
            : "flex items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white/90"
        }
      >
        <Download size={16} className={light ? "" : "text-white/80"} /> {t("app.install")}
      </button>
      <p className={`text-center text-xs leading-relaxed ${light ? "text-[var(--dim)]" : "text-white/70"}`}>{t("app.installHint")}</p>
      {couponEnabled && !installed ? (
        <p className={`text-center text-xs font-bold leading-relaxed ${light ? "text-emerald-600" : "text-emerald-300"}`}>
          {t("app.couponHint", { p: couponPercent, code: APP_COUPON_CODE })}
        </p>
      ) : null}
      {couponEnabled && installed ? (
        <div className="w-full text-left">
          <p className={`mb-2 text-center text-sm font-black ${light ? "" : "text-white"}`}>
            {t("app.couponTitle", { p: couponPercent })}
          </p>
          <CouponReveal code={APP_COUPON_CODE} dark localeOverride={localeOverride} />
        </div>
      ) : null}
      {showSteps ? (
        <p className={light ? "rounded-lg bg-[var(--space-surface-alt)] px-4 py-2.5 text-center text-xs leading-relaxed text-[var(--dim)]" : "rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-xs leading-relaxed text-white/90"}>
          {isIOS() ? t("app.iosSteps") : t("app.androidSteps")}
        </p>
      ) : null}
    </div>
  );
}

export function Footer({ settings, branding, market, localeOverride }: { settings?: Settings; branding?: { storeName: string; logoUrl: string }; market?: "br" | "intl"; localeOverride?: Locale } = {}) {
  const { t: localeT, isIntl: localeIntl } = useLocale();
  const t = localeOverride
    ? (key: string, vars?: Record<string, string | number>) => translate(localeOverride, key, vars)
    : localeT;
  // Mercado manda nas bandeiras/selos: vitrine internacional aberta do
  // Brasil mostra bandeiras da gringa, sem boleto/Pix/Elo nem selos BR.
  const intl = market ? market === "intl" : localeIntl;
  const cnpj = settings?.footerCnpj?.trim() ?? "";
  const whatsappHref = whatsappSupportUrl(
    settings?.whatsappWelcomeMessage?.trim() || t("common.whatsappMessage"),
  );
  const officialBranding = !branding || branding.storeName === "VF Shop";
  const [footerInfo, setFooterInfo] = useState<"protected" | "refund" | null>(null);
  return (
    <footer
      className="mt-10 px-4 pb-10 pt-8 text-center text-white"
      style={{ background: "linear-gradient(180deg, #0b7ab8 0%, #07507e 78%, #064a75 100%)" }}
    >
      {branding && (branding.logoUrl || branding.storeName !== "VF Shop") ? (
        <div className="mb-4 flex justify-center rounded-2xl bg-white px-4 py-3"><Logo height={44} src={branding.logoUrl} name={branding.storeName} /></div>
      ) : null}
      {!intl && officialBranding ? (
        <div className="mx-auto max-w-xl text-sm leading-relaxed text-white/92">
          <p className="font-display text-base font-bold text-white">VF Shop — Loja online</p>
          {cnpj ? <p>CNPJ: {cnpj}</p> : null}
          <p>Rua Hannemann, 415 - Canindé, São Paulo - SP, 03031-040</p>
          <p>
            Atendimento no{" "}
            <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center px-1 font-semibold text-white underline underline-offset-2">
              suporte
            </a>{" "}
            e{" "}
            <a href="mailto:suporte.vfshop@gmail.com" className="inline-flex min-h-11 items-center px-1 font-semibold text-white underline underline-offset-2">
              e-mail
            </a>
          </p>
        </div>
      ) : null}
      <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/92">
        © {branding && branding.storeName !== "VF Shop" ? branding.storeName : t("footer.institutional")} | 2026 - {t("footer.rights").replace(/^© 2026 VF Shop\.?\s*/i, "")}
      </p>
      <p className="mb-3 mt-7 font-display text-lg font-bold text-white">
        {t("footer.paymentMethods")}
      </p>
      <PaymentBadges intl={intl} />
      {!intl ? (
        <>
          <p className="mb-3 mt-7 font-display text-lg font-bold text-white">
            Formas de envio
          </p>
          <div className="flex justify-center">
            <ShippingBadges large />
          </div>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-white/80">
            Envio para todo o Brasil, com código de rastreio do pedido.
          </p>
        </>
      ) : null}
      <div className="mx-auto mt-7 flex max-w-md flex-col items-center gap-3">
        <div className="flex w-full flex-wrap items-stretch justify-center gap-3">
          <button
            type="button"
            aria-expanded={footerInfo === "protected"}
            onClick={() => setFooterInfo((v) => (v === "protected" ? null : "protected"))}
            className="flex min-h-12 min-w-[150px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white/90 active:bg-white/20"
          >
            <ShieldCheck size={18} className="text-white/80" /> {t("footer.protected")}
          </button>
          <button
            type="button"
            aria-expanded={footerInfo === "refund"}
            onClick={() => setFooterInfo((v) => (v === "refund" ? null : "refund"))}
            className="flex min-h-12 min-w-[150px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white/90 active:bg-white/20"
          >
            <BadgeCheck size={18} className="text-white/80" /> {t("footer.refund")}
          </button>
        </div>
        <span className="flex items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white/90">
          <Lock size={18} className="text-white/80" /> {t("footer.ssl")}
        </span>
        {footerInfo ? (
          <div className="w-full rounded-lg border border-white/25 bg-white/10 px-4 py-3 text-left text-xs leading-relaxed text-white/90">
            <p className="mb-1 font-display text-sm font-bold text-white">{t(footerInfo === "protected" ? "footer.protected" : "footer.refund")}</p>
            <p>{t(footerInfo === "protected" ? "footer.protectedInfo" : "footer.refundInfo")}</p>
            {!intl ? (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-2">suporte</a>
                <a href="mailto:suporte.vfshop@gmail.com" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-2">suporte.vfshop@gmail.com</a>
              </p>
            ) : (
              <p className="mt-2">
                <a href="mailto:suporte.vfshop@gmail.com" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-2">suporte.vfshop@gmail.com</a>
              </p>
            )}
          </div>
        ) : null}
      </div>
      <InstallAppButton settings={settings} localeOverride={localeOverride} />
      <button
        type="button"
        onClick={() =>
          window.dispatchEvent(new CustomEvent("vf:cookie-preferences"))
        }
        className="mt-2 inline-flex min-h-12 items-center px-3 text-xs font-semibold text-white/75 underline underline-offset-2"
      >
        {t("cookie.preferences")}
      </button>
    </footer>
  );
}

