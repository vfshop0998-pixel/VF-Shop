import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, LayoutGrid, Lock, PiggyBank, Search, Star, Store } from "lucide-react";
import { api } from "./api";
import { affiliateSession } from "./affiliate-session";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { Footer, Logo, brushIntlIncludedCents, fmtBRL, resolveMedia, type Settings } from "./lib";
import { formatMoney, translate, useLocale, type Locale } from "./i18n";

function go(hash: string) {
  window.location.hash = hash;
}

/**
 * Vitrine — a loja completa da VF Shop. Acesso restrito por enquanto:
 * só o dono (PIN do Admin) e os afiliados ativos (código deles) entram.
 * Dois mercados separados, sem misturar: "Vitrine Brasil" (produtos
 * para o Brasil, em R$, com Mercado Pago) e "Vitrine Internacional"
 * (produtos para fora do Brasil, em US$, com PayPal). A aba que abre
 * segue o mercado do visitante (Brasil → Brasil; fora → Internacional).
 * Cada produto aparece individual, com a sua própria página de vendas;
 * nada se mistura. As páginas de venda NÃO têm entrada para cá — a
 * vitrine só é alcançada pelos botões dentro do painel do administrador
 * e do painel do afiliado.
 */
export function VitrinePage({ settings }: { settings: Settings }) {
  const { t: tr, isIntl, locale, currency } = useLocale();
  const [code, setCode] = useState(
    () => affiliateSession().code || (sessionStorage.getItem("vf-vitrine-code") ?? ""),
  );
  const [input, setInput] = useState("");
  const [denied, setDenied] = useState(false);
  const [market, setMarket] = useState<"br" | "intl">(() =>
    isIntl ? "intl" : "br",
  );
  // Preço da vitrine segue a ABA: Brasil em R$; Internacional na
  // moeda do visitante (US$/€), ou US$ para quem abre do Brasil.
  // Comissão/ganho do afiliado são conta interna em R$ (fmtBRL).
  // A aba manda no idioma dos cartões/rodapé: Internacional aberta do
  // Brasil sai em inglês (Espanha em espanhol, Portugal em português
  // com €), nunca com categoria/botão/rodapé em português do Brasil.
  const displayLocale: Locale =
    market === "intl"
      ? locale === "es"
        ? "es"
        : locale === "pt" && currency === "EUR"
          ? "pt"
          : "en"
      : locale;
  const dt = (key: string, vars?: Record<string, string | number>) =>
    translate(displayLocale, key, vars);
  const categoryLabel = (slug: string, fallback: string) => {
    const c = settings.storeCategories?.find((x) => x.slug === slug);
    if (!c) return fallback;
    return displayLocale === "en" ? c.nameEn : displayLocale === "es" ? c.nameEs : c.namePt;
  };
  const money = (cents: number) =>
    formatMoney(
      locale,
      cents,
      settings.usdRate,
      market === "br" ? "BRL" : currency === "BRL" ? "USD" : currency,
      settings.eurPerUsd ?? 0.92,
    );
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [copiedSlug, setCopiedSlug] = useState("");

  const vitrine = useQuery({
    queryKey: ["vitrine", code, market],
    queryFn: () => api.getVitrine({ accessCode: code, market, sessionToken: affiliateSession().code === code.trim().toUpperCase() ? affiliateSession().token : "" }),
    enabled: code.trim().length >= 1,
  });

  const authorized = vitrine.data?.authorized === true;
  const isAffiliate = vitrine.data?.role === "afiliado";
  const affiliateCode = vitrine.data?.affiliateCode ?? "";
  const allProducts = vitrine.data?.products ?? [];
  const categories = Array.from(
    new Map(
      allProducts
        .filter((p) => p.categorySlug)
        .map((p) => [p.categorySlug, categoryLabel(p.categorySlug, p.categoryName || p.categorySlug)]),
    ).entries(),
  );
  const norm = (v: string) =>
    v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const visibleProducts = allProducts.filter((p) => {
    if (category && p.categorySlug !== category) return false;
    const q = norm(search.trim());
    if (!q) return true;
    return norm(`${p.title} ${p.titleEn} ${p.categoryName}`).includes(q);
  });
  const copyLink = async (slug: string, href: string) => {
    const url = `${window.location.origin}${window.location.pathname}${href}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopiedSlug(slug);
    window.setTimeout(() => setCopiedSlug(""), 2500);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = input.trim();
    if (!v) return;
    setDenied(false);
    sessionStorage.setItem("vf-vitrine-code", v);
    setCode(v);
  };

  const exit = () => {
    sessionStorage.removeItem("vf-vitrine-code");
    setCode("");
    setInput("");
    setDenied(false);
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => go("#/")}
            aria-label={tr("vitrine.backBrushAria")}
          >
            <Logo height={42} />
          </button>
          {authorized && (
            <button
              type="button"
              onClick={exit}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-red-600"
            >
              {tr("vitrine.exit")}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-10 pt-5">
        <h1 className="font-display flex items-center gap-2 text-2xl font-black">
          <LayoutGrid size={24} className="text-[var(--accent)]" /> {tr("vitrine.title")}
        </h1>
        <p className="mt-1 max-w-2xl text-[15px] text-[var(--dim)]">
          {tr("vitrine.sub")}
        </p>

        {!code && (
          <form
            onSubmit={submit}
            className="mx-auto mt-8 max-w-md rounded-2xl bg-[var(--surface)] p-6 shadow-sm"
          >
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">
              <Lock size={26} />
            </span>
            <h2 className="font-display mt-3 text-center text-lg font-black">
              {tr("vitrine.gateTitle")}
            </h2>
            <p className="mt-1 text-center text-sm text-[var(--dim)]">
              {tr("vitrine.gateText")}
            </p>
            <div className="mt-5">
              <label htmlFor="vitrine-code" className="mb-1 block text-sm font-semibold">
                {tr("vitrine.codeLabel")}
              </label>
              <input {...FIELDS.getVitrine.accessCode}
                id="vitrine-code"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={tr("vitrine.codePlaceholder")}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center text-[15px] uppercase outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
              />
            </div>
            <button
              type="submit"
              disabled={!input.trim()}
              className="font-display mt-4 flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] font-black uppercase text-white disabled:opacity-50"
            >
              {tr("vitrine.enter")}
            </button>
          </form>
        )}

        {code && vitrine.isPending && (
          <p className="py-10 text-center text-[var(--dim)]">
            {tr("vitrine.loading")}
          </p>
        )}

        {code && vitrine.data && !authorized && (
          <div className="mx-auto mt-8 max-w-md rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
            <p className="font-display font-extrabold">{tr("vitrine.deniedTitle")}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tr("vitrine.deniedText")}
            </p>
            <button
              type="button"
              onClick={exit}
              className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
            >
              {tr("vitrine.tryOther")}
            </button>
          </div>
        )}

        {denied && !authorized && (
          <p role="alert" className="mt-4 text-center text-sm font-semibold text-red-600">
            {tr("vitrine.codeUnknown")}
          </p>
        )}

        {authorized && vitrine.data && (
          <>
            <p className="mt-4 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm font-semibold">
              {isAffiliate
                ? dt("vitrine.asAffiliate", { code: affiliateCode })
                : dt("vitrine.asOwner")}
            </p>

            {/* Abas dos dois mercados: Brasil e Internacional, sem misturar. */}
            <div
              className="mt-5 grid grid-cols-2 gap-2"
              role="group"
              aria-label={`${dt("vitrine.tabBR")} / ${dt("vitrine.tabIntl")}`}
            >
              {(
                [
                  { id: "br", label: dt("vitrine.tabBR") },
                  { id: "intl", label: dt("vitrine.tabIntl") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={market === tab.id}
                  onClick={() => setMarket(tab.id)}
                  className={`font-display min-h-12 rounded-full px-4 text-sm font-extrabold sm:text-base ${
                    market === tab.id
                      ? "bg-[var(--accent)] text-white"
                      : "border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-5 space-y-3">
              <label className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1 shadow-sm">
                <Search size={18} className="shrink-0 text-[var(--dim)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={dt("vitrine.searchPh")}
                  aria-label={dt("vitrine.searchPh")}
                  className="min-h-11 w-full bg-transparent text-[15px] outline-none"
                />
              </label>
              <div className="flex flex-wrap gap-2" role="group" aria-label={dt("vitrine.allCategories")}>
                <button
                  type="button"
                  aria-pressed={category === ""}
                  onClick={() => setCategory("")}
                  className={`min-h-11 rounded-full px-4 text-sm font-bold ${category === "" ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
                >
                  {dt("vitrine.allCategories")}
                </button>
                {categories.map(([slug, name]) => (
                  <button
                    key={slug}
                    type="button"
                    aria-pressed={category === slug}
                    onClick={() => setCategory(category === slug ? "" : slug)}
                    className={`min-h-11 rounded-full px-4 text-sm font-bold ${category === slug ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <p className="text-sm font-semibold text-[var(--dim)]">
                {dt("vitrine.countLine", { n: visibleProducts.length })}
              </p>
            </div>

            {vitrine.data.products.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center shadow-sm">
                <Store size={30} className="mx-auto text-[var(--dim)]" />
                <p className="font-display mt-2 font-extrabold">
                  {dt("vitrine.emptyTitle")}
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {market === "intl" ? dt("vitrine.emptyIntl") : dt("vitrine.emptyBR")}
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {dt("vitrine.emptyText")}
                </p>
              </div>
            ) : (
              visibleProducts.length === 0 ? (
              <p className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center font-semibold text-[var(--dim)] shadow-sm">
                {dt("vitrine.noResults")}
              </p>
              ) : (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {visibleProducts.map((p) => {
                  const href =
                    p.slug === "escova"
                      ? affiliateCode
                        ? `#/escova?ref=${affiliateCode}`
                        : "#/escova"
                      : affiliateCode
                        ? `#/produto/${p.slug}?ref=${affiliateCode}`
                        : `#/produto/${p.slug}`;
                  const dispTitle =
                    displayLocale !== "pt" && p.titleEn ? p.titleEn : p.title;
                  const dispPrice =
                    (market === "intl" && p.priceUsdCents > 0
                      ? Math.round(p.priceUsdCents * settings.usdRate)
                      : p.salePriceCents) +
                    (p.slug === "escova" ? brushIntlIncludedCents(settings, market === "intl") : 0);
                  return (
                    <article
                      key={p.slug}
                      className="flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => go(href)}
                        aria-label={dt("vitrine.openSaleAria", { title: dispTitle })}
                        className="block text-left"
                      >
                        <span className="relative block">
                          {p.photo ? (
                            <img
                              src={resolveMedia(p.photo)}
                              alt={dispTitle}
                              className="aspect-square w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="flex aspect-square w-full items-center justify-center bg-[var(--space-surface-alt)] text-[var(--dim)]">
                              <Store size={30} />
                            </span>
                          )}
                          {isAffiliate && p.inShowcase && (
                            <span className="absolute left-2 top-2 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-black uppercase text-white">
                              ✓ {dt("vitrine.inShowcase")}
                            </span>
                          )}
                          {isAffiliate && p.paused && (
                            <span className="absolute right-2 top-2 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-black uppercase text-white">
                              {dt("vitrine.pausedBadge")}
                            </span>
                          )}
                        </span>
                        <span className="block p-3">
                          {p.categoryName && (
                            <span className="mb-1 inline-block rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[11px] font-bold text-[var(--accent)]">
                              {categoryLabel(p.categorySlug, p.categoryName)}
                            </span>
                          )}
                          <span className="line-clamp-2 block text-sm font-bold leading-snug">
                            {dispTitle}
                          </span>
                          {p.rating && (
                            <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--dim)]">
                              <Star size={12} className="fill-amber-400 text-amber-400" />
                              {p.rating}
                              {p.reviewsCount > 0
                                ? ` · ${dt("vitrine.reviewsSupplier", { n: p.reviewsCount })}`
                                : ""}
                            </span>
                          )}
                          {p.compareAtCents > p.salePriceCents && (
                            <span className="mt-1.5 block text-xs text-[var(--dim)]">
                              {dt("vitrine.fromPrice")} <s>{money(p.compareAtCents)}</s>
                            </span>
                          )}
                          <span className="font-display block text-lg font-black">
                            {money(dispPrice)}
                          </span>
                          {isAffiliate && p.salePriceCents !== p.basePriceCents && (
                            <span className="block text-xs font-semibold text-[var(--dim)]">
                              {dt("vitrine.basePrice", {
                                v: money(p.basePriceCents),
                                v2: money(p.salePriceCents - p.basePriceCents),
                              })}
                            </span>
                          )}
                        </span>
                      </button>
                      {p.marketReferenceCents > p.salePriceCents && (
                        <p className="px-3 pb-1 text-xs font-semibold text-[var(--dim)]">
                          {dt("vitrine.marketRef", { v: money(p.marketReferenceCents) })}
                        </p>
                      )}
                      {isAffiliate && p.economics && (
                        <p className="px-3 pb-1 text-xs font-extrabold text-emerald-700">
                          {p.economics.commissionPercent > 0
                            ? dt("vitrine.commissionLine", {
                                p: p.economics.commissionPercent,
                                comm: fmtBRL(p.economics.commissionCents),
                              })
                            : dt("vitrine.commissionFixedLine", {
                                comm: fmtBRL(p.economics.commissionCents),
                              })}
                        </p>
                      )}
                      {isAffiliate && p.economics && (
                        <p className="mt-auto flex items-start gap-1.5 px-3 pb-3 text-xs font-semibold text-emerald-700">
                          <PiggyBank size={14} className="mt-0.5 shrink-0" />
                          {dt("vitrine.gainLine", {
                            gain: fmtBRL(p.economics.gainWithCouponCents),
                            sale: fmtBRL(p.economics.saleWithCouponCents),
                            p: p.economics.commissionPercent,
                            comm: fmtBRL(p.economics.commissionWithCouponCents),
                            f: p.economics.feePercent,
                            fee: fmtBRL(p.economics.feeWithCouponCents),
                          })}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => go(href)}
                        className="font-display mx-3 mb-2 min-h-11 rounded-full bg-[var(--accent)] text-sm font-extrabold text-white"
                      >
                        {dt("vitrine.seePage")}
                      </button>
                      {isAffiliate && (
                        <button
                          type="button"
                          onClick={() => void copyLink(p.slug, href)}
                          className="font-display mx-3 mb-3 flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-[var(--accent)] text-sm font-extrabold text-[var(--accent)]"
                        >
                          {copiedSlug === p.slug ? <Check size={16} /> : <Copy size={16} />}
                          {copiedSlug === p.slug ? dt("vitrine.copied") : dt("vitrine.copyLink")}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
              )
            )}

            {isAffiliate && (
              <button
                type="button"
                onClick={() => go(`#/afiliado/${affiliateCode}`)}
                className="font-display mt-5 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[var(--accent)] font-extrabold text-[var(--accent)]"
              >
                {dt("vitrine.goPanel")}
              </button>
            )}
          </>
        )}
      </main>
      <Footer settings={settings} market={authorized ? market : undefined} localeOverride={authorized ? displayLocale : undefined} />
    </div>
  );
}
