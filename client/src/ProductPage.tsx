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
  offerNameSentence,
  WhatsAppSupport,
  resolveMedia,
  type Settings,
  withNoTranslate,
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
  const { t: tr, money, locale, setLocaleSession, isIntl } = useLocale();
  const [photoIdx, setPhotoIdx] = useState(0);
  const [qty, setQty] = useState(1);
  // Variação escolhida pelo cliente: nome da variação → rótulo da opção.
  // Sem escolha, a opção padrão é a primeira de cada variação.
  const [selectedVariation, setSelectedVariation] = useState<Record<string, string>>({});

  // A escova tem a página dela (a inicial da loja) — nunca esta.
  useEffect(() => {
    if (slug === "escova") go("#/escova");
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
  // A troca é só da visita (setLocaleSession): a página do produto
  // nunca grava "vf-locale", senão um visitante no Brasil que abrir
  // um produto internacional ficaria preso na loja em inglês/dólar
  // em todas as visitas seguintes.
  useEffect(() => {
    if (!product) return;
    if (product.market === "br") {
      if (locale !== "pt") setLocaleSession("pt");
    } else if (product.market === "intl") {
      if (product.language === "en" || product.language === "es") {
        if (locale !== product.language) setLocaleSession(product.language);
      } else if (locale === "pt") {
        setLocaleSession("en");
      }
    }
  }, [product, locale, setLocaleSession]);

  const photos = product?.photos ?? [];
  // Conteúdo exibido: visitante em inglês vê a página em inglês do
  // produto (gerada na importação e editável no Admin); sem conteúdo
  // em inglês, cai no original. Espanhol usa o original por enquanto.
  const inEnglish = locale === "en";
  const dispTitle =
    inEnglish && product?.titleEn ? product.titleEn : (product?.title ?? "");
  const dispSubtitle =
    inEnglish && product?.subtitleEn
      ? product.subtitleEn
      : (product?.subtitle ?? "");
  const dispDescription =
    inEnglish && product?.descriptionEn
      ? product.descriptionEn
      : (product?.description ?? "");
  const dispSpecs =
    inEnglish && (product?.specsEn ?? []).length > 0
      ? product!.specsEn
      : (product?.specs ?? []);
  const dispVariations =
    inEnglish && (product?.variationsEn ?? []).length > 0
      ? product!.variationsEn
      : (product?.variations ?? []);
  const dispBlocks =
    inEnglish && (product?.descriptionBlocksEn ?? []).length > 0
      ? product!.descriptionBlocksEn
      : (product?.descriptionBlocks ?? []);
  // Preço efetivo: preço do produto + acréscimo das opções de variação
  // escolhidas. A foto da opção escolhida (quando tem) vira a foto
  // principal da página.
  const variationDelta = dispVariations.reduce((acc, v) => {
    const chosen = selectedVariation[v.name] ?? v.options[0]?.label;
    const opt = v.options.find((o) => o.label === chosen);
    return acc + (opt?.priceDeltaCents ?? 0);
  }, 0);
  const variationPhoto = dispVariations
    .map((v) => {
      const chosen = selectedVariation[v.name] ?? v.options[0]?.label;
      return v.options.find((o) => o.label === chosen)?.photo ?? "";
    })
    .find((p) => p) ?? "";
  // Mercado desta página (definido abaixo): produto "intl" sempre
  // internacional; "both" segue o visitante; "br" sempre Brasil.
  const intl =
    product?.market === "intl" ||
    (product?.market === "both" && isIntl) ||
    false;
  // Preço próprio em dólar: no mercado internacional ele manda (em R$
  // pela taxa do Admin só para a formatação/conversão fechar no US$
  // exibido — o checkout cobra esse mesmo valor via PayPal).
  const baseUnitPrice =
    intl && (product?.priceUsdCents ?? 0) > 0
      ? Math.round(product!.priceUsdCents * settings.usdRate)
      : (product?.priceCents ?? 0);
  const compareAtPrice =
    intl && (product?.compareAtUsdCents ?? 0) > 0
      ? Math.round(product!.compareAtUsdCents * settings.usdRate)
      : (product?.compareAtCents ?? 0);
  const unitPrice = baseUnitPrice + variationDelta;
  const discount =
    product && compareAtPrice > unitPrice
      ? Math.round((1 - unitPrice / compareAtPrice) * 100)
      : 0;
  const pixPrice =
    product && settings.pixDiscountPercent > 0
      ? Math.round(
          unitPrice * (1 - settings.pixDiscountPercent / 100),
        )
      : unitPrice;
  // Desconto por quantidade deste produto (faixas próprias quando tem;
  // senão, as faixas globais da loja) — o maior % atingido pela quantidade.
  const tierPercent = (() => {
    const tiers = (product?.quantityTiers ?? []).length > 0
      ? product!.quantityTiers
      : settings.quantityTiers;
    let best = 0;
    for (const t of tiers) {
      if (qty >= t.minQty && t.percent > best) best = t.percent;
    }
    return best;
  })();
  const buyNow = () => {
    sessionStorage.setItem("vf-qty", String(qty));
    sessionStorage.setItem("vf-product-slug", slug);
    const variation = dispVariations
      .map((v) => ({
        name: v.name,
        option: selectedVariation[v.name] ?? v.options[0]?.label ?? "",
      }))
      .filter((v) => v.option);
    sessionStorage.setItem("vf-variation", JSON.stringify(variation));
    go("#/checkout");
  };

  return (
    <div className="relative min-h-screen pb-24">
      {settings.offer?.showOfferBar !== false && (
      <div className="sticky top-0 z-40 bg-[#0e1b2c] pt-safe text-white">
        <p className="flex items-center justify-center gap-2 px-3 py-2 text-center text-sm font-semibold">
          <Zap size={15} className="text-[var(--orange)]" />
          <span translate="no" className="notranslate">
            {offerNameSentence(settings, locale)} {tr("store.offerOfShop")}
          </span>
        </p>
      </div>
      )}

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
                {variationPhoto ? (
                  <img
                    src={resolveMedia(variationPhoto)}
                    alt={dispTitle}
                    className="aspect-square w-full object-cover md:rounded-t-2xl"
                  />
                ) : photos.length > 0 ? (
                  <img
                    src={resolveMedia(photos[photoIdx] ?? photos[0] ?? "")}
                    alt={dispTitle}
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
              {product.category && (
                <span className="mb-2 ml-1 inline-block rounded-full bg-[var(--space-surface-alt)] px-2.5 py-0.5 text-xs font-bold text-[var(--dim)]">
                  {product.category}
                </span>
              )}
              {product.badges.length > 0 && (
                <p className="mb-2 flex flex-wrap gap-1.5">
                  {product.badges.map((b, i) => (
                    <span key={i} className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                      {b}
                    </span>
                  ))}
                </p>
              )}
              <h1 className="text-lg font-bold leading-snug">
                {dispTitle}
              </h1>
              {dispSubtitle && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {dispSubtitle}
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
                {compareAtPrice > unitPrice && (
                  <p className="text-xs text-[var(--dim)]">
                    De <s>{money(compareAtPrice)}</s>
                  </p>
                )}
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[32px] font-black leading-none">
                    {unitPrice > 0
                      ? money(unitPrice)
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
                      v: money(Math.round(unitPrice / 12)),
                    })}
                  </p>
                )}
                {intl && (
                  <p className="mt-0.5 text-sm text-[var(--dim)]">
                    {tr("product.paypalNote")}
                  </p>
                )}
              </div>

              {/* Variações do produto (cor, voltagem, modelo, kit): a opção
                  escolhida pode mudar o preço e a foto principal. */}
              {dispVariations.length > 0 && (
                <div className="mt-4 space-y-3">
                  {dispVariations.map((v, vi) => {
                    const chosen = selectedVariation[v.name] ?? v.options[0]?.label ?? "";
                    return (
                      <div key={vi}>
                        <p className="text-sm font-bold">
                          {v.name}: <span className="font-semibold text-[var(--dim)]">{chosen}</span>
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {v.options.map((o, oi) => (
                            <button
                              key={oi}
                              type="button"
                              aria-pressed={chosen === o.label}
                              onClick={() =>
                                setSelectedVariation((prev) => ({ ...prev, [v.name]: o.label }))
                              }
                              className={`flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold ${chosen === o.label ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)]"}`}
                            >
                              {o.photo ? (
                                <img src={resolveMedia(o.photo)} alt="" className="h-6 w-6 rounded-full object-cover" loading="lazy" />
                              ) : null}
                              {o.label}
                              {o.priceDeltaCents > 0 && (
                                <span className="text-xs font-semibold">+ {money(o.priceDeltaCents)}</span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Desconto por quantidade deste produto (faixas próprias
                  quando tem; senão, as faixas globais da loja). */}
              {(() => {
                const tiers = (product.quantityTiers ?? []).length > 0
                  ? product.quantityTiers
                  : settings.quantityTiers;
                const shown = tiers.filter((t) => t.percent > 0);
                if (shown.length === 0) return null;
                return (
                  <div className="mt-4 rounded-xl border border-[var(--border)] px-4 py-3">
                    <p className="text-sm font-extrabold">{tr("product.qtyDiscountTitle")}</p>
                    <ul className="mt-1.5 space-y-1 text-sm">
                      {shown.map((t, i) => (
                        <li key={i} className={qty >= t.minQty ? "font-bold text-emerald-700" : ""}>
                          {t.minQty} {t.minQty === 1 ? tr("product.unit") : tr("product.units")} ou mais: {t.percent}% OFF
                          {qty >= t.minQty ? ` — ${tr("product.qtyDiscountApplied")}` : ""}
                        </li>
                      ))}
                    </ul>
                    {tierPercent > 0 && (
                      <p className="mt-1.5 text-sm font-semibold text-emerald-700">
                        {tr("product.qtyDiscountNow", { p: tierPercent })}
                      </p>
                    )}
                  </div>
                );
              })()}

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
                  {tr("product.total", { v: money(Math.round(unitPrice * qty * (1 - tierPercent / 100))) })}
                </span>
              </div>

              {unitPrice > 0 ? (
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
                <span className="text-[var(--dim)]">{withNoTranslate(tr("store.soldBy", { name: "VF Shop" }), "VF Shop")}</span>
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

              {dispDescription && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    {tr("store.description")}
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                    {dispDescription}
                  </p>
                </div>
              )}

              {/* Vídeo principal do produto (quando o dono cadastrou). */}
              {product.videoUrl && (
                <div className="mt-6">
                  <video
                    src={resolveMedia(product.videoUrl)}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full rounded-2xl bg-black"
                  />
                </div>
              )}

              {/* Descrição em blocos: títulos, textos e mídias intercalados,
                  na ordem que o dono montou no Admin. */}
              {dispBlocks.length > 0 && (
                <div className="mt-6 space-y-4 border-t border-[var(--border)] pt-4">
                  {dispBlocks.map((b, i) => (
                    <div key={i}>
                      {b.type === "heading" ? (
                        <h3 className="font-display text-base font-extrabold">{b.content}</h3>
                      ) : b.type === "text" ? (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{b.content}</p>
                      ) : b.type === "image" ? (
                        <img
                          src={resolveMedia(b.content)}
                          alt=""
                          className="w-full rounded-2xl object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <video
                          src={resolveMedia(b.content)}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full rounded-2xl bg-black"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {product.descriptionImage && (
                <div className="mt-6">
                  <img
                    src={resolveMedia(product.descriptionImage)}
                    alt={dispTitle}
                    className="w-full rounded-2xl object-cover"
                    loading="lazy"
                  />
                </div>
              )}

              {dispSpecs.length > 0 && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    {tr("product.specsTitle")}
                  </h2>
                  <dl className="mt-3 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] px-4">
                    {dispSpecs.map((s, i) => (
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
