import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import { api } from "./api";
import {
  DeliveryEstimate,
  Footer,
  Logo,
  WhatsAppSupport,
  resolveMedia,
  type Settings,
} from "./lib";
import { useLocale } from "./i18n";

function go(hash: string) {
  window.location.hash = hash;
}

const SUPPLIER_LABEL: Record<string, string> = {
  aliexpress: "AliExpress",
  cj: "CJ Dropshipping",
  dropi: "Dropi",
  link: "Fornecedor",
};

/**
 * Página de venda INDIVIDUAL de um produto da vitrine (#/produto/<slug>):
 * só este produto — suas fotos, sua descrição, seu preço e seu checkout.
 * Nada da escova e nada de outro produto aparece aqui, e esta página NÃO
 * tem entrada para a vitrine (a vitrine só abre pelos painéis do dono e
 * dos afiliados). Se o link tiver ?ref=CODIGO de um afiliado, valem o
 * preço, o título e a descrição que ESSE afiliado definiu no painel dele.
 *
 * Idioma da página: o produto importado guarda o idioma escolhido na
 * importação (Admin > Importar). Quando ele é "en" ou "es", a página
 * inteira — botões, checkout e preços em US$ — sai nesse idioma, e não
 * em português. Produto só do Brasil sai em português e R$; produto
 * internacional com idioma "auto" sai no idioma do visitante (e em
 * inglês quando o visitante está em português). A escolha manual do
 * visitante no rodapé continua valendo depois que a página carrega.
 */
export function ProductPage({
  slug,
  settings,
}: {
  slug: string;
  settings: Settings;
}) {
  const { t: tr, money, locale, setLocale, isIntl } = useLocale();
  const [photoIdx, setPhotoIdx] = useState(0);
  const [qty, setQty] = useState(1);

  // A escova tem a página dela (a inicial da loja) — nunca esta.
  useEffect(() => {
    if (slug === "escova") go("#/");
  }, [slug]);

  const refCode = (() => {
    try {
      return localStorage.getItem("vf-ref") ?? "";
    } catch {
      return "";
    }
  })();

  const query = useQuery({
    queryKey: ["catalog-product", slug, refCode],
    queryFn: () => api.getCatalogProduct({ slug, refCode }),
    enabled: slug !== "escova",
  });
  const product = query.data?.product ?? null;

  // A página segue o mercado e o idioma do produto (ver o comentário
  // no topo): produto só do Brasil → português; internacional com
  // idioma fixo → esse idioma; internacional "auto" com visitante em
  // português → inglês. Produto "both" mantém o idioma do visitante.
  useEffect(() => {
    if (!product) return;
    if (product.market === "br") {
      if (locale !== "pt") setLocale("pt");
    } else if (product.market === "intl") {
      if (product.language === "en" || product.language === "es") {
        if (locale !== product.language) setLocale(product.language);
      } else if (locale === "pt") {
        setLocale("en");
      }
    }
  }, [product, locale, setLocale]);

  const photos = product?.photos ?? [];
  const discount =
    product && product.compareAtCents > product.priceCents
      ? Math.round((1 - product.priceCents / product.compareAtCents) * 100)
      : 0;
  const pixPrice =
    product && settings.pixDiscountPercent > 0
      ? Math.round(
          product.priceCents * (1 - settings.pixDiscountPercent / 100),
        )
      : (product?.priceCents ?? 0);
  // Mercado desta página: produto "intl" é sempre internacional; produto
  // "both" segue o mercado do visitante; produto "br" é sempre Brasil.
  const intl =
    product?.market === "intl" ||
    (product?.market === "both" && isIntl) ||
    false;

  const buyNow = () => {
    sessionStorage.setItem("vf-qty", String(qty));
    sessionStorage.setItem("vf-product-slug", slug);
    go("#/checkout");
  };

  return (
    <div className="relative min-h-screen pb-24">
      <div className="sticky top-0 z-40 bg-[#0e1b2c] pt-safe text-white">
        <p className="flex items-center justify-center gap-2 px-3 py-2 text-center text-sm font-semibold">
          <Zap size={15} className="text-[var(--orange)]" />
          {tr("product.offerBar")}
        </p>
      </div>

      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <a href="#/" aria-label={tr("common.backToStoreAria")} className="flex items-center">
            <Logo height={46} />
          </a>
          <button
            type="button"
            onClick={() => go("#/rastrear")}
            className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
          >
            {tr("common.track")}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl">
        {query.isPending && (
          <p className="py-16 text-center text-[var(--dim)]">
            {tr("product.loading")}
          </p>
        )}
        {query.data && !product && (
          <div className="mx-auto max-w-md px-4 py-16 text-center">
            <p className="font-display text-lg font-extrabold">
              {tr("product.notFound")}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tr("product.notFoundText")}
            </p>
            <button
              type="button"
              onClick={() => go("#/")}
              className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
            >
              {tr("product.goBrush")}
            </button>
          </div>
        )}

        {product && (
          <div className="grid min-w-0 gap-0 md:grid-cols-2 md:gap-6 md:px-4 md:pt-5">
            <div className="min-w-0 bg-[var(--surface)] md:rounded-2xl md:shadow-sm">
              <div className="relative">
                {photos.length > 0 ? (
                  <img
                    src={resolveMedia(photos[photoIdx] ?? photos[0] ?? "")}
                    alt={product.title}
                    className="aspect-square w-full object-cover md:rounded-t-2xl"
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center bg-[var(--space-surface-alt)] text-[var(--dim)]">
                    {tr("product.photoSoon")}
                  </div>
                )}
                {discount > 0 && (
                  <span className="absolute right-3 top-3 rounded-full bg-[#00a650] px-3 py-1 font-display text-sm font-black text-white">
                    -{discount}%
                  </span>
                )}
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={tr("product.prevPhoto")}
                      onClick={() =>
                        setPhotoIdx(
                          (photoIdx - 1 + photos.length) % photos.length,
                        )
                      }
                      className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      type="button"
                      aria-label={tr("product.nextPhoto")}
                      onClick={() => setPhotoIdx((photoIdx + 1) % photos.length)}
                      className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
                    >
                      <ChevronRight size={20} />
                    </button>
                  </>
                )}
              </div>
              {photos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto px-3 py-3">
                  {photos.map((src, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPhotoIdx(i)}
                      aria-label={tr("product.seePhotoN", { n: i + 1 })}
                      aria-pressed={photoIdx === i}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${photoIdx === i ? "border-[var(--accent)]" : "border-transparent opacity-70"}`}
                    >
                      <img
                        src={resolveMedia(src)}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0 bg-[var(--surface)] px-4 py-5 md:rounded-2xl md:shadow-sm">
              {product.supplier && (
                <span className="mb-2 inline-block rounded-full bg-[var(--accent)]/10 px-2.5 py-0.5 text-xs font-bold text-[var(--accent)]">
                  {SUPPLIER_LABEL[product.supplier] ?? "Fornecedor"}
                </span>
              )}
              <h1 className="text-lg font-bold leading-snug">
                {product.title}
              </h1>
              {product.subtitle && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {product.subtitle}
                </p>
              )}
              {product.rating && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
                  <Star size={15} className="fill-amber-400 text-amber-400" />
                  {tr("product.ratingSupplier", { r: product.rating })}
                  {product.reviewsCount > 0
                    ? ` · ${tr("product.reviewsSupplier", { n: product.reviewsCount })}`
                    : ""}
                </p>
              )}
              {product.affiliateCode && (
                <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-700">
                  <BadgeCheck size={16} />{" "}
                  {tr("product.partnerPrice", { code: product.affiliateCode })}
                  {product.priceCents !== product.basePriceCents
                    ? ` — ${tr("product.storePrice", { v: money(product.basePriceCents) })}`
                    : ""}
                </p>
              )}

              {/* Preço estilo Mercado Livre: preço "de" riscado pequeno,
                  preço atual grande com o selo % OFF em verde ao lado,
                  Pix e parcelas logo abaixo, sem caixa. */}
              <div className="mt-3">
                {product.compareAtCents > product.priceCents && (
                  <p className="text-xs text-[var(--dim)]">
                    De <s>{money(product.compareAtCents)}</s>
                  </p>
                )}
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[32px] font-black leading-none">
                    {product.priceCents > 0
                      ? money(product.priceCents)
                      : tr("product.pricePendingShort")}
                  </span>
                  {discount > 0 && (
                    <span className="rounded bg-[#00a650] px-1.5 py-0.5 text-xs font-bold text-white">
                      {discount}% OFF
                    </span>
                  )}
                </p>
                {!intl && settings.pixDiscountPercent > 0 && (
                  <p className="mt-1 text-sm">
                    {tr("product.pixLine", {
                      v: money(pixPrice),
                      p: settings.pixDiscountPercent,
                    })}
                  </p>
                )}
                {!intl && (
                  <p className="text-sm text-[var(--dim)]">
                    {tr("product.installments", {
                      v: money(Math.round(product.priceCents / 12)),
                    })}
                  </p>
                )}
                {intl && (
                  <p className="mt-0.5 text-sm text-[var(--dim)]">
                    {tr("product.paypalNote")}
                  </p>
                )}
              </div>

              {/* Entrega estimada automática: detecta a cidade do visitante
                  e mostra o prazo do frete padrão do Admin. */}
              <DeliveryEstimate settings={settings} />

              <div className="mt-4 flex items-center gap-3">
                <span className="text-sm font-semibold">{tr("store.quantity")}</span>
                <div className="flex items-center rounded-full border border-[var(--border)]">
                  <button
                    type="button"
                    aria-label={tr("store.decreaseQty")}
                    onClick={() => setQty(Math.max(1, qty - 1))}
                    className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                  >
                    −
                  </button>
                  <span className="w-8 text-center font-display font-extrabold">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label={tr("store.increaseQty")}
                    onClick={() => setQty(Math.min(20, qty + 1))}
                    className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                  >
                    +
                  </button>
                </div>
                <span className="text-sm font-semibold">
                  {tr("product.total", { v: money(product.priceCents * qty) })}
                </span>
              </div>

              {product.priceCents > 0 ? (
                <>
                  {/* Botões estilo Mercado Livre: "Comprar agora" azul cheio
                      e "Adicionar ao carrinho" azul claro. */}
                  <button
                    type="button"
                    onClick={buyNow}
                    className="font-display mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#3483fa] py-3.5 text-lg font-black uppercase text-white"
                  >
                    <Zap size={20} /> {tr("store.buyNow")}
                  </button>
                  <button
                    type="button"
                    onClick={buyNow}
                    className="font-display mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#d9e7fa] font-extrabold text-[#3483fa]"
                  >
                    <ShoppingBag size={19} /> {tr("product.addBag")}
                  </button>
                </>
              ) : (
                <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                  {tr("product.pricePending")}
                </p>
              )}

              {/* Vendedor/loja: quem vende, direto ao ponto. */}
              <p className="mt-4 flex items-center gap-1.5 text-sm">
                <BadgeCheck size={16} className="shrink-0 text-[var(--accent)]" />
                <span className="text-[var(--dim)]">{tr("store.soldBy", { name: "VF Shop" })}</span>
              </p>

              <ul className="mt-5 space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <Truck size={17} className="text-[var(--accent)]" />{" "}
                  {intl ? tr("product.freeShipIntl") : tr("product.freeShipBR")}
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[var(--accent)]" />{" "}
                  {tr("product.protected")}
                </li>
              </ul>

              {product.description && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    {tr("store.description")}
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                    {product.description}
                  </p>
                </div>
              )}

              {product.descriptionImage && (
                <div className="mt-6">
                  <img
                    src={resolveMedia(product.descriptionImage)}
                    alt={product.title}
                    className="w-full rounded-2xl object-cover"
                    loading="lazy"
                  />
                </div>
              )}

              {product.specs.length > 0 && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    {tr("product.specsTitle")}
                  </h2>
                  <dl className="mt-3 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
                    {product.specs.map((s, i) => (
                      <div key={i} className="flex gap-3 py-2.5 text-sm">
                        <dt className="w-2/5 shrink-0 font-semibold text-[var(--dim)]">
                          {s.label}
                        </dt>
                        <dd className="min-w-0 flex-1 font-semibold">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {product.beforeAfter && product.beforeAfter.before && product.beforeAfter.after && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    {tr("product.beforeAfterTitle")}
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <figure>
                      <img
                        src={resolveMedia(product.beforeAfter.before)}
                        alt={tr("product.beforeLabel")}
                        className="aspect-square w-full rounded-2xl object-cover"
                        loading="lazy"
                      />
                      <figcaption className="mt-1.5 text-center text-sm font-bold">
                        {tr("product.beforeLabel")}
                      </figcaption>
                    </figure>
                    <figure>
                      <img
                        src={resolveMedia(product.beforeAfter.after)}
                        alt={tr("product.afterLabel")}
                        className="aspect-square w-full rounded-2xl object-cover"
                        loading="lazy"
                      />
                      <figcaption className="mt-1.5 text-center text-sm font-bold">
                        {tr("product.afterLabel")}
                      </figcaption>
                    </figure>
                  </div>
                </div>
              )}

              {product.importedReviews.length > 0 && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    {tr("product.supplierReviews")}
                  </h2>
                  <ul className="mt-3 space-y-3">
                    {product.importedReviews.map((r, i) => (
                      <li key={i} className="rounded-2xl border border-[var(--border)] p-4">
                        <p className="flex items-center gap-2 text-sm font-bold">
                          {r.rating > 0 && (
                            <span className="flex items-center gap-1 text-amber-500">
                              <Star size={15} className="fill-amber-400 text-amber-400" />
                              {r.rating}
                            </span>
                          )}
                          {r.name}
                          {r.date && (
                            <span className="font-normal text-[var(--dim)]">{r.date.slice(0, 10)}</span>
                          )}
                        </p>
                        {r.body && (
                          <p className="mt-1.5 text-[15px] leading-relaxed">{r.body}</p>
                        )}
                        {r.photoUrl && (
                          <img
                            src={resolveMedia(r.photoUrl)}
                            alt=""
                            className="mt-2 h-20 w-20 rounded-lg object-cover"
                            loading="lazy"
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <Footer settings={settings} />
      <WhatsAppSupport />
    </div>
  );
}
