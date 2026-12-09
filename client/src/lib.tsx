import { useEffect, useRef, useState, type ReactNode } from "react";
import { ShieldCheck, Lock, BadgeCheck, Star, ChevronLeft, Truck, X } from "lucide-react";
import { useLocale } from "./i18n";
import { api, type ApiResponse } from "./api";
import logoImg from "./assets/logo.jpg";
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
import productVideo from "./assets/product-video.mp4";
import productVideoPoster from "./assets/product-video-poster.jpg";

/** Product demo video supplied by the owner (26s, scrubber in action). */
export const PRODUCT_VIDEO = productVideo;
export const PRODUCT_VIDEO_POSTER = productVideoPoster;
import couponBannerImg from "./assets/coupon-banner.jpg";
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

export const COUPON_BANNER = couponBannerImg;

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

export type StoreData = ApiResponse<typeof api, "getStore">;
export type Settings = StoreData["settings"];
export type Review = StoreData["reviews"][number];
export type OrderT = NonNullable<ApiResponse<typeof api, "getOrder">["order"]>;

export const ASSETS: Record<string, string> = {
  hero: heroImg,
  "vs-clean": vsImg,
  speeds: speedsImg,
  battery: batteryImg,
  heads: headsImg,
  rotation: rotationImg,
  sizes: sizesImg,
  uses: usesImg,
  specs: specsImg,
  "demo-gif": demoGif,
  ...REVIEW_PHOTOS,
};

/** Default gallery (owner's uploaded photos) used until Admin adds URLs. */
export const DEFAULT_GALLERY: string[] = [
  heroImg,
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
  return content;
}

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
  "asset:heads",
  "asset:speeds",
  "asset:battery",
  "asset:sizes",
  "asset:rotation",
  "asset:uses",
  "asset:specs",
];

export function galleryOf(s: Settings): string[] {
  const urls = s.photos.map((p) => p.trim()).filter(Boolean);
  return urls.length > 0 ? urls.map((u) => resolveMedia(u)) : DEFAULT_GALLERY;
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

/** Countdown that persists its deadline across in-app navigation. */
export function useCountdown(minutes: number): string {
  const [label, setLabel] = useState("00:00");
  useEffect(() => {
    const KEY = "vf-offer-deadline";
    let deadline = Number(sessionStorage.getItem(KEY) ?? 0);
    if (!deadline || deadline < Date.now() || deadline > Date.now() + minutes * 60_000 + 60_000) {
      deadline = Date.now() + minutes * 60_000;
      sessionStorage.setItem(KEY, String(deadline));
    }
    const tick = () => {
      let left = Math.max(0, deadline - Date.now());
      if (left === 0) {
        deadline = Date.now() + minutes * 60_000;
        sessionStorage.setItem(KEY, String(deadline));
        left = deadline - Date.now();
      }
      const m = Math.floor(left / 60_000);
      const sec = Math.floor((left % 60_000) / 1000);
      setLabel(`${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [minutes]);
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

export function Logo({ height = 44 }: { height?: number }) {
  return (
    <img
      src={logoImg}
      alt="VF Shop — Ofertas & Tecnologia"
      style={{ height }}
      className="w-auto object-contain"
    />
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
 * Selos das formas de pagamento no rodapé. No mercado internacional
 * (EN/ES), as formas só do Brasil — Elo, Hipercard, Aura, Pix e boleto
 * — não aparecem; entra o PayPal no lugar. Cartões internacionais
 * (Visa, Mastercard, Amex, Diners, Discover) valem nos dois mercados.
 */
export function PaymentBadges() {
  const { isIntl } = useLocale();
  const t = "text-[10px] font-extrabold italic tracking-tight";
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge label="Visa">
          <span className={`${t} text-[#1a1f71]`}>VISA</span>
        </Badge>
        <Badge label="Mastercard">
          <svg viewBox="0 0 36 22" className="h-5 w-8" aria-hidden="true">
            <circle cx="13" cy="11" r="8" fill="#eb001b" />
            <circle cx="23" cy="11" r="8" fill="#f79e1b" fillOpacity="0.85" />
          </svg>
        </Badge>
        <Badge label="American Express">
          <span className="flex h-5 w-10 items-center justify-center rounded-sm bg-[#2e77bc] text-[8px] font-extrabold tracking-wide text-white">
            AMEX
          </span>
        </Badge>
        {!isIntl && (
          <Badge label="Elo">
            <span className={`${t} text-[#00a4a6]`}>
              elo<span className="text-[#fdb913]">.</span>
            </span>
          </Badge>
        )}
        {!isIntl && (
          <Badge label="Hipercard">
            <span className="text-[8px] font-extrabold uppercase leading-none text-[#b3132b]">
              Hiper
              <br />
              card
            </span>
          </Badge>
        )}
        <Badge label="Diners Club">
          <svg viewBox="0 0 36 22" className="h-5 w-8" aria-hidden="true">
            <circle cx="18" cy="11" r="9" fill="#0079be" />
            <path d="M18 2 a9 9 0 0 1 0 18 z" fill="#ffffff" />
          </svg>
        </Badge>
        <Badge label="Discover">
          <span className="text-[8px] font-extrabold uppercase tracking-tight text-[#f48120]">
            DISCOVER
          </span>
        </Badge>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {!isIntl && (
          <Badge label="Aura">
            <span className={`${t} lowercase text-[#ed1c24]`}>aura</span>
          </Badge>
        )}
        {isIntl ? (
          <Badge label="PayPal">
            <span className="flex h-5 w-12 items-center justify-center rounded-sm bg-[#003087] text-[9px] font-black italic tracking-tight text-white">
              PayPal
            </span>
          </Badge>
        ) : (
          <>
            <Badge label="Pix">
              <span className="flex items-center gap-1">
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path
                    fill="#32bcad"
                    d="M12 2.7 21.3 12 12 21.3 2.7 12zm0 3.1L6.1 12l5.9 6.2 5.9-6.2z"
                    opacity="0.9"
                  />
                </svg>
                <span className="text-[10px] font-bold text-[#32bcad]">pix</span>
              </span>
            </Badge>
            <Badge label="Boleto Bancário">
              <span className="flex items-center gap-1" aria-hidden="true">
                <svg viewBox="0 0 30 16" className="h-4 w-7">
                  <rect x="1" y="1" width="3" height="14" fill="#333" />
                  <rect x="6" y="1" width="2" height="14" fill="#333" />
                  <rect x="10" y="1" width="4" height="14" fill="#333" />
                  <rect x="16" y="1" width="2" height="14" fill="#333" />
                  <rect x="20" y="1" width="3" height="14" fill="#333" />
                  <rect x="25" y="1" width="2" height="14" fill="#333" />
                </svg>
                <span className="text-[7px] font-bold uppercase leading-none text-gray-700">
                  Boleto
                </span>
              </span>
            </Badge>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Seção "Parcele suas compras nas melhores bandeiras" — mesmo design da
 * loja de referência: cartão cinza claro, ícone de cartão em círculo
 * branco, título com a segunda linha em verde e as bandeiras American
 * Express, boleto, Mastercard, Visa e Elo em uma linha, com o Pix
 * centralizado na linha de baixo. No mercado internacional (EN/ES),
 * boleto, Elo e Pix não existem: saem o boleto, o Elo e o Pix e entra o
 * PayPal, e o título vira "Pague com PayPal ou cartão".
 */
export function InstallmentBrands() {
  const { t, isIntl } = useLocale();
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
        <span role="img" aria-label="American Express" title="American Express" className={`${chip} bg-[#2e77bc] px-1 text-center text-[8px] font-extrabold leading-tight tracking-wide text-white`}>
          AMERICAN EXPRESS
        </span>
        {!isIntl && (
          <span role="img" aria-label="Boleto bancário" title="Boleto bancário" className={`${chip} bg-white`}>
            <svg viewBox="0 0 44 20" className="h-6 w-11" aria-hidden="true">
              <rect x="2" y="2" width="3" height="16" fill="#222" />
              <rect x="7" y="2" width="1.6" height="16" fill="#222" />
              <rect x="10.5" y="2" width="3.4" height="16" fill="#222" />
              <rect x="16" y="2" width="1.6" height="16" fill="#222" />
              <rect x="19.5" y="2" width="2.6" height="16" fill="#222" />
              <rect x="24" y="2" width="1.6" height="16" fill="#222" />
              <rect x="27.5" y="2" width="3.4" height="16" fill="#222" />
              <rect x="33" y="2" width="1.6" height="16" fill="#222" />
              <rect x="36.5" y="2" width="2.6" height="16" fill="#222" />
              <rect x="0" y="9" width="44" height="2" fill="#7c3aed" opacity="0.85" />
            </svg>
          </span>
        )}
        <span role="img" aria-label="Mastercard" title="Mastercard" className={`${chip} bg-[#25272b]`}>
          <svg viewBox="0 0 36 22" className="h-6 w-10" aria-hidden="true">
            <circle cx="13" cy="11" r="8" fill="#eb001b" />
            <circle cx="23" cy="11" r="8" fill="#f79e1b" fillOpacity="0.9" />
          </svg>
        </span>
        <span role="img" aria-label="Visa" title="Visa" className={`${chip} bg-[#1a1f71] font-display text-[15px] font-black italic tracking-tight text-white`}>
          VISA
        </span>
        {!isIntl && (
          <span role="img" aria-label="Elo" title="Elo" className={`${chip} bg-black font-display text-[15px] font-black lowercase italic tracking-tight text-white`}>
            <span className="text-[#00a4a6]">e</span>lo<span className="text-[#fdb913]">.</span>
          </span>
        )}
      </div>
      <div className="mt-2.5 flex justify-center">
        {isIntl ? (
          <span role="img" aria-label="PayPal" title="PayPal" className="flex h-11 w-[92px] items-center justify-center rounded-lg bg-[#003087] shadow-sm ring-1 ring-black/5">
            <span className="font-display text-lg font-black italic tracking-tight text-white">PayPal</span>
          </span>
        ) : (
          <span role="img" aria-label="Pix" title="Pix" className="flex h-11 w-[92px] items-center justify-center gap-1.5 rounded-lg bg-white shadow-sm ring-1 ring-[#32bcad]/50">
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path fill="#32bcad" d="M12 2.7 21.3 12 12 21.3 2.7 12zm0 3.1L6.1 12l5.9 6.2 5.9-6.2z" opacity="0.95" />
            </svg>
            <span className="font-display text-lg font-bold lowercase text-[#32bcad]">pix</span>
          </span>
        )}
      </div>
    </section>
  );
}

/**
 * Selos de confiança do rodapé, no mesmo estilo da referência: Norton
 * Secured, Reclame Aqui e Google Site Seguro — brancos sobre o azul da
 * marca. Cada selo pode ser ligado/desligado no Admin. São selos
 * brasileiros: só aparecem no mercado Brasil (português/R$). No mercado
 * internacional (inglês/espanhol/US$) não aparecem, mesmo ligados no
 * Admin — lá eles não fazem sentido.
 */
export function TrustSeals({ settings }: { settings?: Settings }) {
  const { t, isIntl } = useLocale();
  if (isIntl) return null;
  const showReclame = settings?.footerShowReclameAqui ?? true;
  const showGoogle = settings?.footerShowGoogleSafe ?? true;
  const showNorton = settings?.footerShowNorton ?? true;
  if (!showReclame && !showGoogle && !showNorton) return null;
  return (
    <div aria-label={t("footer.sealsTitle")} className="mx-auto mt-8 flex max-w-lg flex-wrap items-center justify-center gap-x-8 gap-y-5">
      {showNorton && (
        <span role="img" aria-label={t("footer.norton")} title={t("footer.norton")} className="flex items-center gap-2 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="white" strokeWidth="3.2" aria-hidden="true">
              <path d="M4 12.5 9.5 18 20 6.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-left leading-none">
            <span className="block font-display text-lg font-black">Norton</span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.22em]">Secured</span>
          </span>
        </span>
      )}
      {showReclame && (
        <span role="img" aria-label={t("footer.reclameAqui")} title={t("footer.reclameAqui")} className="font-display text-[26px] font-black italic leading-none tracking-tight text-white">
          Reclame<span className="not-italic">AQUI</span>
        </span>
      )}
      {showGoogle && (
        <span role="img" aria-label={t("footer.googleSafe")} title={t("footer.googleSafe")} className="flex items-center gap-2 text-white">
          <svg viewBox="0 0 24 28" className="h-9 w-8" aria-hidden="true">
            <path d="M12 0 22 3.5v8c0 7.2-4.2 12.4-10 16.5C6.2 23.9 2 18.7 2 11.5v-8Z" fill="white" />
            <path d="M7.5 12.2 10.8 15.5 16.8 8.8" fill="none" stroke="#0b5a8a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-left leading-tight">
            <span className="block font-display text-lg font-bold">Google</span>
            <span className="block text-xs text-white/85">Site Seguro</span>
          </span>
        </span>
      )}
    </div>
  );
}

/**
 * Botão flutuante de WhatsApp para suporte: abre o link oficial do
 * WhatsApp do dono (https://wa.me/message/54QPUFUTYUZAE1, número
 * (87) 99154-5250, exibido no botão) com a mensagem pronta
 * "Olá! Preciso de ajuda com minha compra na VF Shop.".
 * Fica no canto inferior direito; com `lifted`, sobe para não ficar
 * atrás da barra inferior de compra da página de vendas.
 */
export function WhatsAppSupport({ lifted = false }: { lifted?: boolean }) {
  const { t } = useLocale();
  const [collapsed, setCollapsed] = useState(false);
  const tabDragX = useRef<number | null>(null);
  const message = encodeURIComponent(
    "Olá! Preciso de ajuda com minha compra na VF Shop.",
  );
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
      <span className="mb-0.5 rounded-full bg-white/95 px-1.5 py-[1px] text-[8px] font-bold uppercase leading-tight tracking-wide text-[#128c4a] shadow-sm ring-1 ring-black/5">
        {t("common.support")}
      </span>
      <div className="relative">
        <a
          href={`https://wa.me/message/54QPUFUTYUZAE1?text=${message}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`${t("common.whatsappSupport")} (87) 99154-5250`}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-[#25d366] text-white shadow-[0_6px_20px_rgba(0,0,0,0.28)]"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.9-4.45 9.9-9.91A9.86 9.86 0 0 0 12.04 2m0 18.13h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.2 8.2 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.24 8.23m4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.13-1.05-.38-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.13.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.6.19 1.13.16 1.56.1.48-.07 1.47-.58 1.74-1.14.27-.56.27-1.04.19-1.14-.08-.1-.23-.16-.48-.28" />
          </svg>
        </a>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label={t("common.whatsappClose")}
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
// Entrega estimada automática na página de vendas.
//
// Mostra, logo abaixo do preço, "Entrega para <Cidade> (UF) — de 5 a 8
// dias úteis", identificando de onde o visitante está falando. A detecção
// tenta, nesta ordem, sem travar a página:
//   1. Geolocalização do navegador (pede permissão quando for o caso) +
//      geocodificação reversa no Nominatim (OpenStreetMap, sem chave);
//   2. Localização por IP (ipapi.co, sem chave) — só vale se for no Brasil;
//   3. Se nada for confiável, texto genérico "Entrega para todo o Brasil".
// O resultado fica guardado na sessão (sessionStorage `vf-delivery-city`)
// para não pedir de novo a cada troca de página. O prazo vem do frete
// padrão configurado no Admin (campo `eta`, ex. "5 a 8 dias úteis");
// sem números no prazo, usa 5 a 8 dias úteis. Nunca inventa cidade:
// sem detecção confiável, cai para o texto genérico.
// ---------------------------------------------------------------------------

const DELIVERY_CITY_KEY = "vf-delivery-city";

export type DeliveryLocation = { city: string; uf: string };

/** Extrai o prazo (mín., máx.) em dias de um texto de frete do Admin. */
export function parseDeliveryEta(eta: string): [number, number] {
  const range = eta.match(/(\d+)\s*a\s*(\d+)/);
  if (range) return [Number(range[1]), Number(range[2])];
  const single = eta.match(/(\d+)/);
  if (single) return [Number(single[1]), Number(single[1])];
  return [5, 8];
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
 * Detecta a cidade/UF do visitante no Brasil. Tenta a geolocalização do
 * navegador (com geocodificação reversa) e depois a localização por IP.
 * Devolve null quando não dá para detectar com confiança.
 */
export async function detectDeliveryLocation(): Promise<DeliveryLocation | null> {
  // 1. Geolocalização do navegador (pede permissão quando for o caso).
  if (typeof navigator !== "undefined" && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation!.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 6000,
          maximumAge: 3600000,
        });
      });
      const data = await fetchJson(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&accept-language=pt-BR`,
        6000,
      );
      const addr = (data?.address ?? {}) as Record<string, unknown>;
      const country = String(addr.country_code ?? "").toLowerCase();
      if (country === "br") {
        const city = cleanCityName(
          addr.city ?? addr.town ?? addr.village ?? addr.municipality,
        );
        const iso = String(addr["ISO3166-2-lvl4"] ?? "");
        const uf = cleanUf(iso.includes("-") ? iso.split("-")[1] : "");
        if (city) return { city, uf };
      }
    } catch {
      /* sem permissão, sem sinal ou sem resposta — tenta por IP */
    }
  }
  // 2. Localização por IP (só vale se for no Brasil).
  const ip = await fetchJson("https://ipapi.co/json/", 6000);
  if (ip && String(ip.country_code ?? "").toUpperCase() === "BR") {
    const city = cleanCityName(ip.city);
    if (city) return { city, uf: cleanUf(ip.region_code) };
  }
  return null;
}

export function DeliveryEstimate({ settings }: { settings: Settings }) {
  const { t, isIntl } = useLocale();
  const [loc, setLoc] = useState<DeliveryLocation | null>(null);
  const [done, setDone] = useState(false);

  // Prazo do frete padrão configurado no Admin (campo `eta`); padrão 5 a 8.
  const standard =
    settings.shippingOptions.find((o) => o.id === "padrao") ??
    settings.shippingOptions[0];
  const [minDays, maxDays] = parseDeliveryEta(standard?.eta ?? "");

  useEffect(() => {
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

  const text = !done
    ? t("store.deliveryDetecting")
    : isIntl
      ? t("store.deliveryIntl", { min: minDays, max: maxDays })
      : loc
        ? t("store.deliveryTo", {
            city: loc.uf ? `${loc.city} (${loc.uf})` : loc.city,
            min: minDays,
            max: maxDays,
          })
        : t("store.deliveryAll", { min: minDays, max: maxDays });

  return (
    <p className="mt-3 flex items-center gap-2 text-sm">
      <Truck size={17} className="shrink-0 text-[var(--accent)]" />
      <span aria-live="polite">{text}</span>
    </p>
  );
}

export function Footer({ settings }: { settings?: Settings } = {}) {
  const { t } = useLocale();
  const cnpj = settings?.footerCnpj?.trim() ?? "";
  const address = settings?.footerAddress?.trim() ?? "";
  return (
    <footer
      className="mt-10 px-4 pb-10 pt-8 text-center text-white"
      style={{ background: "linear-gradient(180deg, #0b7ab8 0%, #07507e 78%, #064a75 100%)" }}
    >
      <p className="mx-auto max-w-xl text-sm leading-relaxed text-white/92">
        © {t("footer.institutional")} | 2026 - {t("footer.rights").replace(/^© 2026 VF Shop\.?\s*/i, "")}
        {cnpj ? <> | CNPJ: {cnpj}</> : null}
        {address ? (
          <>
            <br />
            {address}
          </>
        ) : null}
      </p>
      <p className="mb-3 mt-7 font-display text-lg font-bold text-white">
        {t("footer.paymentMethods")}
      </p>
      <PaymentBadges />
      <TrustSeals settings={settings} />
      <div className="mx-auto mt-7 flex max-w-md flex-col items-center gap-3">
        <div className="flex w-full flex-wrap items-stretch justify-center gap-3">
          <span className="flex min-w-[150px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white/90">
            <ShieldCheck size={18} className="text-white/80" /> {t("footer.protected")}
          </span>
          <span className="flex min-w-[150px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white/90">
            <BadgeCheck size={18} className="text-white/80" /> {t("footer.refund")}
          </span>
        </div>
        <span className="flex items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white/90">
          <Lock size={18} className="text-white/80" /> {t("footer.ssl")}
        </span>
      </div>
      <button
        type="button"
        onClick={() =>
          window.dispatchEvent(new CustomEvent("vf:cookie-preferences"))
        }
        className="mt-4 text-xs font-semibold text-white/75 underline underline-offset-2"
      >
        {t("cookie.preferences")}
      </button>
    </footer>
  );
}
