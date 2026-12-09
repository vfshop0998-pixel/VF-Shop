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
  Footer,
  Logo,
  WhatsAppSupport,
  fmtBRL,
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
 */
export function ProductPage({
  slug,
  settings,
}: {
  slug: string;
  settings: Settings;
}) {
  const { money } = useLocale();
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
          Oferta da VF Shop — aproveite enquanto dura
        </p>
      </div>

      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <a href="#/" aria-label="VF Shop — página inicial" className="flex items-center">
            <Logo height={46} />
          </a>
          <button
            type="button"
            onClick={() => go("#/rastrear")}
            className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
          >
            Rastrear pedido
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl">
        {query.isPending && (
          <p className="py-16 text-center text-[var(--dim)]">
            Carregando o produto…
          </p>
        )}
        {query.data && !product && (
          <div className="mx-auto max-w-md px-4 py-16 text-center">
            <p className="font-display text-lg font-extrabold">
              Produto não encontrado
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Este produto não está mais disponível na loja.
            </p>
            <button
              type="button"
              onClick={() => go("#/")}
              className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
            >
              Ir para a página da escova 9 em 1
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
                    Foto do produto em breve
                  </div>
                )}
                {discount > 0 && (
                  <span className="absolute right-3 top-3 rounded-full bg-[var(--orange)] px-3 py-1 font-display text-sm font-black text-white">
                    -{discount}%
                  </span>
                )}
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Foto anterior"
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
                      aria-label="Próxima foto"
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
                      aria-label={`Ver foto ${i + 1}`}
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
              <h1 className="font-display text-[22px] font-extrabold leading-snug">
                {product.title}
              </h1>
              {product.subtitle && (
                <p className="mt-1 text-[15px] text-[var(--dim)]">
                  {product.subtitle}
                </p>
              )}
              {product.rating && (
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
                  <Star size={15} className="fill-amber-400 text-amber-400" />
                  Nota {product.rating} no fornecedor
                  {product.reviewsCount > 0
                    ? ` · ${product.reviewsCount} avaliações de compradores`
                    : ""}
                </p>
              )}
              {product.affiliateCode && (
                <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-700">
                  <BadgeCheck size={16} /> Preço especial do parceiro{" "}
                  {product.affiliateCode}
                  {product.priceCents !== product.basePriceCents
                    ? ` — preço da loja: ${fmtBRL(product.basePriceCents)}`
                    : ""}
                </p>
              )}

              <div className="mt-4 rounded-2xl bg-[var(--space-surface-alt)] p-4">
                {product.compareAtCents > product.priceCents && (
                  <p className="text-sm text-[var(--dim)]">
                    De <s>{money(product.compareAtCents)}</s>
                  </p>
                )}
                <p className="font-display text-4xl font-black">
                  {product.priceCents > 0
                    ? money(product.priceCents)
                    : "Preço em definição"}
                </p>
                {settings.pixDiscountPercent > 0 && (
                  <p className="mt-0.5 text-sm">
                    ou <strong>{money(pixPrice)}</strong> no Pix{" "}
                    <span className="font-semibold text-emerald-600">
                      ({settings.pixDiscountPercent}% OFF)
                    </span>
                  </p>
                )}
                <p className="text-sm text-[var(--dim)]">
                  ou em até 12x de {money(Math.round(product.priceCents / 12))}{" "}
                  no cartão
                </p>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <span className="text-sm font-semibold">Quantidade</span>
                <div className="flex items-center rounded-full border border-[var(--border)]">
                  <button
                    type="button"
                    aria-label="Diminuir quantidade"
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
                    aria-label="Aumentar quantidade"
                    onClick={() => setQty(Math.min(20, qty + 1))}
                    className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                  >
                    +
                  </button>
                </div>
                <span className="text-sm font-semibold">
                  Total: {money(product.priceCents * qty)}
                </span>
              </div>

              {product.priceCents > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={buyNow}
                    className="font-display mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[var(--orange)] py-3.5 text-lg font-black uppercase text-white"
                  >
                    <Zap size={20} /> Comprar agora
                  </button>
                  <button
                    type="button"
                    onClick={buyNow}
                    className="font-display mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-[var(--accent)] font-extrabold text-[var(--accent)]"
                  >
                    <ShoppingBag size={19} /> Adicionar à sacola e finalizar
                  </button>
                </>
              ) : (
                <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                  Este produto acabou de entrar na vitrine e o preço ainda
                  será definido pela loja. Volte em instantes!
                </p>
              )}

              <ul className="mt-5 space-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <Truck size={17} className="text-[var(--accent)]" /> Frete
                  calculado no checkout — Entrega Padrão grátis para todo o
                  Brasil
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[var(--accent)]" />{" "}
                  Compra protegida — devolução garantida em até 7 dias
                </li>
              </ul>

              {product.description && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <h2 className="font-display text-lg font-extrabold">
                    Descrição do produto
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">
                    {product.description}
                  </p>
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
