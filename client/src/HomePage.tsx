import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Baby,
  ChefHat,
  Dumbbell,
  LayoutGrid,
  PawPrint,
  Search,
  Smartphone,
  Sofa,
  Sparkles,
  Star,
  Store,
  Truck,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { api } from "./api";
import { Footer, Logo, OfferTopBar, offerName, offerSubtitle, resolveMedia, WhatsAppSupport, type Settings } from "./lib";
import { useLocale } from "./i18n";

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
}: {
  p: CatalogProduct;
  settings: Settings;
}) {
  const { t, money, locale, isIntl } = useLocale();
  const title = locale === "en" && p.titleEn ? p.titleEn : p.title;
  const price =
    isIntl && p.priceUsdCents > 0
      ? Math.round(p.priceUsdCents * settings.usdRate)
      : p.priceCents;
  const compare =
    isIntl && p.compareAtUsdCents > 0
      ? Math.round(p.compareAtUsdCents * settings.usdRate)
      : p.compareAtCents;
  const discount =
    compare > price ? Math.round((1 - price / compare) * 100) : 0;
  const href =
    p.slug === "escova"
      ? `#/escova${refSuffix()}`
      : `#/produto/${p.slug}${refSuffix()}`;
  // Foto do cartão com reserva: enquanto carrega, mostra fundo com
  // ícone (nunca cartão em branco); se uma foto falhar, tenta a
  // próxima da galeria e, no fim, fica o ícone elegante.
  const cardPhotos = (p.photos?.length ? p.photos : [p.photo]).filter(Boolean);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const cardPhoto = cardPhotos[photoIdx] ?? "";
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm ring-1 ring-[var(--border)]">
      <button
        type="button"
        onClick={() => go(href)}
        className="block min-w-0 text-left"
        aria-label={title}
      >
        <span className="relative block aspect-square w-full overflow-hidden bg-[var(--space-surface-alt)]">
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
          {discount > 0 && (
            <span className="font-display absolute left-2 top-2 rounded bg-[#00a650] px-1.5 py-0.5 text-xs font-black text-white">
              {discount}% OFF
            </span>
          )}
        </span>
        <span className="block p-3">
          <span className="line-clamp-2 block min-h-10 text-sm font-semibold leading-snug">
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
            <span className="mt-1 block text-xs text-[var(--dim)]">
              <s>{money(compare)}</s>
            </span>
          )}
          <span className="font-display block text-lg font-black leading-tight">
            {money(price)}
          </span>
          {(p.freeShipping || !isIntl) && (
            <span className="mt-0.5 flex items-center gap-1 text-xs font-bold text-emerald-600">
              <Truck size={13} /> {t("home.freeShipping")}
            </span>
          )}
        </span>
      </button>
    </article>
  );
}

function StoreHeader({ settings }: { settings: Settings }) {
  const { t } = useLocale();
  const [q, setQ] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (term) go(`#/busca?q=${encodeURIComponent(term)}`);
  };
  return (
    <>
      <OfferTopBar settings={settings} />
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <a href="#/" aria-label={t("common.homeAria")} className="shrink-0">
            <Logo height={44} />
          </a>
          <form onSubmit={submit} className="order-3 w-full sm:order-2 sm:w-auto sm:flex-1" role="search">
            <label className="relative block">
              <span className="sr-only">{t("home.searchAria")}</span>
              <Search
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("home.searchPlaceholder")}
                className="min-h-11 w-full rounded-full border border-[var(--border)] bg-[var(--space-surface-alt)] py-2.5 pl-10 pr-4 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
              />
            </label>
          </form>
          <nav className="order-2 ml-auto sm:order-3 sm:ml-0">
            <button
              type="button"
              onClick={() => go("#/rastrear")}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--space-surface-alt)]"
            >
              <Search size={17} /> {t("common.trackShort")}
            </button>
          </nav>
        </div>
      </header>
    </>
  );
}

function CategoryMenu({ categories }: { categories: CatalogCategory[] }) {
  const { t, locale } = useLocale();
  return (
    <nav aria-label={t("home.categories")} className="mx-auto max-w-6xl px-4 pt-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {categories.map((c) => {
          const Icon = ICONS[c.icon] ?? LayoutGrid;
          return (
            <button
              key={c.slug}
              type="button"
              onClick={() => go(`#/categoria/${c.slug}`)}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--surface)] px-4 text-sm font-bold shadow-sm ring-1 ring-[var(--border)] active:scale-[0.98]"
            >
              {c.imageUrl ? (
                <img
                  src={resolveMedia(c.imageUrl)}
                  alt=""
                  className="h-6 w-6 rounded-full object-cover"
                  loading="lazy"
                />
              ) : (
                <Icon size={18} className="text-[var(--accent)]" />
              )}
              {categoryName(c, locale)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function HomePage({ settings }: { settings: Settings }) {
  const { t, locale } = useLocale();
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

  return (
    <div className="min-h-screen">
      <StoreHeader settings={settings} />
      <CategoryMenu categories={categories} />
      <main className="mx-auto max-w-6xl px-4 pb-12">
        {/* Banner da oferta + destaque (a escova) */}
        {settings.offer?.showOfferBar !== false && (
        <section className="mt-4 overflow-hidden rounded-3xl bg-gradient-to-r from-[#7a0d0d] to-[#b91c1c] text-white shadow-sm">
          <div className="grid items-center gap-4 p-5 sm:grid-cols-[1fr_auto] sm:p-7">
            <div className="min-w-0">
              <p
                translate="no"
                className="notranslate font-display text-2xl font-black uppercase leading-tight sm:text-3xl"
              >
                {offerName(settings, locale)}
              </p>
              <p className="mt-1 text-sm font-semibold text-white/90">
                {offerSubtitle(settings, locale) || t("home.christmasSub")}
              </p>
              {featured && (
                <button
                  type="button"
                  onClick={() =>
                    go(
                      featured.slug === "escova"
                        ? `#/escova${refSuffix()}`
                        : `#/produto/${featured.slug}${refSuffix()}`,
                    )
                  }
                  className="font-display mt-4 min-h-12 rounded-full bg-white px-6 font-black uppercase text-[#b91c1c] active:scale-[0.98]"
                >
                  {t("home.featured")}
                </button>
              )}
            </div>
            {featured?.photo && (
              <img
                src={resolveMedia(featured.photo)}
                alt=""
                className="mx-auto aspect-square w-40 rounded-2xl object-cover shadow-lg sm:w-52"
              />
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
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {items.slice(0, 10).map((p) => (
                  <ProductCard key={p.slug} p={p} settings={settings} />
                ))}
              </div>
            </section>
          );
        })}

        {uncategorized.length > 0 && (
          <section className="mt-8" aria-label={t("home.offers")}>
            <h2 className="font-display mb-3 text-xl font-black">{t("home.offers")}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {uncategorized.slice(0, 10).map((p) => (
                <ProductCard key={p.slug} p={p} settings={settings} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer settings={settings} />
      <WhatsAppSupport />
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
  const { t, locale } = useLocale();
  const catalog = useCatalog();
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
    <div className="min-h-screen">
      <StoreHeader settings={settings} />
      <CategoryMenu categories={categories} />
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
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((p) => (
              <ProductCard key={p.slug} p={p} settings={settings} />
            ))}
          </div>
        )}
      </main>
      <Footer settings={settings} />
      <WhatsAppSupport />
    </div>
  );
}
