import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  LayoutGrid,
  Link2,
  MousePointerClick,
  PiggyBank,
  Plus,
  Save,
  Search,
  ShoppingBag,
  TrendingUp,
  X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import { Footer, Logo, fmtBRL, resolveMedia } from "./lib";
import { useLocale } from "./i18n";

type AffiliateProduct = ApiResponse<
  typeof api,
  "getAffiliatePanel"
>["products"][number];

const affInputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25";
const affLabelCls = "mb-1 block text-sm font-semibold";

/**
 * Editor de UM produto no painel do afiliado: ele define o preço dele
 * (lucro em cima do preço base da loja), o título e a descrição que
 * aparecem na página de venda aberta pelo link dele. A conta de cada
 * venda (comissão %, taxa %, ganho dele e lucro do dono) é mostrada na
 * hora, com os percentuais que o dono configurou no Admin.
 */
function AffiliateProductEditor({
  code,
  product,
}: {
  code: string;
  product: AffiliateProduct;
}) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [price, setPrice] = useState(
    product.customPriceCents != null
      ? String(product.customPriceCents / 100).replace(".", ",")
      : "",
  );
  const [title, setTitle] = useState(product.customTitle);
  const [description, setDescription] = useState(product.customDescription);
  const [msg, setMsg] = useState("");
  // Mídia própria do afiliado (só a cópia dele): fotos, imagem de
  // descrição e Antes/Depois. Vazio = usa os do produto do dono. A
  // escova não tem edição de mídia aqui: a página principal é da loja.
  const isCatalog = product.slug !== "escova";
  const [photos, setPhotos] = useState<string[]>(product.customPhotos);
  const [newPhotoUrl, setNewPhotoUrl] = useState("");
  const [descImage, setDescImage] = useState(product.customDescriptionImage);
  const [beforeUrl, setBeforeUrl] = useState(product.customBeforeAfter?.before ?? "");
  const [afterUrl, setAfterUrl] = useState(product.customBeforeAfter?.after ?? "");

  const parsedPrice = (() => {
    const v = Number(price.replace(/\./g, "").replace(",", "."));
    return price.trim() && Number.isFinite(v) && v > 0
      ? Math.round(v * 100)
      : null;
  })();
  const salePrice = parsedPrice ?? product.basePriceCents;
  const commPct = product.economics.commissionPercent;
  const feePct = product.economics.feePercent;
  const commission = Math.round((salePrice * commPct) / 100);
  const fee = Math.round((salePrice * feePct) / 100);
  const markup = salePrice - product.basePriceCents;
  const gain = Math.max(0, markup + commission - fee);
  const ownerProfit = salePrice - fee - gain;

  const link =
    product.slug === "escova"
      ? `#/?ref=${code}`
      : `#/produto/${product.slug}?ref=${code}`;

  const save = useMutation({
    mutationFn: () =>
      api.saveAffiliateProduct({
        code,
        productSlug: product.slug,
        customPriceCents: parsedPrice,
        customTitle: title,
        customDescription: description,
        customPhotos: isCatalog ? photos.filter((u) => u.trim().length > 0) : [],
        customDescriptionImage: isCatalog ? descImage.trim() : "",
        customBeforeAfter:
          isCatalog && (beforeUrl.trim() || afterUrl.trim())
            ? { before: beforeUrl.trim(), after: afterUrl.trim() }
            : undefined,
      }),
    onSuccess: () => {
      setMsg("Salvo! Seu preço e seus textos já valem no seu link.");
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
      void queryClient.invalidateQueries({ queryKey: ["vitrine"] });
    },
    onError: (e) =>
      setMsg(e instanceof Error ? e.message : "Erro ao salvar."),
  });

  return (
    <article className="rounded-2xl border border-[var(--border)] p-4">
      <div className="flex items-start gap-3">
        {product.photo ? (
          <img
            src={resolveMedia(product.photo)}
            alt={product.title}
            className="h-16 w-16 shrink-0 rounded-lg object-cover"
            loading="lazy"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="font-display font-extrabold leading-snug">
            {product.title}
          </p>
          <p className="text-sm text-[var(--dim)]">
            Preço base da loja: <strong>{fmtBRL(product.basePriceCents)}</strong>
            {product.supplier ? ` · ${product.supplier}` : ""}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <span className="mb-1 block text-sm font-semibold">
          Seu link de venda deste produto
        </span>
        <CopyField text={link} label={`Copiar link de venda de ${product.title}`} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`aff-price-${product.slug}`} className={affLabelCls}>
            Seu preço de venda (R$) — seu lucro em cima
          </label>
          <input
            id={`aff-price-${product.slug}`}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder={String(product.basePriceCents / 100).replace(".", ",")}
            className={affInputCls}
          />
          <p className="mt-1 text-xs text-[var(--dim)]">
            Vazio = preço base da loja ({fmtBRL(product.basePriceCents)}).
            Acima dele, a diferença é 100% sua.
          </p>
        </div>
        <div>
          <label htmlFor={`aff-title-${product.slug}`} className={affLabelCls}>
            Seu título (opcional)
          </label>
          <input {...FIELDS.saveAffiliateProduct.customTitle}
            id={`aff-title-${product.slug}`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={product.title}
            className={affInputCls}
          />
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor={`aff-desc-${product.slug}`} className={affLabelCls}>
          Sua descrição (opcional)
        </label>
        <textarea {...FIELDS.saveAffiliateProduct.customDescription}
          id={`aff-desc-${product.slug}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder={
            product.baseDescription || "Escreva a sua descrição para este produto…"
          }
          className={affInputCls}
        />
      </div>

      {isCatalog && (
        <div className="mt-4 space-y-4 rounded-xl bg-[var(--space-surface-alt)] p-4">
          <div>
            <span className={affLabelCls}>{t("aff.photosTitle")}</span>
            <p className="text-xs text-[var(--dim)]">{t("aff.photosNote")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(photos.length > 0 ? photos : product.basePhotos).map((u, i) => (
                <span key={`${i}-${u}`} className="relative">
                  <img src={resolveMedia(u)} alt="" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />
                  {photos.length > 0 && (
                    <button
                      type="button"
                      aria-label={`Remover foto ${i + 1}`}
                      onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white"
                    >
                      <X size={13} />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
                placeholder={t("aff.addPhoto")}
                className={`${affInputCls} flex-1`}
              />
              <button
                type="button"
                disabled={!newPhotoUrl.trim()}
                onClick={() => {
                  setPhotos([
                    ...(photos.length > 0 ? photos : product.basePhotos),
                    newPhotoUrl.trim(),
                  ]);
                  setNewPhotoUrl("");
                }}
                className="font-display flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
              >
                <Plus size={15} /> {t("aff.addPhoto")}
              </button>
            </div>
            {photos.length > 0 && (
              <button
                type="button"
                onClick={() => setPhotos([])}
                className="mt-2 text-sm font-semibold text-[var(--accent)] underline underline-offset-2"
              >
                Voltar a usar as fotos do dono
              </button>
            )}
          </div>
          <div>
            <label htmlFor={`aff-descimg-${product.slug}`} className={affLabelCls}>
              {t("aff.descImage")}
            </label>
            <input
              id={`aff-descimg-${product.slug}`}
              value={descImage}
              onChange={(e) => setDescImage(e.target.value)}
              placeholder={product.baseDescriptionImage || "https://…"}
              className={affInputCls}
            />
          </div>
          <div>
            <span className={affLabelCls}>{t("aff.beforeAfter")}</span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`aff-before-${product.slug}`} className="mb-1 block text-xs font-semibold text-[var(--dim)]">
                  {t("aff.before")}
                </label>
                <input
                  id={`aff-before-${product.slug}`}
                  value={beforeUrl}
                  onChange={(e) => setBeforeUrl(e.target.value)}
                  placeholder={product.baseBeforeAfter?.before || "https://…"}
                  className={affInputCls}
                />
              </div>
              <div>
                <label htmlFor={`aff-after-${product.slug}`} className="mb-1 block text-xs font-semibold text-[var(--dim)]">
                  {t("aff.after")}
                </label>
                <input
                  id={`aff-after-${product.slug}`}
                  value={afterUrl}
                  onChange={(e) => setAfterUrl(e.target.value)}
                  placeholder={product.baseBeforeAfter?.after || "https://…"}
                  className={affInputCls}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm leading-relaxed">
        <p className="font-display font-extrabold">
          Conta de cada venda deste produto (no seu preço de{" "}
          {fmtBRL(salePrice)})
        </p>
        <ul className="mt-1.5 space-y-0.5">
          <li>
            Seu adicional de preço: <strong>{fmtBRL(markup)}</strong>
          </li>
          <li>
            Sua comissão: {commPct}% = <strong>{fmtBRL(commission)}</strong>
          </li>
          <li>
            Taxa descontada: {feePct}% ={" "}
            <strong>− {fmtBRL(fee)}</strong>
          </li>
          <li className="text-emerald-700">
            Seu ganho por venda: <strong>{fmtBRL(gain)}</strong>
          </li>
          <li className="text-[var(--dim)]">
            Lucro do dono por venda: {fmtBRL(ownerProfit)}
          </li>
        </ul>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
        >
          <Save size={16} /> {save.isPending ? "Salvando…" : "Salvar meu preço"}
        </button>
        {msg && (
          <p className="text-sm font-semibold text-emerald-700">{msg}</p>
        )}
      </div>
    </article>
  );
}

const FIELDS = actionFields<typeof Actions>();

function go(hash: string) {
  window.location.hash = hash;
}

function CopyField({ text, label }: { text: string; label: string }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-lg bg-[var(--space-surface-alt)] px-3 py-2.5 text-sm font-bold">
        {text}
      </code>
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
        className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-sm font-bold text-white"
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
        {copied ? t("common.copied") : t("common.copy")}
      </button>
    </div>
  );
}

const ORDER_STATUS_KEY: Record<string, string> = {
  pendente: "track.stage0",
  confirmado: "track.stage1",
  preparacao: "track.stage2",
  enviado: "track.stage3",
  entregue: "track.stage4",
};

export function AffiliatePage({ initialCode }: { initialCode: string }) {
  const { t, money, dateTime } = useLocale();
  const [codeInput, setCodeInput] = useState(initialCode);
  const [code, setCode] = useState(initialCode);
  const panel = useQuery({
    queryKey: ["affiliate-panel", code],
    queryFn: () => api.getAffiliatePanel({ code }),
    enabled: code.trim().length >= 2,
  });
  const aff = panel.data?.affiliate ?? null;
  const linkFragment = aff ? `#/?ref=${aff.code}` : "";

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <button type="button" onClick={() => go("#/")} aria-label={t("common.backToStoreAria")}>
            <Logo height={42} />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => go("#/vitrine")}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
            >
              <LayoutGrid size={17} /> <span className="hidden sm:inline">{t("common.vitrine")}</span>
            </button>
            <button
              type="button"
              onClick={() => go("#/")}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
            >
              {t("common.backToStore")}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-10 pt-5">
        <h1 className="font-display text-2xl font-black">{t("aff.title")}</h1>
        <p className="mt-1 text-[15px] text-[var(--dim)]">
          {t("aff.subtitle")}
        </p>

        <form
          className="mt-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setCode(codeInput.trim().toUpperCase());
          }}
        >
          <label htmlFor="aff-code" className="sr-only">
            {t("aff.codeLabel")}
          </label>
          <input {...FIELDS.getAffiliatePanel.code}
            id="aff-code"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder={t("aff.codePh")}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] uppercase outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
          />
          <button
            type="submit"
            disabled={panel.isFetching || codeInput.trim().length < 2}
            className="font-display flex shrink-0 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 font-bold text-white disabled:opacity-50"
          >
            <Search size={18} /> {t("aff.viewPanel")}
          </button>
        </form>

        <p className="mt-3 text-center text-sm text-[var(--dim)]">
          <button
            type="button"
            onClick={() => go("#/afiliado/cadastro")}
            className="font-semibold text-[var(--accent)] underline underline-offset-2"
          >
            {t("aff.becomeAffiliate")}
          </button>
        </p>

        {panel.isPending && code && (
          <p className="py-8 text-center text-[var(--dim)]">{t("aff.loading")}</p>
        )}
        {panel.isError && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {t("aff.loadError")}
          </p>
        )}
        {panel.data && !aff && (
          <div className="mt-6 rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
            <p className="font-display font-extrabold">{t("aff.notFoundTitle")}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {t("aff.notFoundText")}
            </p>
            <button
              type="button"
              onClick={() => go("#/afiliado/cadastro")}
              className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-5 font-bold text-white"
            >
              {t("aff.becomeAffiliate")}
            </button>
          </div>
        )}

        {aff && panel.data && (
          <div className="mt-6 space-y-4">
            <section className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("aff.linkSectionAria")}>
              <p className="font-display text-lg font-extrabold">
                {t("aff.hello", { name: aff.name.split(" ")[0] ?? "" })}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--dim)]">
                <Link2 size={15} className="text-[var(--accent)]" />
                {t("aff.linkIntro")}
              </p>
              <div className="mt-3">
                <CopyField text={linkFragment} label={t("aff.copyLinkAria")} />
              </div>
              <p className="mt-2 text-sm text-[var(--dim)]">
                {t("aff.linkExample", { link: linkFragment })}{" "}
                <strong>{aff.code}</strong> · {t("aff.commissionWord", { p: aff.commissionPercent })}
              </p>
              {!aff.active && (
                <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
                  {t("aff.paused")}
                </p>
              )}
            </section>

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={t("aff.statsAria")}>
              {[
                { icon: MousePointerClick, label: t("aff.statClicks"), value: String(aff.clicks) },
                { icon: ShoppingBag, label: t("aff.statSales"), value: String(panel.data.totals.salesCount) },
                { icon: TrendingUp, label: t("aff.statSold"), value: money(panel.data.totals.revenueCents) },
                { icon: PiggyBank, label: t("aff.statCommission"), value: money(panel.data.totals.commissionCents) },
              ].map((c) => (
                <div key={c.label} className="rounded-2xl bg-[var(--surface)] p-4 text-center shadow-sm">
                  <c.icon size={24} className="mx-auto text-[var(--accent)]" />
                  <p className="font-display mt-2 text-lg font-black leading-tight">{c.value}</p>
                  <p className="text-xs font-semibold text-[var(--dim)]">{c.label}</p>
                </div>
              ))}
            </section>

            {panel.data.products.length > 0 && (
              <section
                className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm"
                aria-label="Meus produtos e meus preços"
              >
                <h2 className="font-display text-lg font-extrabold">
                  Meus produtos e meus preços
                </h2>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Aqui é o SEU painel: só você muda o seu preço, o seu título,
                  a sua descrição, as suas fotos, a sua imagem de descrição e
                  o seu Antes e Depois de cada produto — nem o dono muda isso
                  por você, e nada do que você muda aqui altera o produto do
                  dono. Comissão de {aff.commissionPercent}% e taxa de{" "}
                  {aff.feePercent}% por venda, definidas pelo dono no Admin.
                  Você também tem acesso à vitrine completa da loja pelo
                  botão Vitrine aqui no topo do seu painel.
                </p>
                <div className="mt-4 space-y-4">
                  {panel.data.products.map((p) => (
                    <AffiliateProductEditor
                      key={p.slug}
                      code={aff.code}
                      product={p}
                    />
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("aff.salesAria")}>
              <h2 className="font-display text-lg font-extrabold">{t("aff.salesTitle")}</h2>
              {panel.data.sales.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--dim)]">
                  {t("aff.salesEmpty")}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {panel.data.sales.map((sale) => (
                    <li key={sale.code} className="flex flex-wrap items-center gap-2 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-display font-extrabold">{sale.code}</p>
                        <p className="text-xs text-[var(--dim)]">
                          {dateTime(sale.createdAt)} · {ORDER_STATUS_KEY[sale.status] ? t(ORDER_STATUS_KEY[sale.status] ?? "") : sale.status}
                        </p>
                      </div>
                      <p className="text-sm font-semibold">{money(sale.totalCents)}</p>
                      <p className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700">
                        + {money(sale.commissionCents)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
