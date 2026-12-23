import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Baby,
  Bell,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Play,
  Star as StarIcon,
  Clapperboard,
  Download,
  Dumbbell,
  Flame,
  Home,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  PackageSearch,
  PiggyBank,
  Coins,
  PawPrint,
  Percent,
  Plus,
  Check,
  Search,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Star,
  Store,
  TicketPercent,
  Truck,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { api } from "./api";
import { Footer, InstallAppButton, Logo, OfferTopBar, WhatsAppSupport, brushIntlIncludedCents, offerName, offerSubtitle, resolveMedia, useCountdown, type Settings } from "./lib";
import { canInstallWithPrompt, isIOS, isStandaloneApp, promptInstall } from "./pwa";
import { useLocale } from "./i18n";
import { queueCoupon } from "./WelcomePopup";
import { readBagDraft, saveBagDraft, saveSearchDraft, savedSearch } from "./draft";
import { trackFunnelEvent, useAllAdPixels } from "./pixels";

// Loja grande da VF Shop (2026-12-15): página inicial com busca, menu
// de categorias de nicho, banner da oferta do dia, escova em
// destaque e fileiras de produtos por categoria. Produto publicado no
// Admin aparece aqui sozinho, na categoria dele. A vitrine interna de
// afiliados (#/vitrine) continua restrita — isto é o catálogo público.

const ICONS: Record<string, LucideIcon> = {
  "chef-hat": ChefHat,
  smartphone: Smartphone,
  sofa: Sofa,
  "paw-print": PawPrint,
  sparkles: Sparkles,
  wrench: Wrench,
  dumbbell: Dumbbell,
  baby: Baby,
  shirt: Shirt,
  "layout-grid": LayoutGrid,
};

function go(hash: string) {
  window.location.hash = hash;
}

function refSuffix(): string {
  try {
    const ref = localStorage.getItem("vf-ref") ?? "";
    return ref ? `?ref=${encodeURIComponent(ref)}` : "";
  } catch {
    return "";
  }
}

type Catalog = Awaited<ReturnType<typeof api.getPublicCatalog>>;
type CatalogProduct = Catalog["products"][number];
type CatalogCategory = Catalog["categories"][number];

function useCatalog() {
  const { isIntl } = useLocale();
  const market = isIntl ? "intl" : "br";
  let refCode = "";
  try {
    refCode = localStorage.getItem("vf-ref") ?? "";
  } catch {
    refCode = "";
  }
  return useQuery({
    queryKey: ["public-catalog", market, refCode],
    queryFn: () => api.getPublicCatalog({ market, refCode }),
    staleTime: 60_000,
  });
}

function categoryName(c: CatalogCategory, locale: string): string {
  return locale === "en" ? c.nameEn : locale === "es" ? c.nameEs : c.namePt;
}

function ProductCard({
  p,
  settings,
  variant = "normal",
}: {
  p: CatalogProduct;
  settings: Settings;
  variant?: "normal" | "tall" | "compact";
}) {
  const { t, money, locale, isIntl, currency } = useLocale();
  const allPixels = useAllAdPixels(settings.adPixels);
  const title = locale === "es" && p.titleEs ? p.titleEs : locale !== "pt" && p.titleEn ? p.titleEn : p.title;
  const includedShippingCents = p.slug === "escova" ? brushIntlIncludedCents(settings, isIntl) : 0;
  const price =
    (isIntl && p.priceUsdCents > 0
      ? Math.round(p.priceUsdCents * settings.usdRate)
      : p.priceCents) + includedShippingCents;
  const compareBase =
    isIntl && p.compareAtUsdCents > 0
      ? Math.round(p.compareAtUsdCents * settings.usdRate)
      : p.compareAtCents;
  const compare = compareBase > 0 ? compareBase + includedShippingCents : compareBase;
  const discount =
    compare > price ? Math.round((1 - price / compare) * 100) : 0;
  const href =
    p.slug === "escova"
      ? `#/escova${refSuffix()}`
      : `#/produto/${p.slug}${refSuffix()}`;
  const canAdd = price > 0 && p.inStock !== false;
  const pixPrice =
    !isIntl && settings.pixDiscountPercent > 0
      ? Math.round(price * (1 - settings.pixDiscountPercent / 100))
      : 0;
  // Foto do cartão com reserva: enquanto carrega, mostra fundo com
  // ícone (nunca cartão em branco); se uma foto falhar, tenta a
  // próxima da galeria e, no fim, fica o ícone elegante.
  const localePhotos =
    locale === "es" && (p.photosEs?.length ?? 0) > 0
      ? p.photosEs
      : locale === "en" && (p.photosEn?.length ?? 0) > 0
        ? p.photosEn
        : p.photos;
  const cardPhotos = (localePhotos?.length ? localePhotos : [p.photo]).filter(Boolean);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [bagQtyForCard, setBagQtyForCard] = useState(0);
  const cardPhoto = cardPhotos[photoIdx] ?? "";

  useEffect(() => {
    const read = () => {
      try {
        const bag = readBagDraft(isIntl ? "intl" : "br");
        setBagQtyForCard(bag && bag.slug === p.slug ? bag.qty : 0);
      } catch {
        setBagQtyForCard(0);
      }
    };
    read();
    window.addEventListener("vf-bag-updated", read);
    return () => window.removeEventListener("vf-bag-updated", read);
  }, [p.slug, isIntl]);

  const addFromCard = () => {
    if (!canAdd) return;
    // Variação obrigatória: escolher na página do produto, nunca
    // adicionar uma variação errada pelo cartão.
    if (p.hasVariations) {
      go(href);
      return;
    }
    // Sacola no rascunho da loja (7 dias, mercado separado): fechar
    // e voltar mantém produto e quantidade; outro mercado substitui.
    const bag = readBagDraft(isIntl ? "intl" : "br");
    const current = bag && bag.slug === p.slug ? bag.qty : 0;
    const next = Math.min(20, current + 1);
    trackFunnelEvent(allPixels, "AddToCart", {
      valueCentsBRL: price,
      currency: isIntl ? (currency === "EUR" ? "EUR" : "USD") : "BRL",
      usdRate: settings.usdRate,
      eurPerUsd: settings.eurPerUsd,
      contentId: p.slug,
      contentName: title,
      quantity: 1,
    });
    saveBagDraft({ slug: p.slug, qty: next, variations: [], market: isIntl ? "intl" : "br" });
    setBagQtyForCard(next);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  };

  return (
    <article className="mb-3 flex min-w-0 break-inside-avoid flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm ring-1 ring-[var(--border)]">
      <div className="relative">
        <button
          type="button"
          onClick={() => go(href)}
          className="block w-full min-w-0 text-left"
          aria-label={title}
        >
          <span className={`relative block w-full overflow-hidden bg-white ${variant === "tall" ? "aspect-[3/4]" : variant === "compact" ? "aspect-[4/3]" : "aspect-square"}`}>
            <span className="absolute inset-0 flex items-center justify-center text-[var(--dim)]">
              <Store size={34} />
            </span>
            {cardPhoto && (
              <img
                key={cardPhoto}
                src={resolveMedia(cardPhoto)}
                alt={title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setPhotoLoaded(true)}
                onError={() => {
                  setPhotoLoaded(false);
                  setPhotoIdx((i) => i + 1);
                }}
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                  photoLoaded ? "opacity-100" : "opacity-0"
                }`}
              />
            )}
            <span className="absolute left-2 top-2 flex flex-col items-start gap-1">
              {discount > 0 && (
                <span className="font-display rounded bg-[#00a650] px-1.5 py-0.5 text-xs font-black text-white">
                  {discount}% OFF
                </span>
              )}
              {(p.featured || p.reviewsCount >= 50) && canAdd && (
                <span className="font-display rounded bg-[var(--orange)] px-1.5 py-0.5 text-[10px] font-black uppercase text-white">
                  {locale === "pt" ? "Mais vendido" : locale === "es" ? "Más vendido" : "Best seller"}
                </span>
              )}
            </span>
            {!canAdd && (
              <span className="font-display absolute left-2 top-2 rounded bg-slate-700 px-1.5 py-0.5 text-xs font-black text-white">
                {t("home.outOfStock")}
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={addFromCard}
          disabled={!canAdd}
          aria-label={`${p.hasVariations ? t("home.chooseOptions") : t("store.addToBagAria")}: ${title}`}
          title={p.hasVariations ? t("home.chooseOptions") : t("store.addToBag")}
          className={`absolute bottom-2 right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full shadow-md ring-1 ring-black/10 transition active:scale-95 ${
            justAdded
              ? "bg-emerald-600 text-white"
              : "bg-white text-[var(--accent)]"
          } disabled:cursor-not-allowed disabled:opacity-40`}
        >
          {justAdded ? <Check size={24} strokeWidth={3} /> : <Plus size={26} strokeWidth={2.6} />}
          {bagQtyForCard > 0 && !justAdded && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--orange)] px-1 text-[11px] font-black text-white">
              {bagQtyForCard}
            </span>
          )}
        </button>
        {justAdded && (
          <span className="absolute bottom-2 left-2 z-10 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white shadow">
            {t("home.addedToBag")}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => go(href)}
        className="block min-w-0 flex-1 text-left"
        aria-label={title}
      >
        <span className="block p-3">
          <span className="line-clamp-2 block min-h-10 text-sm font-medium leading-snug">
            {title}
          </span>
          {p.rating && (
            <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--dim)]">
              <Star size={12} className="fill-amber-400 text-amber-400" />
              {p.rating.replace(".", locale === "pt" ? "," : ".")}
              {p.reviewsCount > 0
                ? ` · ${t("home.reviews", { n: p.reviewsCount })}`
                : ""}
            </span>
          )}
          {compare > price && (
            <span className="mt-1.5 block text-xs leading-none text-[var(--dim)]">
              <s>{money(compare)}</s>
            </span>
          )}
          <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="font-display text-[22px] font-black leading-tight">
              {money(price)}
            </span>
            {discount > 0 && (
              <span className="text-xs font-black text-[#00a650]">{discount}% OFF</span>
            )}
          </span>
          {!isIntl && pixPrice > 0 && pixPrice < price && (
            <span className="block text-xs font-semibold text-[var(--dim)]">
              {t("product.pixLine", { v: money(pixPrice), p: settings.pixDiscountPercent })}
            </span>
          )}
          {!isIntl && price > 0 && (
            <span className="block text-xs text-[var(--dim)]">
              {t("product.installments", { v: money(Math.round(price / 12)) })}
            </span>
          )}
          {(p.freeShipping || !isIntl) && canAdd && (
            <span className="mt-1 flex items-center gap-1 text-xs font-black text-[#00a650]">
              <Truck size={13} /> {t("home.freeShipping")}
            </span>
          )}
        </span>
      </button>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Visual estilo aplicativo (pedido do dono, 2026-12-16, a partir de print
// circulado): menu em cima e menu embaixo, nas cores e na marca da
// VF Shop. Topo: ledzinho + faixa da oferta (OfferTopBar, sem duplicar),
// cabeçalho azul fixo com logo, busca grande arredondada e sino,
// localização detectada de verdade (nunca inventada), abas de
// categorias, atalhos redondos e faixa verde de benefício real.
// Embaixo: barra fixa Início/Categorias/Carrinho/Ofertas/Mais, só nas
// páginas de catálogo (inicial, categoria, busca) — página de produto
// continua com a barra Comprar Agora mandando e o checkout sem barra.
// ---------------------------------------------------------------------------

type Sheet = "coupons" | "categories" | "more" | "cart" | "install" | null;

function useBagQty(): number {
  const { isIntl } = useLocale();
  const read = () => readBagDraft(isIntl ? "intl" : "br")?.qty ?? 0;
  const [qty, setQty] = useState(read);
  useEffect(() => {
    const tick = () => setQty(read());
    const id = window.setInterval(tick, 800);
    window.addEventListener("focus", tick);
    window.addEventListener("vf-bag-updated", tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", tick);
      window.removeEventListener("vf-bag-updated", tick);
    };
  }, [isIntl]);
  return qty;
}

/** Cidade real do visitante: cache da sessão (mesma chave da página de
 *  produto) ou localização por IP. Sem cidade confiável, null e o texto
 *  fica genérico. Nunca pede permissão de geolocalização na inicial. */
function useDeliveryCity(): string | null {
  const { isIntl } = useLocale();
  const [city, setCity] = useState<string | null>(null);
  useEffect(() => {
    if (isIntl) return;
    try {
      const cached = sessionStorage.getItem("vf-delivery-city");
      if (cached) {
        const parsed = JSON.parse(cached) as { city?: string; uf?: string };
        if (parsed?.city) {
          setCity(parsed.uf ? `${parsed.city} (${parsed.uf})` : parsed.city);
          return;
        }
      }
    } catch {
      /* cache corrompido — tenta por IP */
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("https://ipapi.co/json/", {
          headers: { Accept: "application/json" },
        });
        const ip = (await res.json()) as Record<string, unknown>;
        if (cancelled) return;
        if (String(ip.country_code ?? "").toUpperCase() !== "BR") return;
        const name = String(ip.city ?? "").trim();
        if (!/^[\p{L}][\p{L}\s'-]{1,40}$/u.test(name)) return;
        const uf = String(ip.region_code ?? "").trim().toUpperCase();
        const loc = { city: name, uf: /^[A-Z]{2}$/.test(uf) ? uf : "" };
        try {
          sessionStorage.setItem("vf-delivery-city", JSON.stringify(loc));
        } catch {
          /* sem storage — vale só nesta visita */
        }
        setCity(loc.uf ? `${loc.city} (${loc.uf})` : loc.city);
      } catch {
        /* sem cidade confiável: texto genérico */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isIntl]);
  return city;
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function SheetShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label={title}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/55"
      />
      <div className="vf-slide-up absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pb-safe pt-4 shadow-2xl sm:inset-x-auto sm:left-1/2 sm:w-[440px] sm:-translate-x-1/2">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-black">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="×"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-[var(--dim)]"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CouponSheet({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState("");
  const rows: Array<{ code: string; label: string }> = [
    { code: "VFSHOP10", label: t("coupons.first") },
  ];
  if (settings.showWelcomePopup) {
    rows.push({
      code: "VF15",
      label: t("coupons.signup", { p: settings.signupCouponPercent ?? 15 }),
    });
  }
  if (settings.appCouponEnabled !== false) {
    rows.push({
      code: "VFAPP20",
      label: t("coupons.app", { p: settings.appCouponPercent ?? 20 }),
    });
  }
  return (
    <SheetShell title={t("coupons.title")} onClose={onClose}>
      <div className="space-y-2.5 pb-4">
        {rows.map((r) => (
          <div
            key={r.code}
            className="flex items-center gap-3 rounded-2xl border border-dashed border-[var(--accent)]/50 bg-[var(--space-surface-alt)] p-3"
          >
            <TicketPercent size={26} className="shrink-0 text-[var(--accent)]" />
            <div className="min-w-0 flex-1">
              <p translate="no" className="notranslate font-display text-base font-black tracking-wide">
                {r.code}
              </p>
              <p className="text-sm text-[var(--dim)]">{r.label}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(r.code).catch(() => undefined);
                setCopied(r.code);
              }}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-bold text-white active:scale-[0.98]"
            >
              <Copy size={15} /> {copied === r.code ? t("common.copied") : t("common.copy")}
            </button>
          </div>
        ))}
        <p className="pt-1 text-center text-xs text-[var(--dim)]">{t("coupons.note")}</p>
      </div>
    </SheetShell>
  );
}

function CategoriesSheet({
  categories,
  onClose,
}: {
  categories: CatalogCategory[];
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  return (
    <SheetShell title={t("home.categories")} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2.5 pb-4">
        {categories.map((c) => {
          const Icon = ICONS[c.icon] ?? LayoutGrid;
          return (
            <button
              key={c.slug}
              type="button"
              onClick={() => {
                onClose();
                go(`#/categoria/${c.slug}`);
              }}
              className="flex min-h-14 items-center gap-2.5 rounded-2xl bg-[var(--space-surface-alt)] px-3.5 text-left text-sm font-bold active:scale-[0.98]"
            >
              {c.imageUrl ? (
                <img src={resolveMedia(c.imageUrl)} alt="" className="h-8 w-8 rounded-full object-cover" loading="lazy" />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/12 text-[var(--accent)]">
                  <Icon size={19} />
                </span>
              )}
              <span className="min-w-0">{categoryName(c, locale)}</span>
            </button>
          );
        })}
      </div>
    </SheetShell>
  );
}

function MoreSheet({
  onClose,
  openSheet,
}: {
  onClose: () => void;
  openSheet: (s: Sheet) => void;
}) {
  const { t, isIntl } = useLocale();
  const item =
    "flex min-h-14 w-full items-center gap-3 rounded-2xl bg-[var(--space-surface-alt)] px-4 text-left text-[15px] font-bold active:scale-[0.99]";
  const iconWrap =
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/12 text-[var(--accent)]";
  return (
    <SheetShell title={t("more.title")} onClose={onClose}>
      <div className="space-y-2.5 pb-4">
        <button type="button" className={item} onClick={() => { onClose(); go("#/rastrear"); }}>
          <span className={iconWrap}><PackageSearch size={20} /></span> {t("common.track")}
        </button>
        <button type="button" className={item} onClick={() => openSheet("coupons")}>
          <span className={iconWrap}><TicketPercent size={20} /></span> {t("shortcut.coupons")}
        </button>
        {!isStandaloneApp() && (
          <button
            type="button"
            className={item}
            onClick={async () => {
              if (canInstallWithPrompt()) {
                const ok = await promptInstall();
                if (ok) onClose();
                else openSheet("install");
              } else {
                openSheet("install");
              }
            }}
          >
            <span className={iconWrap}><Download size={20} /></span> {t("app.install")}
          </button>
        )}
        {isIntl ? (
          <button type="button" className={item} onClick={() => { onClose(); window.dispatchEvent(new Event("vf-open-support-chat")); }}>
            <span className={iconWrap}><MessageSquare size={20} /></span>
            {t("common.support")}
          </button>
        ) : (
          <a
            className={item}
            href="https://wa.me/message/54QPUFUTYUZAE1"
            target="_blank"
            rel="noreferrer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
              <MessageCircle size={20} />
            </span>
            {t("common.whatsappSupport")}
          </a>
        )}
        <button type="button" className={item} onClick={() => { onClose(); go("#/afiliado/cadastro"); }}>
          <span className={iconWrap}><Users size={20} /></span> {t("common.affiliates")}
        </button>
      </div>
    </SheetShell>
  );
}

function InstallSheet({ onClose }: { onClose: () => void }) {
  const { t } = useLocale();
  return (
    <SheetShell title={t("app.install")} onClose={onClose}>
      <p className="pb-5 text-[15px] leading-relaxed text-[var(--dim)]">
        {isIOS() ? t("app.iosSteps") : t("app.androidSteps")}
      </p>
    </SheetShell>
  );
}

function CartSheet({ onClose }: { onClose: () => void }) {
  const { t, isIntl } = useLocale();
  const bag = readBagDraft(isIntl ? "intl" : "br");
  if (bag) {
    return (
      <SheetShell title={t("store.bagTitle")} onClose={onClose}>
        <div className="pb-5 text-center">
          <ShoppingCart size={36} className="mx-auto text-[var(--accent)]" />
          <p className="mt-2 text-[15px] font-semibold">
            {bag.qty} {bag.qty === 1 ? "item" : "itens"}
          </p>
          <button
            type="button"
            onClick={() => { onClose(); go("#/checkout"); }}
            className="font-display mt-4 min-h-12 rounded-full bg-[var(--accent)] px-6 font-black text-white active:scale-[0.98]"
          >
            {t("store.bagTitle")} →
          </button>
        </div>
      </SheetShell>
    );
  }
  return (
    <SheetShell title={t("store.bagTitle")} onClose={onClose}>
      <div className="pb-5 text-center">
        <ShoppingCart size={36} className="mx-auto text-[var(--dim)]" />
        <p className="mt-2 text-[15px] font-semibold text-[var(--dim)]">{t("cart.empty")}</p>
        <button
          type="button"
          onClick={() => {
            onClose();
            go("#/ofertas");
          }}
          className="font-display mt-4 min-h-12 rounded-full bg-[var(--accent)] px-6 font-black text-white active:scale-[0.98]"
        >
          {t("cart.seeOffers")}
        </button>
      </div>
    </SheetShell>
  );
}

function Sheets({
  sheet,
  setSheet,
  settings,
  categories,
}: {
  sheet: Sheet;
  setSheet: (s: Sheet) => void;
  settings: Settings;
  categories: CatalogCategory[];
}) {
  if (!sheet) return null;
  const close = () => setSheet(null);
  if (sheet === "coupons") return <CouponSheet settings={settings} onClose={close} />;
  if (sheet === "categories") return <CategoriesSheet categories={categories} onClose={close} />;
  if (sheet === "more")
    return <MoreSheet onClose={close} openSheet={setSheet} />;
  if (sheet === "install") return <InstallSheet onClose={close} />;
  return <CartSheet onClose={close} />;
}

/** Roletinha flutuante de prêmios: substitui o cupom flutuante.
 *  Prêmios mapeados só para benefícios reais já vigentes/editáveis:
 *  cupons ativos do Admin (VF15/VFAPP20/VFSHOP10, porcentagens vêm
 *  das configurações) e frete grátis quando a entrega padrão está
 *  zerada no Brasil. Uma girada por visitante (localStorage), botão
 *  discreto acima da barra inferior e fechamento fácil. */
function PrizeWheelFloating({ settings }: { settings: Settings }) {
  const { locale, isIntl } = useLocale();
  const L = (pt: string, es: string, en: string) => locale === "pt" ? pt : locale === "es" ? es : en;
  const active = (code: string) => (settings.coupons ?? []).find((c) => c.code.toUpperCase() === code && c.active !== false);
  const freeShipping = !isIntl && (settings.shippingOptions ?? []).some((o) => o.priceCents === 0);
  type Prize = { label: string; short: string; detail: string; code?: string; weight: number; color: string };
  const prizes: Prize[] = [];
  const vf15 = active("VF15"); const vfapp = active("VFAPP20"); const vf10 = active("VFSHOP10");
  if (vf15) prizes.push({ label: `${vf15.percent}% OFF`, short: `${vf15.percent}%\nOFF`, detail: L("na primeira compra", "en la primera compra", "on your first order"), code: "VF15", weight: 3, color: "#07507e" });
  if (freeShipping) prizes.push({ label: L("Frete grátis", "Envío gratis", "Free shipping"), short: L("Frete\ngrátis", "Envío\ngratis", "Free\nshipping"), detail: L("já vigente no Brasil", "ya vigente en Brasil", "already active in Brazil"), weight: 3, color: "#059669" });
  if (vfapp) prizes.push({ label: `${vfapp.percent}% OFF`, short: `${vfapp.percent}% OFF\napp`, detail: L("instalando o aplicativo", "instalando la aplicación", "installing the app"), code: "VFAPP20", weight: 1, color: "#ea580c" });
  if (vf10) prizes.push({ label: `${vf10.percent}% OFF`, short: `${vf10.percent}%\nOFF`, detail: L("na primeira compra", "en la primera compra", "on your first order"), code: "VFSHOP10", weight: 4, color: "#2563eb" });
  if (vf10) prizes.push({ label: `${vf10.percent}% OFF`, short: `${vf10.percent}%\nOFF`, detail: L("na próxima compra", "en la próxima compra", "on your next order"), code: "VFSHOP10", weight: 3, color: "#7c3aed" });
  if (vf15) prizes.push({ label: `${vf15.percent}% OFF`, short: `${vf15.percent}%\nOFF`, detail: L("no pré-cadastro", "en el registro", "when you sign up"), code: "VF15", weight: 2, color: "#db2777" });
  const [hidden, setHidden] = useState(() => { try { return !!sessionStorage.getItem("vf-prize-wheel-minimized"); } catch { return false; } });
  const [alreadySpun] = useState(() => { try { return !!localStorage.getItem("vf-prize-wheel-prize-v2"); } catch { return false; } });
  const [open, setOpen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState<Prize | null>(null);
  const [copied, setCopied] = useState(false);
  if (prizes.length < 2) return null;
  const seg = 360 / prizes.length;
  const gradient = prizes.map((pr, i) => `${pr.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(", ");
  const closeAll = () => setOpen(false);
  const minimize = () => { try { sessionStorage.setItem("vf-prize-wheel-minimized", "1"); } catch {} setHidden(true); setOpen(false); };
  const spin = () => {
    if (spinning || won || alreadySpun) return;
    const total = prizes.reduce((a, p) => a + p.weight, 0);
    let r = Math.random() * total; let idx = 0;
    for (let i = 0; i < prizes.length; i++) { r -= prizes[i]!.weight; if (r <= 0) { idx = i; break; } }
    const target = 360 * 6 + (360 - (idx * seg + seg / 2));
    setSpinning(true); setRotation(target);
    window.setTimeout(() => { setWon(prizes[idx]!); setSpinning(false); try { localStorage.setItem("vf-prize-wheel-prize-v2", JSON.stringify({ label: prizes[idx]!.label, code: prizes[idx]!.code ?? null })); } catch {} }, 4200);
  };
  return (
    <>
      {!hidden && <div className="fixed bottom-[72px] right-3 z-40">
        <button type="button" onClick={() => setOpen(true)} aria-label={L("Gire e ganhe na roletinha de prêmios", "Gira y gana en la ruleta de premios", "Spin and win on the prize wheel")}
          className="vf-coupon-float relative flex h-11 items-center gap-2 rounded-full bg-[#07507e] py-1 pl-3 pr-1.5 text-white shadow-lg ring-2 ring-white active:scale-[0.96]">
          <span className="whitespace-nowrap text-[12px] font-black leading-none">{L("Gire e ganhe", "Gira y gana", "Spin & win")}</span>
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(${gradient})` }}>
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white text-[8px] font-black text-[#07507e]">★</span>
          </span>
        </button>
        <button type="button" aria-label={L("Fechar roletinha", "Cerrar ruleta", "Close prize wheel")} onClick={minimize} className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-700 text-white shadow ring-1 ring-white"><X size={9} strokeWidth={3} /></button>
      </div>}
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label={L("Roletinha de prêmios", "Ruleta de premios", "Prize wheel")}>
          <div className="vf-slide-up relative w-full max-w-[380px] rounded-3xl bg-[var(--surface)] p-5 pb-safe text-center shadow-2xl">
            <button type="button" aria-label="×" onClick={closeAll} className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-[var(--dim)]"><X size={19} /></button>
            <h2 className="font-display pr-8 text-xl font-black">{L("Gire e ganhe um prêmio", "Gira y gana un premio", "Spin and win a prize")}</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">{L("Cupons reais da loja, um por pedido. Vale conforme a regra de cada cupom.", "Cupones reales de la tienda, uno por pedido.", "Real store coupons, one per order.")}</p>
            <div className="relative mx-auto mt-5 h-[250px] w-[250px]">
              <div className="absolute left-1/2 top-[-8px] z-10 -translate-x-1/2 text-2xl text-[var(--orange)]">▼</div>
              <div className="relative h-full w-full rounded-full shadow-xl ring-8 ring-white" style={{ background: `conic-gradient(${gradient})`, transform: `rotate(${rotation}deg)`, transition: spinning ? "transform 4.2s cubic-bezier(.12,.8,.08,1)" : undefined }}>
                {prizes.map((pr, i) => (
                  <span key={i} aria-hidden="true" className="absolute left-1/2 top-1/2 w-[76px] origin-left whitespace-pre-line text-center font-display text-[13px] font-black leading-[1.05] text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.35)]" style={{ transform: `rotate(${i * seg + seg / 2 - 90}deg) translateX(40px) translateY(-50%)` }}>{pr.short}</span>
                ))}
                <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white font-display text-xs font-black text-[#07507e] shadow">VF Shop</span>
              </div>
            </div>
            {!won ? (
              <button type="button" onClick={spin} disabled={spinning || alreadySpun} className="font-display mt-5 min-h-12 w-full rounded-full bg-[var(--orange)] px-6 font-black uppercase text-white disabled:opacity-60 active:scale-[0.98]">{alreadySpun ? L("Você já girou", "Ya giraste", "Already spun") : spinning ? L("Girando…", "Girando…", "Spinning…") : L("Girar agora", "Girar ahora", "Spin now")}</button>
            ) : (
              <div className="mt-5 rounded-2xl bg-[var(--space-surface-alt)] p-4">
                <p className="font-display text-lg font-black">{L("Você ganhou", "Ganaste", "You won")}: {won.label}</p>
                <p className="text-sm text-[var(--dim)]">{won.detail}{won.code ? ` · ${won.code}` : ""}</p>
                {won.code ? (
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => { void navigator.clipboard?.writeText(won.code!).catch(() => undefined); setCopied(true); }} className="min-h-11 flex-1 rounded-full bg-white px-3 text-sm font-bold text-[#07507e] ring-1 ring-[var(--border)]">{copied ? L("Copiado", "Copiado", "Copied") : L("Copiar cupom", "Copiar cupón", "Copy coupon")}</button>
                    <button type="button" onClick={() => { queueCoupon(won.code!); closeAll(); go("#/ofertas"); }} className="min-h-11 flex-1 rounded-full bg-[var(--accent)] px-3 text-sm font-black text-white">{L("Usar na compra", "Usar en la compra", "Use it")}</button>
                  </div>
                ) : <button type="button" onClick={closeAll} className="mt-3 min-h-11 w-full rounded-full bg-[var(--accent)] px-3 text-sm font-black text-white">{L("Aproveitar", "Aprovechar", "Enjoy")}</button>}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Barra de navegação fixa de baixo, estilo aplicativo. */
function BottomNav({
  active,
  openSheet,
}: {
  active: "home" | "offers" | "other";
  openSheet: (s: Sheet) => void;
}) {
  const { t } = useLocale();
  const bagQty = useBagQty();
  const item = (isActive: boolean) =>
    `relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
      isActive ? "text-[var(--orange)]" : "text-[var(--dim)]"
    }`;
  return (
    <nav
      aria-label={t("more.title")}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border)] bg-[var(--surface)]/97 pb-safe shadow-[0_-4px_18px_rgba(7,80,126,0.10)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-2xl">
        <button type="button" className={item(active === "home")} onClick={() => go("#/")}>
          <Home size={23} /> {t("nav.home")}
        </button>
        <button type="button" className={item(false)} onClick={() => openSheet("categories")}>
          <LayoutGrid size={23} /> {t("home.categories")}
        </button>
        <button
          type="button"
          className={item(false)}
          onClick={() => (bagQty > 0 ? go("#/checkout") : openSheet("cart"))}
        >
          <span className="relative">
            <ShoppingCart size={23} />
            {bagQty > 0 && (
              <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--orange)] px-1 text-[10px] font-black text-white">
                {bagQty}
              </span>
            )}
          </span>
          {t("nav.cart")}
        </button>
        <button type="button" className={item(active === "offers")} onClick={() => go("#/ofertas")}>
          <Percent size={23} /> {t("nav.offers")}
        </button>
        <button type="button" className={item(false)} onClick={() => openSheet("more")}>
          <Menu size={23} /> {t("nav.more")}
        </button>
      </div>
    </nav>
  );
}

function StoreHeader({
  settings,
  categories,
  activeCategory,
  openSheet,
}: {
  settings: Settings;
  categories: CatalogCategory[];
  activeCategory?: string;
  openSheet: (s: Sheet) => void;
}) {
  const { t, locale, isIntl } = useLocale();
  const [q, setQ] = useState(() => savedSearch());
  const [bellOpen, setBellOpen] = useState(false);
  const city = useDeliveryCity();
  const countdown = useCountdown(settings);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    saveSearchDraft(term);
    if (term) go(`#/busca?q=${encodeURIComponent(term)}`);
  };
  const tab = (isActive: boolean) =>
    `relative flex min-h-10 shrink-0 items-center px-2.5 text-[15px] active:scale-[0.98] ${
      isActive ? "font-black text-white" : "font-semibold text-white/75"
    } after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-full ${
      isActive ? "after:bg-[var(--orange)]" : "after:bg-transparent"
    }`;
  const L = (pt: string, es: string, en: string) => (locale === "pt" ? pt : locale === "es" ? es : en);
  const shortcuts: Array<{ icon: LucideIcon; label: string; badge?: string; onClick: () => void }> = [
    { icon: Gift, label: L("Presente", "Regalo", "Gift"), badge: "VF15", onClick: () => openSheet("coupons") },
    { icon: Flame, label: L("Ofertaço", "Ofertón", "Big deals"), badge: "%", onClick: () => go("#/ofertas") },
    { icon: TicketPercent, label: t("shortcut.coupons"), onClick: () => openSheet("coupons") },
    { icon: Store, label: L("Lojas", "Tiendas", "Shops"), onClick: () => openSheet("categories") },
    { icon: Clapperboard, label: L("Novelinhas", "Videos", "Clips"), badge: L("NOVO", "NUEVO", "NEW"), onClick: () => go("#/ofertas") },
    { icon: StarIcon, label: L("Pontos", "Puntos", "Points"), badge: L("GANHE", "GANA", "EARN"), onClick: () => openSheet("coupons") },
    { icon: PackageSearch, label: t("common.track"), onClick: () => go("#/rastrear") },
  ];
  if (!isStandaloneApp()) {
    shortcuts.push({
      icon: Download,
      label: t("app.install"),
      onClick: async () => {
        if (canInstallWithPrompt()) {
          const ok = await promptInstall();
          if (!ok) openSheet("install");
        } else {
          openSheet("install");
        }
      },
    });
  }
  return (
    <>
      {/* Ledzinho + faixa da oferta com cronômetro, como em todas as
          páginas (sem duplicar); o cabeçalho azul abaixo é o fixo. */}
      <OfferTopBar settings={settings} sticky={false} />
      <header className="sticky top-0 z-40 bg-[#07507e] text-white shadow-md">
        <div className="mx-auto max-w-6xl px-3 pb-2.5 pt-2.5 sm:px-4">
          <div className="flex items-center gap-2.5">
            <a href="#/" aria-label={t("common.homeAria")} className="shrink-0 rounded-xl bg-white px-1.5 py-0.5">
              <Logo height={34} />
            </a>
            <form onSubmit={submit} className="min-w-0 flex-1" role="search">
              <label className="relative block">
                <span className="sr-only">{t("home.searchAria")}</span>
                <Search
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
                />
                <input
                  value={q}
                  onChange={(e) => { setQ(e.target.value); saveSearchDraft(e.target.value); }}
                  placeholder={t("home.searchPlaceholder")}
                  className="min-h-11 w-full rounded-full border-0 bg-white py-2.5 pl-10 pr-4 text-[15px] text-slate-800 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-[var(--orange)]"
                />
              </label>
            </form>
            <div className="relative shrink-0">
              <button
                type="button"
                aria-label={t("home.bell")}
                aria-expanded={bellOpen}
                onClick={() => setBellOpen((v) => !v)}
                className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/12 active:scale-[0.97]"
              >
                <Bell size={21} />
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--orange)] ring-2 ring-[#07507e]" />
              </button>
              {bellOpen && (
                <div className="absolute right-0 top-[52px] z-50 w-[280px] rounded-2xl bg-[var(--surface)] p-4 text-[var(--text)] shadow-2xl ring-1 ring-[var(--border)]">
                  <p className="font-display flex items-center gap-2 font-black">
                    <Flame size={18} className="text-[#b91c1c]" />
                    <span translate="no" className="notranslate">{offerName(settings, locale)}</span>
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                    {t("home.bellBody", { time: countdown })}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBellOpen(false);
                      go("#/ofertas");
                    }}
                    className="font-display mt-3 min-h-11 w-full rounded-full bg-[var(--orange)] font-black text-white active:scale-[0.98]"
                  >
                    {t("nav.offers")}
                  </button>
                </div>
              )}
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1.5 px-1 text-[13px] font-semibold text-white/90">
            <MapPin size={15} className="shrink-0 text-[var(--orange)]" />
            {isIntl
              ? t("home.deliverWorld")
              : city
                ? t("home.deliverTo", { city })
                : t("home.deliverAll")}
          </p>
          <nav aria-label={t("home.categories")} className="-mx-3 mt-2 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-4 sm:px-4">
            <div className="flex gap-2 pb-0.5">
              <button type="button" className={tab(!activeCategory)} onClick={() => go("#/")}>
                {t("home.all")}
              </button>
              {categories.map((c) => {
                return (
                  <button
                    key={c.slug}
                    type="button"
                    className={tab(activeCategory === c.slug)}
                    onClick={() => go(`#/categoria/${c.slug}`)}
                  >
                    {categoryName(c, locale)}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </header>
      {/* Atalhos redondos + faixa verde de benefício real */}
      <div className="mx-auto max-w-6xl px-3 sm:px-4">
        <div className="-mx-3 flex gap-1 overflow-x-auto px-3 pb-1 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-4 sm:justify-center sm:gap-3 sm:px-4">
          {shortcuts.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={s.onClick}
              className="relative flex w-[72px] shrink-0 flex-col items-center gap-1 active:scale-[0.97]"
            >
              <span className="relative flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--accent)] shadow-sm ring-1 ring-[var(--border)]">
                <s.icon size={25} />
                {s.badge && (
                  <span className="font-display absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#00a650] px-1.5 py-px text-[9px] font-black text-white">
                    {s.badge}
                  </span>
                )}
              </span>
              <span className="mt-1.5 line-clamp-2 min-h-8 text-center text-[11px] font-bold leading-tight">
                {s.label}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-1 flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-center text-[13px] font-bold text-white">
          <ShieldCheck size={17} className="shrink-0" />
          {isIntl ? t("home.benefitIntl") : t("home.benefit")}
        </p>
      </div>
    </>
  );
}

/** Convite de instalação do link compartilhável (?instalar=1): cartão
 *  no topo da inicial, sem popup cobrindo a compra. Android abre o
 *  prompt quando disponível; iPhone mostra o passo a passo. Some
 *  quando já aberto pelo ícone ou quando a pessoa fecha. */
function InstallInviteCard({ settings }: { settings: Settings }) {
  const { t } = useLocale();
  const [hidden, setHidden] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get("instalar") !== "1" ||
        isStandaloneApp() ||
        sessionStorage.getItem("vf-install-invite-closed") === "1"
      );
    } catch {
      return true;
    }
  });
  if (hidden) return null;
  return (
    <section
      aria-label={t("app.install")}
      className="relative mt-4 rounded-3xl bg-[#07507e] p-5 text-white shadow-sm"
    >
      <button
        type="button"
        aria-label="×"
        onClick={() => {
          try {
            sessionStorage.setItem("vf-install-invite-closed", "1");
          } catch {
            /* fecha só nesta tela */
          }
          setHidden(true);
        }}
        className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/12"
      >
        <X size={18} />
      </button>
      <div className="flex items-start gap-3 pr-10">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--orange)]">
          <Download size={24} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-black leading-tight">{t("app.install")}</h2>
          <p className="mt-0.5 text-sm leading-relaxed text-white/85">{t("app.installHint")}</p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl bg-[var(--surface)] p-3">
        <InstallAppButton variant="light" settings={settings} />
      </div>
    </section>
  );
}


/** Carrossel da vitrine: banners bonitos com imagens reais de produtos
 *  variados, cofrinho/cupom animados, passando sozinhos no automático,
 *  com setinhas, arrastar com o dedo e só bolinhas pequenininhas no
 *  canto inferior (sem palitinhos cobrindo texto ou botão).
 *  Só anuncia cupom/benefício real e ativo nas configurações; textos
 *  seguem editáveis no Admin > Banners (overrides por tema). */
function HeroCarousel({ settings, products, openSheet }: { settings: Settings; products: CatalogProduct[]; openSheet: (s: Sheet) => void }) {
  const { locale, isIntl, money } = useLocale();
  const [idx, setIdx] = useState(0);
  const L = (pt: string, es: string, en: string) => (locale === "pt" ? pt : locale === "es" ? es : en);
  const couponOf = (code: string) => (settings.coupons ?? []).find((c) => c.code.toUpperCase() === code && c.active !== false);
  const ov = (theme: string) => settings.banners?.overrides?.[theme as keyof NonNullable<Settings["banners"]>["overrides"]];
  const ovText = (theme: string, field: "title" | "subtitle" | "button", fallback: string) => {
    const o = ov(theme) as Record<string, string> | undefined;
    const lang = locale === "en" ? "En" : locale === "es" ? "Es" : "Pt";
    return o?.[`${field}${lang}`]?.trim() || fallback;
  };
  // Fotos reais e variadas: destaque primeiro, depois um produto por
  // nicho/categoria para o banner não parecer loja de um produto só.
  const withPhoto = products.filter((p) => p.photo);
  const featured = withPhoto.find((p) => p.featured) ?? withPhoto[0];
  const varied: CatalogProduct[] = [];
  const seenCat = new Set<string>();
  for (const p of withPhoto) {
    if (featured && p.slug === featured.slug) continue;
    const cat = p.categorySlug || p.slug;
    if (seenCat.has(cat)) continue;
    seenCat.add(cat);
    varied.push(p);
    if (varied.length >= 6) break;
  }
  const photoOf = (p?: CatalogProduct) => (p?.photo ? resolveMedia(p.photo) : "");
  const priceOf = (p?: CatalogProduct) => (!p ? 0 : (isIntl && p.priceUsdCents > 0 ? Math.round(p.priceUsdCents * settings.usdRate) : p.priceCents) + (p.slug === "escova" ? brushIntlIncludedCents(settings, isIntl) : 0));
  const freeShipping = !isIntl && (settings.shippingOptions ?? []).some((o) => o.priceCents === 0);

  type Slide = {
    key: string; bg: string; badge: string; title: string; sub: string; btn: string;
    onClick: () => void; art: "piggy" | "product" | "coupon" | "collage" | "app" | "shipping";
    photo?: string; photos?: string[]; price?: string; priceNote?: string;
  };
  const slides: Slide[] = [];
  const vf15 = couponOf("VF15");
  if (vf15) slides.push({
    key: "vf15", bg: "from-[#07507e] via-[#0b6fa8] to-[#2563eb]", art: "piggy",
    badge: L("Economize de verdade", "Ahorra de verdad", "Save for real"),
    title: ovText("signup", "title", L(`${vf15.percent}% OFF no pré-cadastro`, `${vf15.percent}% OFF en el registro`, `${vf15.percent}% OFF when you sign up`)),
    sub: ovText("signup", "subtitle", L("Guarde o cupom VF15 e pague menos na primeira compra", "Guarda el cupón VF15 y paga menos en tu primera compra", "Keep coupon VF15 and pay less on your first order")),
    btn: ovText("signup", "button", L("Quero economizar", "Quiero ahorrar", "Start saving")),
    onClick: () => openSheet("coupons"),
  });
  if (featured) {
    const price = priceOf(featured);
    const pix = !isIntl && settings.pixDiscountPercent > 0 ? Math.round(price * (1 - settings.pixDiscountPercent / 100)) : 0;
    slides.push({
      key: "destaque", bg: "from-[#7a0d0d] via-[#b91c1c] to-[#ea580c]", art: "product",
      badge: L("Destaque da VF Shop", "Destacado de VF Shop", "VF Shop highlight"),
      title: locale === "es" && featured.titleEs ? featured.titleEs : locale !== "pt" && featured.titleEn ? featured.titleEn : featured.title,
      sub: L("O queridinho da casa, com kits para economizar mais", "El favorito de la casa, con kits para ahorrar más", "A customer favorite, with bundle savings"),
      btn: L("Ver o destaque", "Ver el destacado", "See the highlight"),
      onClick: () => go(featured.slug === "escova" ? `#/escova${refSuffix()}` : `#/produto/${featured.slug}${refSuffix()}`),
      photo: photoOf(featured),
      price: price > 0 ? money(price) : undefined,
      priceNote: pix > 0 ? L(`no Pix ${money(pix)}`, "", "") : undefined,
    });
  }
  const vf10 = couponOf("VFSHOP10");
  if (vf10) slides.push({
    key: "vf10", bg: "from-[#831843] via-[#be185d] to-[#db2777]", art: "coupon",
    badge: L("Cupom de desconto", "Cupón de descuento", "Discount coupon"),
    title: ovText("coupon", "title", L(`${vf10.percent}% OFF na primeira compra`, `${vf10.percent}% OFF en la primera compra`, `${vf10.percent}% OFF your first order`)),
    sub: ovText("coupon", "subtitle", L("Use o cupom VFSHOP10 no checkout", "Usa el cupón VFSHOP10 en el checkout", "Use coupon VFSHOP10 at checkout")),
    btn: ovText("coupon", "button", L("Quero o desconto", "Quiero el descuento", "Get my discount")),
    onClick: () => openSheet("coupons"),
    photo: photoOf(varied[0] ?? featured),
  });
  slides.push({
    key: "oferta", bg: "from-[#7c2d12] via-[#c2410c] to-[#f59e0b]", art: "collage",
    badge: L("Produtos variados", "Productos variados", "Varied products"),
    title: ovText("week", "title", offerName(settings, locale)),
    sub: ovText("week", "subtitle", L("Casa, cozinha, beleza e muito mais em oferta", "Casa, cocina, belleza y mucho más en oferta", "Home, kitchen, beauty and more on sale")),
    btn: ovText("week", "button", L("Ver ofertas", "Ver ofertas", "See deals")),
    onClick: () => go("#/ofertas"),
    photos: varied.slice(0, 3).map(photoOf).filter(Boolean),
  });
  const vfapp = couponOf("VFAPP20");
  if (vfapp && !isStandaloneApp()) slides.push({
    key: "app", bg: "from-[#312e81] via-[#4338ca] to-[#07507e]", art: "app",
    badge: L("No aplicativo sai mais barato", "En la app sale más barato", "Cheaper in the app"),
    title: ovText("app", "title", L(`${vfapp.percent}% OFF no aplicativo`, `${vfapp.percent}% OFF en la app`, `${vfapp.percent}% OFF in the app`)),
    sub: ovText("app", "subtitle", L("Instale e use o cupom VFAPP20", "Instala y usa el cupón VFAPP20", "Install and use coupon VFAPP20")),
    btn: ovText("app", "button", L("Instalar aplicativo", "Instalar la app", "Install the app")),
    onClick: () => openSheet("install"),
    photo: photoOf(varied[1] ?? featured),
  });
  slides.push({
    key: "frete", bg: "from-[#065f46] via-[#047857] to-[#059669]", art: "shipping",
    badge: isIntl ? L("Compra protegida", "Compra protegida", "Protected purchase") : freeShipping ? L("Entrega para todo o Brasil", "Entrega para todo Brasil", "Delivery across Brazil") : L("Compra protegida", "Compra protegida", "Protected purchase"),
    title: ovText("shipping", "title", isIntl ? L("Compra garantida", "Compra garantizada", "Buyer protection") : freeShipping ? L("Frete grátis no Brasil", "Envío gratis en Brasil", "Free shipping in Brazil") : L("Compra garantida", "Compra garantizada", "Buyer protection")),
    sub: ovText("shipping", "subtitle", L("Devolução grátis em até 7 dias", "Devolución gratis en 7 días", "Free returns within 7 days")),
    btn: ovText("shipping", "button", L("Aproveitar", "Aprovechar", "Shop now")),
    onClick: () => go("#/ofertas"),
    photo: photoOf(varied[2] ?? featured),
  });

  const [autoTick, setAutoTick] = useState(0);
  const touchX = useRef<number | null>(null);
  const goSlide = (next: number) => {
    setIdx(((next % slides.length) + slides.length) % slides.length);
    setAutoTick((v) => v + 1);
  };
  useEffect(() => {
    if (slides.length < 2) return;
    const id = window.setInterval(() => setIdx((i) => (i + 1) % slides.length), 4200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length, autoTick]);
  const cur = slides[idx % slides.length];
  if (!cur) return null;
  const prevLabel = L("Banner anterior", "Banner anterior", "Previous banner");
  const nextLabel = L("Próximo banner", "Siguiente banner", "Next banner");
  return (
    <section
      aria-label={cur.title}
      className="relative mx-auto mt-3 w-[94%] max-w-xl touch-pan-y overflow-hidden rounded-3xl text-white shadow-md ring-1 ring-black/10 sm:w-full"
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start == null || end == null || Math.abs(end - start) < 42) return;
        goSlide(idx + (end < start ? 1 : -1));
      }}
    >
      <div key={cur.key} className={`vf-banner-in relative min-h-[176px] bg-gradient-to-r ${cur.bg} py-4 pl-12 pr-[38%] sm:min-h-[196px] sm:pl-14 sm:pr-[36%]`}>
        <div aria-hidden="true" className="pointer-events-none absolute -left-8 -top-10 h-32 w-32 rounded-full bg-white/15" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-[-56px] left-[34%] h-32 w-32 rounded-full bg-black/10" />
        <span className="relative inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide">
          <Sparkles size={12} className="text-[#ffd34d]" /> {cur.badge}
        </span>
        <p className="font-display relative mt-2 line-clamp-2 text-[22px] font-black leading-[1.05] drop-shadow-sm sm:text-[26px]">{cur.title}</p>
        <p className="relative mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-white/92">{cur.sub}</p>
        {cur.price && (
          <p className="relative mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-xl font-black text-[#ffd34d]">{cur.price}</span>
            {cur.priceNote && <span className="text-xs font-bold text-white/90">{cur.priceNote}</span>}
          </p>
        )}
        <button type="button" onClick={cur.onClick} className="font-display relative mt-2.5 min-h-10 rounded-full bg-white px-5 text-sm font-black uppercase text-[#07507e] shadow-sm active:scale-[0.98]">
          {cur.btn}
        </button>

        {/* Arte animada do banner: cofrinho, foto real do produto,
            cupom, colagem de produtos variados, celular ou entrega. */}
        <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 top-0 w-[38%] sm:w-[36%]">
          {cur.art === "piggy" && (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="vf-banner-coin absolute top-[16%] flex h-9 w-9 items-center justify-center rounded-full bg-[#ffd34d] text-[#7c2d12] shadow-md ring-2 ring-white/70"><Coins size={19} /></span>
              <span className="vf-banner-float flex h-[92px] w-[92px] items-center justify-center rounded-full bg-white/20 shadow-inner ring-1 ring-white/40 backdrop-blur-[1px] sm:h-[108px] sm:w-[108px]">
                <PiggyBank size={64} strokeWidth={1.7} className="text-[#ffd7e6] drop-shadow" />
              </span>
              <span className="font-display absolute bottom-[13%] rounded-full bg-[#ffd34d] px-2.5 py-1 text-xs font-black text-[#7c2d12] shadow">VF15</span>
            </div>
          )}
          {cur.art === "product" && cur.photo && (
            <div className="absolute inset-y-3 right-3 left-1 overflow-hidden rounded-2xl shadow-lg ring-2 ring-white/70">
              <img src={cur.photo} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" className="vf-banner-zoom h-full w-full object-cover" />
            </div>
          )}
          {cur.art === "coupon" && (
            <div className="absolute inset-0">
              {cur.photo && <img src={cur.photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-y-3 right-3 left-2 h-[calc(100%-24px)] w-[calc(100%-20px)] rounded-2xl object-cover opacity-95 shadow-lg ring-2 ring-white/60" />}
              <span className="vf-banner-float font-display absolute bottom-[14%] left-0 flex -rotate-6 items-center gap-1 rounded-lg bg-[#ffd34d] px-2.5 py-1.5 text-xs font-black text-[#7a0d0d] shadow-lg ring-2 ring-dashed ring-white/80">
                <TicketPercent size={15} /> VFSHOP10
              </span>
            </div>
          )}
          {cur.art === "collage" && (
            <div className="absolute inset-y-3 right-3 left-1 grid grid-cols-2 gap-1.5">
              {(cur.photos?.length ? cur.photos : [cur.photo].filter(Boolean) as string[]).slice(0, 3).map((src, i) => (
                <span key={src + i} className={`overflow-hidden rounded-xl shadow-md ring-2 ring-white/60 ${i === 0 ? "row-span-2" : ""}`}>
                  <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="vf-banner-zoom h-full w-full object-cover" />
                </span>
              ))}
            </div>
          )}
          {cur.art === "app" && (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="vf-banner-float relative block h-[128px] w-[66px] overflow-hidden rounded-[18px] bg-[#0e1b2c] shadow-xl ring-2 ring-white/70 sm:h-[144px]">
                {cur.photo && <img src={cur.photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-90" />}
                <span className="absolute left-1/2 top-1.5 h-1.5 w-8 -translate-x-1/2 rounded-full bg-black/70" />
                <span className="font-display absolute inset-x-1.5 bottom-2 rounded-full bg-[#ffd34d] py-1 text-center text-[10px] font-black text-[#312e81]">VFAPP20</span>
              </span>
            </div>
          )}
          {cur.art === "shipping" && (
            <div className="absolute inset-0">
              {cur.photo && <img src={cur.photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-y-3 right-3 left-2 h-[calc(100%-24px)] w-[calc(100%-20px)] rounded-2xl object-cover shadow-lg ring-2 ring-white/60" />}
              <span className="vf-banner-float absolute bottom-[13%] left-0 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#065f46] shadow-lg">
                <Truck size={23} />
              </span>
            </div>
          )}
        </div>
      </div>
      {slides.length > 1 && (
        <>
          <button type="button" aria-label={prevLabel} onClick={() => goSlide(idx - 1)} className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white shadow-sm backdrop-blur-sm active:scale-[0.96]">
            <ChevronLeft size={24} strokeWidth={3} />
          </button>
          <button type="button" aria-label={nextLabel} onClick={() => goSlide(idx + 1)} className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white shadow-sm backdrop-blur-sm active:scale-[0.96]">
            <ChevronRight size={24} strokeWidth={3} />
          </button>
        </>
      )}
      <div className="absolute bottom-1.5 right-3 z-10 flex items-center gap-[5px]" aria-label={L("Banners", "Banners", "Banners")}>
        {slides.map((sl, i) => (
          <button key={sl.key} type="button" aria-label={`${i + 1}`} onClick={() => goSlide(i)}
            className={`h-[5px] w-[5px] shrink-0 rounded-full p-0 transition-opacity ${i === idx % slides.length ? "bg-white opacity-100" : "bg-white/50 opacity-70"}`} />
        ))}
      </div>
    </section>
  );
}

/** Cartão grande intercalado no mosaico (produto em destaque com foto
 *  alta e preço por cima, igual ao vídeo/produto grande do print). */
function BigProductCard({ p, settings }: { p: CatalogProduct; settings: Settings }) {
  const { locale, money, isIntl } = useLocale();
  const title = locale === "es" && p.titleEs ? p.titleEs : locale !== "pt" && p.titleEn ? p.titleEn : p.title;
  const includedShippingCents = p.slug === "escova" ? brushIntlIncludedCents(settings, isIntl) : 0;
  const price = (isIntl && p.priceUsdCents > 0 ? Math.round(p.priceUsdCents * settings.usdRate) : p.priceCents) + includedShippingCents;
  const compareBase = isIntl && p.compareAtUsdCents > 0 ? Math.round(p.compareAtUsdCents * settings.usdRate) : p.compareAtCents;
  const compare = compareBase > 0 ? compareBase + includedShippingCents : compareBase;
  const discount = compare > price ? Math.round((1 - price / compare) * 100) : 0;
  const href = p.slug === "escova" ? `#/escova${refSuffix()}` : `#/produto/${p.slug}${refSuffix()}`;
  return (
    <button type="button" onClick={() => go(href)} aria-label={title}
      className="relative mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl text-left shadow-sm ring-1 ring-[var(--border)] active:scale-[0.99]">
      <span className="relative block aspect-[3/4] w-full bg-white">
        {p.photo && <img src={resolveMedia(p.photo)} alt={title} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-3 pt-10 text-white">
          <span className="line-clamp-2 block text-sm font-bold leading-snug">{title}</span>
          <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-xl font-black">{money(price)}</span>
            {discount > 0 && <span className="rounded bg-[#00a650] px-1.5 py-0.5 text-[11px] font-black">{discount}% OFF</span>}
          </span>
        </span>
        <span className="absolute left-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white">
          <Play size={16} className="fill-white" />
        </span>
      </span>
    </button>
  );
}

/** Banner de categoria intercalado no mosaico (igual ao banner de
 *  marca do print, com categoria real da loja). */
function CategoryBannerCard({ c }: { c: CatalogCategory }) {
  const { locale } = useLocale();
  const Icon = ICONS[c.icon] ?? LayoutGrid;
  return (
    <button type="button" onClick={() => go(`#/categoria/${c.slug}`)} aria-label={categoryName(c, locale)}
      className="relative mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl bg-gradient-to-br from-[#07507e] to-[#0b7ea8] text-left text-white shadow-sm active:scale-[0.99]">
      {c.imageUrl && <img src={resolveMedia(c.imageUrl)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-45" />}
      <span className="relative block p-4">
        <Icon size={26} />
        <span className="font-display mt-2 block text-lg font-black uppercase leading-tight">{categoryName(c, locale)}</span>
        <span className="mt-1 block text-[13px] font-semibold text-white/90">
          {locale === "pt" ? "Conheça a linha completa ›" : locale === "es" ? "Conoce la línea completa ›" : "See the full range ›"}
        </span>
      </span>
    </button>
  );
}


/** Linha da caixa Ofertas relâmpago (foto pequena à esquerda,
 *  desconto e preços à direita, igual ao print circulado). */
function FlashRow({ p, settings }: { p: CatalogProduct; settings: Settings }) {
  const { locale, money, isIntl } = useLocale();
  const title = locale === "es" && p.titleEs ? p.titleEs : locale !== "pt" && p.titleEn ? p.titleEn : p.title;
  const includedShippingCents = p.slug === "escova" ? brushIntlIncludedCents(settings, isIntl) : 0;
  const price = (isIntl && p.priceUsdCents > 0 ? Math.round(p.priceUsdCents * settings.usdRate) : p.priceCents) + includedShippingCents;
  const compareBase = isIntl && p.compareAtUsdCents > 0 ? Math.round(p.compareAtUsdCents * settings.usdRate) : p.compareAtCents;
  const compare = compareBase > 0 ? compareBase + includedShippingCents : compareBase;
  const discount = compare > price ? Math.round((1 - price / compare) * 100) : 0;
  const href = p.slug === "escova" ? `#/escova${refSuffix()}` : `#/produto/${p.slug}${refSuffix()}`;
  return (
    <button type="button" onClick={() => go(href)} aria-label={title}
      className="flex min-w-0 items-center gap-3 rounded-2xl bg-[var(--surface)] p-2.5 text-left shadow-sm ring-1 ring-[var(--border)] active:scale-[0.99]">
      <span className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-white">
        {p.photo && <img src={resolveMedia(p.photo)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-1 block text-[13px] font-semibold">{title}</span>
        {discount > 0 && <span className="font-display mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-px text-[11px] font-black text-amber-800">{discount}% OFF</span>}
        {compare > price && <span className="block text-xs text-[var(--dim)]"><s>{money(compare)}</s></span>}
        <span className="font-display block text-lg font-black leading-tight">{money(price)}</span>
      </span>
    </button>
  );
}

export function HomePage({ settings }: { settings: Settings }) {
  const { t, locale, isIntl } = useLocale();
  const [sheet, setSheet] = useState<Sheet>(null);
  const countdown = useCountdown(settings);
  const isOffersRoute =
    typeof window !== "undefined" && window.location.hash.startsWith("#/ofertas");
  useEffect(() => {
    if (isOffersRoute) {
      const id = window.setTimeout(() => scrollToId("ofertas"), 350);
      return () => window.clearTimeout(id);
    }
  }, [isOffersRoute]);
  const catalog = useCatalog();
  const categories = catalog.data?.categories ?? [];
  const products = catalog.data?.products ?? [];
  const featured = products.find((p) => p.featured) ?? products[0];
  const byCategory = useMemo(() => {
    const map = new Map<string, CatalogProduct[]>();
    for (const p of products) {
      if (!p.categorySlug) continue;
      const arr = map.get(p.categorySlug) ?? [];
      arr.push(p);
      map.set(p.categorySlug, arr);
    }
    return map;
  }, [products]);
  const uncategorized = products.filter((p) => !p.categorySlug && !p.featured);
  const offers = useMemo(
    () =>
      products
        .filter((p) => p.compareAtCents > p.priceCents && p.priceCents > 0)
        .sort(
          (a, b) =>
            1 - b.priceCents / b.compareAtCents - (1 - a.priceCents / a.compareAtCents),
        )
        .slice(0, 10),
    [products],
  );

  return (
    <div className="min-h-screen pb-20">
      <StoreHeader settings={settings} categories={categories} openSheet={setSheet} />
      <main className="mx-auto max-w-6xl px-4 pb-12">
        <InstallInviteCard settings={settings} />
        <HeroCarousel settings={settings} products={products} openSheet={setSheet} />

        {/* Mosaico estilo Mercado Livre/TikTok: 2 colunas com cartões
            de alturas variadas, produto grande e banner de categoria
            intercalados. */}
        {products.length > 0 && (
          <section className="mt-4 columns-2 gap-3 sm:columns-3 lg:columns-5" aria-label={t("home.offers")}>
            {products.filter((p) => !p.featured).slice(0, 4).map((p, i) => (
              <ProductCard key={p.slug} p={p} settings={settings} variant={i % 3 === 0 ? "tall" : i % 3 === 1 ? "normal" : "compact"} />
            ))}
            {featured && <BigProductCard p={featured} settings={settings} />}
            {products.filter((p) => !p.featured).slice(4, 7).map((p, i) => (
              <ProductCard key={p.slug} p={p} settings={settings} variant={i % 2 === 0 ? "compact" : "tall"} />
            ))}
            {categories[0] && <CategoryBannerCard c={categories[0]} />}
            {products.filter((p) => !p.featured).slice(7, 10).map((p, i) => (
              <ProductCard key={p.slug} p={p} settings={settings} variant={i % 2 === 0 ? "normal" : "tall"} />
            ))}
          </section>
        )}

        {offers.length > 0 && (
          <section id="ofertas" className="mt-2 scroll-mt-40 rounded-3xl bg-[#fff3e6] p-3 ring-2 ring-[var(--orange)]/60 sm:p-4" aria-label={t("home.offers")}>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="font-display flex items-center gap-2 text-xl font-black uppercase text-[#7a0d0d]">
                <Flame size={22} className="vf-pulse text-[var(--orange)]" />
                {locale === "pt" ? "Ofertas relâmpago" : locale === "es" ? "Ofertas relámpago" : "Flash deals"}
              </h2>
              <span className="font-display rounded-lg bg-[#7a0d0d] px-2.5 py-1 text-sm font-black tabular-nums text-white">
                {countdown}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {offers.slice(0, 6).map((p) => (
                <FlashRow key={p.slug} p={p} settings={settings} />
              ))}
            </div>
          </section>
        )}

        {/* Oferta do Dia mais para baixo, como pedido no print. */}
        {settings.offer?.showOfferBar !== false && (
        <section id="oferta-do-dia" className="mt-5 scroll-mt-40 overflow-hidden rounded-3xl bg-gradient-to-r from-[#7a0d0d] to-[#b91c1c] text-white shadow-sm">
          <div className="grid items-center gap-4 p-5 sm:grid-cols-[1fr_auto] sm:p-7">
            <div className="min-w-0">
              <p translate="no" className="notranslate font-display text-2xl font-black uppercase leading-tight sm:text-3xl">
                {offerName(settings, locale)}
              </p>
              <p className="mt-1 text-sm font-semibold text-white/90">
                {offerSubtitle(settings, locale) || t("home.christmasSub")}
              </p>
              <p className="font-display mt-3 inline-flex items-center gap-2 rounded-full bg-black/30 px-3.5 py-1.5 text-sm font-black tabular-nums">
                <Flame size={16} className="vf-pulse text-[var(--orange)]" /> {countdown}
              </p>
              {featured && (
                <button type="button"
                  onClick={() => go(featured.slug === "escova" ? `#/escova${refSuffix()}` : `#/produto/${featured.slug}${refSuffix()}`)}
                  className="font-display mt-4 block min-h-12 rounded-full bg-white px-6 font-black uppercase text-[#b91c1c] active:scale-[0.98]">
                  {t("home.featured")}
                </button>
              )}
            </div>
            {featured?.photo && (
              <img src={resolveMedia(featured.photo)} alt="" className="mx-auto aspect-square w-36 rounded-2xl object-cover shadow-lg sm:w-52" />
            )}
          </div>
        </section>
        )}

        {catalog.isPending && (
          <p className="py-10 text-center text-[var(--dim)]">
            {t("vitrine.loading")}
          </p>
        )}

        {catalog.data && products.length === 0 && (
          <div className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center shadow-sm">
            <Store size={30} className="mx-auto text-[var(--dim)]" />
            <p className="font-display mt-2 font-extrabold">{t("home.emptyStore")}</p>
          </div>
        )}

        {/* Fileiras por categoria: só categorias com produto aparecem;
            categoria vazia continua no menu com estado vazio bonito. */}
        {categories.map((c) => {
          const items = byCategory.get(c.slug) ?? [];
          if (items.length === 0) return null;
          return (
            <section key={c.slug} className="mt-8" aria-label={categoryName(c, locale)}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-display min-w-0 truncate text-xl font-black">
                  {categoryName(c, locale)}
                </h2>
                <button
                  type="button"
                  onClick={() => go(`#/categoria/${c.slug}`)}
                  className="min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-[var(--accent)]"
                >
                  {t("home.seeAll")} →
                </button>
              </div>
              <div className="columns-2 gap-3 sm:columns-3 lg:columns-5">
                {items.slice(0, 10).map((p, i) => (
                  <ProductCard key={p.slug} p={p} settings={settings} variant={i % 3 === 0 ? "tall" : i % 3 === 1 ? "compact" : "normal"} />
                ))}
              </div>
            </section>
          );
        })}

        {uncategorized.length > 0 && (
          <section className="mt-8" aria-label={t("home.offers")}>
            <h2 className="font-display mb-3 text-xl font-black">{t("home.offers")}</h2>
            <div className="columns-2 gap-3 sm:columns-3 lg:columns-5">
              {uncategorized.slice(0, 10).map((p, i) => (
                <ProductCard key={p.slug} p={p} settings={settings} variant={i % 2 === 0 ? "tall" : "normal"} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer settings={settings} />
      <PrizeWheelFloating settings={settings} />
      {isIntl && <WhatsAppSupport lifted />}
      <BottomNav active={isOffersRoute ? "offers" : "home"} openSheet={setSheet} />
      <Sheets sheet={sheet} setSheet={setSheet} settings={settings} categories={categories} />
    </div>
  );
}

export function CategoryPage({
  settings,
  slug,
  query,
}: {
  settings: Settings;
  slug?: string;
  query?: string;
}) {
  const { t, locale, isIntl } = useLocale();
  const catalog = useCatalog();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [sort, setSort] = useState<"relevance" | "low" | "high">("relevance");
  const categories = catalog.data?.categories ?? [];
  const category = slug ? categories.find((c) => c.slug === slug) : undefined;
  const term = (query ?? "").trim().toLowerCase();
  const items = useMemo(() => {
    let list = catalog.data?.products ?? [];
    if (slug) list = list.filter((p) => p.categorySlug === slug);
    if (term) {
      list = list.filter((p) =>
        `${p.title} ${p.titleEn} ${p.subtitle}`.toLowerCase().includes(term),
      );
    }
    const priceOf = (p: CatalogProduct) => p.priceCents;
    if (sort === "low") list = [...list].sort((a, b) => priceOf(a) - priceOf(b));
    if (sort === "high") list = [...list].sort((a, b) => priceOf(b) - priceOf(a));
    return list;
  }, [catalog.data, slug, term, sort]);

  const title = slug
    ? category
      ? categoryName(category, locale)
      : t("home.categories")
    : t("home.resultsFor", { q: query ?? "" });

  return (
    <div className="min-h-screen pb-20">
      <StoreHeader
        settings={settings}
        categories={categories}
        activeCategory={slug}
        openSheet={setSheet}
      />
      <main className="mx-auto max-w-6xl px-4 pb-12 pt-5">
        <button
          type="button"
          onClick={() => go("#/")}
          className="min-h-11 rounded-full px-2 text-sm font-bold text-[var(--accent)]"
        >
          ← {t("home.backHome")}
        </button>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display min-w-0 text-2xl font-black">{title}</h1>
          <label className="flex items-center gap-2 text-sm font-semibold text-[var(--dim)]">
            {t("home.sortLabel")}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="min-h-11 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 font-bold text-[var(--text)]"
            >
              <option value="relevance">{t("home.sortRelevance")}</option>
              <option value="low">{t("home.sortLow")}</option>
              <option value="high">{t("home.sortHigh")}</option>
            </select>
          </label>
        </div>

        {catalog.isPending ? (
          <p className="py-10 text-center text-[var(--dim)]">{t("vitrine.loading")}</p>
        ) : items.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center shadow-sm">
            <Store size={30} className="mx-auto text-[var(--dim)]" />
            <p className="font-display mt-2 font-extrabold">
              {term ? t("home.noResults", { q: query ?? "" }) : t("home.emptyCategory")}
            </p>
          </div>
        ) : (
          <div className="mt-5 columns-2 gap-3 sm:columns-3 lg:columns-5">
            {items.map((p, i) => (
              <ProductCard key={p.slug} p={p} settings={settings} variant={i % 3 === 0 ? "tall" : i % 3 === 1 ? "compact" : "normal"} />
            ))}
          </div>
        )}
      </main>
      <Footer settings={settings} />
      <PrizeWheelFloating settings={settings} />
      {isIntl && <WhatsAppSupport lifted />}
      <BottomNav active="other" openSheet={setSheet} />
      <Sheets sheet={sheet} setSheet={setSheet} settings={settings} categories={categories} />
    </div>
  );
}
