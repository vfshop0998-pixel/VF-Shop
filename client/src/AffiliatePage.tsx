import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Copy,
  Download,
  LayoutGrid,
  Link2,
  MousePointerClick,
  Pencil,
  PiggyBank,
  Plus,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import { Footer, Logo, fmtBRL, resolveMedia } from "./lib";
import { useLocale } from "./i18n";
import { validateAdPixels, type AdPixels } from "./pixels";
import {
  VisualEditor,
  emptyVisualData,
  type VisualCaps,
  type VisualProductData,
} from "./VisualEditor";
import { AssistantBox } from "./AssistantBox";

/** Editor visual do afiliado: os mesmos blocos do dono, sem mercado/
 * comissão (isso é do Flavio). Só a cópia dele muda. */
const AFFILIATE_VISUAL_CAPS: VisualCaps = {
  priceUsd: true,
  english: true,
  badges: true,
  category: true,
  video: true,
  specs: true,
  variations: true,
  blocks: true,
  reviews: true,
  tiers: true,
  freeShipping: true,
  beforeAfter: true,
  descriptionImage: true,
};

function cleanVisualAff(d: VisualProductData): VisualProductData {
  return {
    ...d,
    title: d.title.trim(),
    photos: d.photos.filter((u) => u.trim()).slice(0, 20),
    specs: d.specs.filter((x) => x.label.trim() && x.value.trim()),
    specsEn: d.specsEn.filter((x) => x.label.trim() && x.value.trim()),
    variations: d.variations
      .filter((v) => v.name.trim() && v.options.some((o) => o.label.trim()))
      .map((v) => ({
        name: v.name.trim(),
        options: v.options.filter((o) => o.label.trim()),
      })),
    variationsEn: d.variationsEn
      .filter((v) => v.name.trim() && v.options.some((o) => o.label.trim()))
      .map((v) => ({
        name: v.name.trim(),
        options: v.options.filter((o) => o.label.trim()),
      })),
    descriptionBlocks: d.descriptionBlocks.filter((b) => b.content.trim()),
    descriptionBlocksEn: d.descriptionBlocksEn.filter((b) =>
      b.content.trim(),
    ),
    badges: d.badges.map((b) => b.trim()).filter(Boolean).slice(0, 10),
    importedReviews: d.importedReviews.filter(
      (r) => r.name.trim() && r.body.trim(),
    ),
  };
}

const sameJson = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

type AffiliateProduct = ApiResponse<
  typeof api,
  "getAffiliatePanel"
>["products"][number];

type AffiliateImport = ApiResponse<
  typeof api,
  "getAffiliatePanel"
>["imports"][number];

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
  // Página dele em inglês (vender na gringa pelo link dele).
  const [titleEn, setTitleEn] = useState(product.customTitleEn ?? "");
  const [descriptionEn, setDescriptionEn] = useState(
    product.customDescriptionEn ?? "",
  );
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
  // Editor visual da cópia dele: clicar no produto abre a página
  // montada editável bloco a bloco (só vale no link dele).
  const [visualOpen, setVisualOpen] = useState(false);

  const parsedPrice = (() => {
    const v = Number(price.replace(/\./g, "").replace(",", "."));
    return price.trim() && Number.isFinite(v) && v > 0
      ? Math.round(v * 100)
      : null;
  })();
  const salePrice = parsedPrice ?? product.basePriceCents;
  const commPct = product.economics.commissionPercent;
  const feePct = product.economics.feePercent;
  // Comissão deste produto: fixa em R$ (valor por unidade, não muda com
  // o preço) ou % da venda. Sem comissão por produto, vale a % geral.
  const commission =
    product.commissionType === "fixed" && product.commissionValue > 0
      ? product.commissionValue
      : Math.round((salePrice * commPct) / 100);
  const fee = Math.round((salePrice * feePct) / 100);
  const markup = salePrice - product.basePriceCents;
  const gain = Math.max(0, markup + commission - fee);
  const ownerProfit = salePrice - fee - gain;

  const link =
    product.slug === "escova"
      ? `#/escova?ref=${code}`
      : `#/produto/${product.slug}?ref=${code}`;

  const save = useMutation({
    mutationFn: () =>
      api.saveAffiliateProduct({
        code,
        productSlug: product.slug,
        customPriceCents: parsedPrice,
        customTitle: title,
        customDescription: description,
        customTitleEn: titleEn,
        customDescriptionEn: descriptionEn,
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

  const saveVisualCopy = async (raw: VisualProductData) => {
          const d = cleanVisualAff(raw);
          const pg = product.page;
          // Campo igual ao do dono volta a herdar dele (vazio/null);
          // campo diferente vira personalização só da cópia dele.
          await api.saveAffiliateProduct({
            code,
            productSlug: product.slug,
            customPriceCents:
              d.priceCents !== product.basePriceCents && d.priceCents > 0
                ? d.priceCents
                : null,
            customTitle: d.title !== product.title ? d.title : "",
            customDescription:
              d.description !== product.baseDescription
                ? d.description
                : "",
            customTitleEn:
              d.titleEn !== product.baseTitleEn ? d.titleEn : "",
            customDescriptionEn:
              d.descriptionEn !== product.baseDescriptionEn
                ? d.descriptionEn
                : "",
            customPhotos: sameJson(d.photos, product.basePhotos)
              ? []
              : d.photos,
            customDescriptionImage:
              d.descriptionImage !== product.baseDescriptionImage
                ? d.descriptionImage
                : "",
            customBeforeAfter: sameJson(
              d.beforeAfter,
              product.baseBeforeAfter,
            )
              ? { before: "", after: "" }
              : (d.beforeAfter ?? { before: "", after: "" }),
            customSubtitle:
              d.subtitle !== pg.subtitle ? d.subtitle : "",
            customSubtitleEn:
              d.subtitleEn !== pg.subtitleEn ? d.subtitleEn : "",
            customCompareAtCents:
              d.compareAtCents !== product.compareAtCents
                ? d.compareAtCents
                : null,
            customPriceUsdCents:
              d.priceUsdCents !== pg.priceUsdCents
                ? d.priceUsdCents
                : null,
            customCompareAtUsdCents:
              d.compareAtUsdCents !== pg.compareAtUsdCents
                ? d.compareAtUsdCents
                : null,
            customVideoUrl: d.videoUrl !== pg.videoUrl ? d.videoUrl : "",
            customBadges: sameJson(d.badges, pg.badges) ? [] : d.badges,
            customCategory:
              d.category !== pg.category ? d.category : "",
            customSpecs: sameJson(d.specs, pg.specs) ? [] : d.specs,
            customSpecsEn: sameJson(d.specsEn, pg.specsEn)
              ? []
              : d.specsEn,
            customVariations: sameJson(d.variations, pg.variations)
              ? []
              : d.variations,
            customVariationsEn: sameJson(
              d.variationsEn,
              pg.variationsEn,
            )
              ? []
              : d.variationsEn,
            customDescriptionBlocks: sameJson(
              d.descriptionBlocks,
              pg.descriptionBlocks,
            )
              ? []
              : d.descriptionBlocks,
            customDescriptionBlocksEn: sameJson(
              d.descriptionBlocksEn,
              pg.descriptionBlocksEn,
            )
              ? []
              : d.descriptionBlocksEn,
            customImportedReviews: sameJson(
              d.importedReviews,
              pg.importedReviews,
            )
              ? []
              : d.importedReviews,
            customQuantityTiers: sameJson(
              d.quantityTiers,
              pg.quantityTiers,
            )
              ? []
              : d.quantityTiers,
            customFreeShipping:
              d.freeShipping === pg.freeShipping
                ? ""
                : d.freeShipping
                  ? "1"
                  : "0",
          });
          void queryClient.invalidateQueries({
            queryKey: ["affiliate-panel"],
          });
          void queryClient.invalidateQueries({ queryKey: ["vitrine"] });
  };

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
      {isCatalog && (
        <button
          type="button"
          onClick={() => setVisualOpen(true)}
          className="font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white"
        >
          <Pencil size={17} /> Abrir minha página editável
        </button>
      )}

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
      <div className="mt-4 rounded-xl border border-[var(--border)] p-3">
        <p className="text-sm font-extrabold">Sua página em inglês (vender na gringa)</p>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          Quem abre seu link de fora do Brasil vê a página em inglês, com
          preço em dólar e PayPal. Vazio = usa o texto em inglês da loja.
        </p>
        <div className="mt-2 space-y-3">
          <div>
            <label htmlFor={`aff-title-en-${product.slug}`} className={affLabelCls}>
              Seu título em inglês (opcional)
            </label>
            <input
              id={`aff-title-en-${product.slug}`}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder={product.baseTitleEn || product.title}
              className={affInputCls}
            />
          </div>
          <div>
            <label htmlFor={`aff-desc-en-${product.slug}`} className={affLabelCls}>
              Sua descrição em inglês (opcional)
            </label>
            <textarea
              id={`aff-desc-en-${product.slug}`}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              rows={3}
              placeholder={product.baseDescriptionEn || "Write your description in English…"}
              className={affInputCls}
            />
          </div>
        </div>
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
            Sua comissão:{" "}
            {product.commissionType === "fixed" && product.commissionValue > 0 ? (
              <>valor fixo de <strong>{fmtBRL(commission)}</strong> por venda</>
            ) : (
              <>{commPct}% = <strong>{fmtBRL(commission)}</strong></>
            )}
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
      {visualOpen && isCatalog && (
        <VisualEditor
          key={product.slug}
          heading="Minha página editável"
          note="Tudo que você mudar aqui só aparece no seu link de venda."
          initial={emptyVisualData({
            title: product.customTitle || product.title,
            subtitle: product.custom.subtitle || product.page.subtitle,
            description: product.customDescription || product.baseDescription,
            titleEn: product.customTitleEn || product.baseTitleEn,
            subtitleEn:
              product.custom.subtitleEn || product.page.subtitleEn,
            descriptionEn:
              product.customDescriptionEn || product.baseDescriptionEn,
            priceCents: product.customPriceCents ?? product.basePriceCents,
            compareAtCents:
              product.custom.compareAtCents ?? product.compareAtCents,
            priceUsdCents:
              product.custom.priceUsdCents ?? product.page.priceUsdCents,
            compareAtUsdCents:
              product.custom.compareAtUsdCents ??
              product.page.compareAtUsdCents,
            photos:
              product.customPhotos.length > 0
                ? [...product.customPhotos]
                : [...product.basePhotos],
            videoUrl: product.custom.videoUrl || product.page.videoUrl,
            descriptionImage:
              product.customDescriptionImage || product.baseDescriptionImage,
            beforeAfter:
              product.customBeforeAfter ?? product.baseBeforeAfter,
            specs: structuredClone(
              product.custom.specs.length > 0
                ? product.custom.specs
                : product.page.specs,
            ),
            specsEn: structuredClone(
              product.custom.specsEn.length > 0
                ? product.custom.specsEn
                : product.page.specsEn,
            ),
            variations: structuredClone(
              product.custom.variations.length > 0
                ? product.custom.variations
                : product.page.variations,
            ),
            variationsEn: structuredClone(
              product.custom.variationsEn.length > 0
                ? product.custom.variationsEn
                : product.page.variationsEn,
            ),
            descriptionBlocks: structuredClone(
              product.custom.descriptionBlocks.length > 0
                ? product.custom.descriptionBlocks
                : product.page.descriptionBlocks,
            ),
            descriptionBlocksEn: structuredClone(
              product.custom.descriptionBlocksEn.length > 0
                ? product.custom.descriptionBlocksEn
                : product.page.descriptionBlocksEn,
            ),
            badges:
              product.custom.badges.length > 0
                ? [...product.custom.badges]
                : [...product.page.badges],
            category: product.custom.category || product.page.category,
            quantityTiers: structuredClone(
              product.custom.quantityTiers.length > 0
                ? product.custom.quantityTiers
                : product.page.quantityTiers,
            ),
            freeShipping:
              product.custom.freeShipping !== ""
                ? product.custom.freeShipping === "1"
                : product.page.freeShipping,
            importedReviews: structuredClone(
              product.custom.importedReviews.length > 0
                ? product.custom.importedReviews
                : product.page.importedReviews,
            ),
            market:
              product.page.market === "intl" || product.page.market === "both"
                ? product.page.market
                : "br",
            language:
              product.page.language === "en" ||
              product.page.language === "es"
                ? product.page.language
                : "auto",
          })}
          caps={AFFILIATE_VISUAL_CAPS}
          upload={{ kind: "affiliate", code }}
          onSave={saveVisualCopy}
          publishLabel="Salvar e publicar no meu link"
          onPublish={async (d) => {
            await saveVisualCopy(d);
            return "Publicado ✓ Sua página já está valendo no seu link.";
          }}
          onClose={() => setVisualOpen(false)}
        />
      )}
    </article>
  );
}

/**
 * Pixels próprios do afiliado (Meta, Google Ads, TikTok): ele cola os
 * IDs dele e eles só carregam nas páginas de venda abertas pelo link
 * dele (?ref=CÓDIGO), junto com os pixels da loja. Sem ID, nada é
 * carregado. Os eventos do link dele (PageView e Purchase) vão para os
 * pixels dele; os de outros afiliados nunca se misturam.
 */
function AffiliatePixelsForm({
  code,
  initial,
}: {
  code: string;
  initial: AdPixels;
}) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [meta, setMeta] = useState(initial.metaPixelId);
  const [google, setGoogle] = useState(initial.googleAdsId);
  const [tiktok, setTiktok] = useState(initial.tiktokPixelId);
  const [msg, setMsg] = useState("");
  const errors = validateAdPixels({
    metaPixelId: meta,
    googleAdsId: google,
    tiktokPixelId: tiktok,
  });
  const hasError = !!(errors.metaPixelId || errors.googleAdsId || errors.tiktokPixelId);
  const save = useMutation({
    mutationFn: () =>
      api.saveAffiliatePixels({
        code,
        metaPixelId: meta.trim(),
        googleAdsId: google.trim(),
        tiktokPixelId: tiktok.trim(),
      }),
    onSuccess: () => {
      setMsg(t("aff.pixelsSaved"));
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
    },
    onError: (e) =>
      setMsg(e instanceof Error ? e.message : t("aff.pixelsError")),
  });

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="aff-pixel-meta" className={affLabelCls}>
          {t("aff.pixelsMeta")}
        </label>
        <input
          id="aff-pixel-meta"
          value={meta}
          onChange={(e) => setMeta(e.target.value.trim())}
          placeholder="123456789012345"
          inputMode="numeric"
          className={affInputCls}
        />
        {errors.metaPixelId && (
          <p className="mt-1 text-xs font-semibold text-red-600">{errors.metaPixelId}</p>
        )}
      </div>
      <div>
        <label htmlFor="aff-pixel-google" className={affLabelCls}>
          {t("aff.pixelsGoogle")}
        </label>
        <input
          id="aff-pixel-google"
          value={google}
          onChange={(e) => setGoogle(e.target.value.trim())}
          placeholder="AW-123456789"
          className={affInputCls}
        />
        {errors.googleAdsId && (
          <p className="mt-1 text-xs font-semibold text-red-600">{errors.googleAdsId}</p>
        )}
      </div>
      <div>
        <label htmlFor="aff-pixel-tiktok" className={affLabelCls}>
          {t("aff.pixelsTiktok")}
        </label>
        <input
          id="aff-pixel-tiktok"
          value={tiktok}
          onChange={(e) => setTiktok(e.target.value.trim())}
          placeholder="C1234567890123456"
          className={affInputCls}
        />
        {errors.tiktokPixelId && (
          <p className="mt-1 text-xs font-semibold text-red-600">{errors.tiktokPixelId}</p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={save.isPending || hasError}
          onClick={() => save.mutate()}
          className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
        >
          <Save size={16} /> {save.isPending ? t("aff.pixelsSaving") : t("aff.pixelsSave")}
        </button>
        {msg && (
          <p className="text-sm font-semibold text-emerald-700">{msg}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Cupons personalizados do afiliado: ele cria um código com % de
 * desconto que só vale em pedidos feitos pelo link dele (?ref=CÓDIGO).
 * Pode limitar o cupom a um produto e ativar/desativar quando quiser.
 * O código precisa ser único na loja toda.
 */
function AffiliateCouponsSection({
  code,
  coupons,
  products,
}: {
  code: string;
  coupons: { code: string; percent: number; active: boolean; productSlug: string; affiliateCode: string }[];
  products: { slug: string; title: string }[];
}) {
  const queryClient = useQueryClient();
  const [newCode, setNewCode] = useState("");
  const [newPercent, setNewPercent] = useState("10");
  const [newProductSlug, setNewProductSlug] = useState("");
  const [msg, setMsg] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api.createAffiliateCoupon({
        affiliateCode: code,
        code: newCode.trim().toUpperCase(),
        percent: Math.round(Number(newPercent) || 0),
        productSlug: newProductSlug,
      }),
    onSuccess: () => {
      setMsg(`Cupom ${newCode.trim().toUpperCase()} criado — ele só vale em pedidos com o seu link.`);
      setNewCode("");
      setNewPercent("10");
      setNewProductSlug("");
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao criar o cupom."),
  });
  const toggle = useMutation({
    mutationFn: (c: { code: string; active: boolean }) =>
      api.setAffiliateCouponActive({ affiliateCode: code, code: c.code, active: !c.active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao mudar o cupom."),
  });
  return (
    <section className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label="Meus cupons de desconto">
      <h2 className="font-display text-lg font-extrabold">Meus cupons de desconto</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Crie um cupom com o seu código: ele só vale para quem comprar pelo seu link. Você pode
        limitar o cupom a um produto e desligar quando quiser — o desconto sai do total do pedido,
        e a sua comissão é calculada sobre o valor já com desconto.
      </p>
      <div className="mt-4 space-y-2">
        {coupons.length === 0 && (
          <p className="text-sm text-[var(--dim)]">Você ainda não criou nenhum cupom.</p>
        )}
        {coupons.map((c) => (
          <div key={c.code} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] p-3">
            <span className="font-display font-extrabold">{c.code}</span>
            <span className="text-sm font-semibold">{c.percent}% OFF</span>
            {c.productSlug ? (
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-700">
                só {products.find((p) => p.slug === c.productSlug)?.title ?? c.productSlug}
              </span>
            ) : (
              <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-0.5 text-xs font-bold text-[var(--dim)]">
                toda a loja
              </span>
            )}
            <label className="flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={c.active}
                onChange={() => toggle.mutate(c)}
                className="h-5 w-5 accent-[#0b7ab8]"
              />
              Ativo
            </label>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-[var(--space-surface-alt)] p-3">
        <div>
          <label htmlFor="aff-coupon-code" className={affLabelCls}>Código do cupom</label>
          <input
            id="aff-coupon-code"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            placeholder="EX.: MEUCUPOM10"
            className={`${affInputCls} max-w-[200px]`}
          />
        </div>
        <div>
          <label htmlFor="aff-coupon-pct" className={affLabelCls}>Desconto (%)</label>
          <input
            id="aff-coupon-pct"
            type="number"
            min={1}
            max={90}
            value={newPercent}
            onChange={(e) => setNewPercent(e.target.value)}
            className={`${affInputCls} max-w-[100px]`}
          />
        </div>
        <div>
          <label htmlFor="aff-coupon-product" className={affLabelCls}>Só para o produto (opcional)</label>
          <select
            id="aff-coupon-product"
            value={newProductSlug}
            onChange={(e) => setNewProductSlug(e.target.value)}
            className={`${affInputCls} max-w-[260px]`}
          >
            <option value="">Toda a loja</option>
            {products.map((p) => (
              <option key={p.slug} value={p.slug}>{p.title}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={!newCode.trim() || create.isPending}
          onClick={() => create.mutate()}
          className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
        >
          <Plus size={16} /> Criar cupom
        </button>
      </div>
      {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
    </section>
  );
}

/**
 * Editor de UM produto importado PELO AFILIADO: a linha já é a cópia
 * dele (preço, título, descrição, fotos, imagem de descrição e
 * Antes/Depois dele) — ele edita direto nela, sem tocar no produto do
 * dono nem no de outro afiliado. O ganho por venda é comissão − taxa
 * sobre o preço dele (não há preço base da loja aqui).
 */
function AffiliateImportEditor({
  code,
  product,
  commissionPercent,
  feePercent,
  autoOpenVisual = false,
}: {
  code: string;
  product: AffiliateImport;
  commissionPercent: number;
  feePercent: number;
  /** Acabou de clonar: abre direto a página montada editável. */
  autoOpenVisual?: boolean;
}) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [price, setPrice] = useState(
    product.priceCents > 0
      ? String(product.priceCents / 100).replace(".", ",")
      : "",
  );
  const [title, setTitle] = useState(product.title);
  const [description, setDescription] = useState(product.description);
  const [titleEn, setTitleEn] = useState(product.titleEn ?? "");
  const [descriptionEn, setDescriptionEn] = useState(product.descriptionEn ?? "");
  const [priceUsd, setPriceUsd] = useState(
    product.priceUsdCents > 0 ? String(product.priceUsdCents / 100) : "",
  );
  const [photos, setPhotos] = useState<string[]>(product.photos);
  const [newPhotoUrl, setNewPhotoUrl] = useState("");
  const [descImage, setDescImage] = useState(product.descriptionImage);
  const [beforeUrl, setBeforeUrl] = useState(product.beforeAfter?.before ?? "");
  const [afterUrl, setAfterUrl] = useState(product.beforeAfter?.after ?? "");
  const [msg, setMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [visualOpen, setVisualOpen] = useState(autoOpenVisual);

  const parsedPrice = (() => {
    const v = Number(price.replace(/\./g, "").replace(",", "."));
    return price.trim() && Number.isFinite(v) && v > 0
      ? Math.round(v * 100)
      : null;
  })();
  const salePrice = parsedPrice ?? product.priceCents;
  const commission = Math.round((salePrice * commissionPercent) / 100);
  const fee = Math.round((salePrice * feePercent) / 100);
  const gain = Math.max(0, commission - fee);

  const link = `#/produto/${product.slug}?ref=${code}`;

  const save = useMutation({
    mutationFn: () =>
      api.saveAffiliateImport({
        code,
        slug: product.slug,
        priceCents: parsedPrice,
        title,
        description,
        photos: photos.filter((u) => u.trim().length > 0),
        descriptionImage: descImage.trim(),
        beforeAfter:
          beforeUrl.trim() || afterUrl.trim()
            ? { before: beforeUrl.trim(), after: afterUrl.trim() }
            : null,
        titleEn: titleEn.trim(),
        descriptionEn: descriptionEn.trim(),
        priceUsdCents:
          Math.round(Number(priceUsd.replace(",", ".")) * 100) || 0,
      }),
    onSuccess: () => {
      setMsg(t("aff.importSaved"));
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
    },
    onError: (e) =>
      setMsg(e instanceof Error ? e.message : t("aff.importSaveError")),
  });
  const saveVisualImport = async (raw: VisualProductData) => {
    const d = cleanVisualAff(raw);
    await api.saveAffiliateImport({
      code,
      slug: product.slug,
      priceCents: d.priceCents > 0 ? d.priceCents : null,
      title: d.title || product.title,
      description: d.description,
      photos: d.photos,
      descriptionImage: d.descriptionImage,
      beforeAfter: d.beforeAfter,
      compareAtCents: d.compareAtCents,
      subtitle: d.subtitle,
      category: d.category,
      videoUrl: d.videoUrl,
      specs: d.specs,
      variations: d.variations,
      descriptionBlocks: d.descriptionBlocks,
      importedReviews: d.importedReviews,
      badges: d.badges,
      quantityTiers: d.quantityTiers,
      freeShipping: d.freeShipping,
      titleEn: d.titleEn,
      subtitleEn: d.subtitleEn,
      descriptionEn: d.descriptionEn,
      specsEn: d.specsEn,
      variationsEn: d.variationsEn,
      descriptionBlocksEn: d.descriptionBlocksEn,
      priceUsdCents: d.priceUsdCents,
      compareAtUsdCents: d.compareAtUsdCents,
    });
    void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
  };
  const del = useMutation({
    mutationFn: () => api.deleteAffiliateImport({ code, slug: product.slug }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
    },
    onError: (e) =>
      setMsg(e instanceof Error ? e.message : t("aff.importDeleteError")),
  });

  return (
    <article className="rounded-2xl border border-[var(--border)] p-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => setVisualOpen(true)}
          aria-label={`Abrir página editável de ${product.title}`}
          className="shrink-0"
        >
          {product.photos[0] ? (
            <img
              src={resolveMedia(product.photos[0])}
              alt={product.title}
              className="h-16 w-16 rounded-lg object-cover"
              loading="lazy"
            />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-lg bg-[var(--space-surface-alt)] text-[var(--dim)]">
              <Download size={22} />
            </span>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setVisualOpen(true)}
            className="text-left"
          >
            <span className="font-display font-extrabold leading-snug">
              {product.title}
            </span>
          </button>
          <p className="text-sm text-[var(--dim)]">
            {product.supplier === "aliexpress"
              ? "AliExpress"
              : product.supplier === "cj"
                ? "CJ Dropshipping"
                : product.supplier === "dropi"
                  ? "Dropi"
                  : t("aff.importExternal")}
            {" · "}
            {product.priceCents > 0
              ? fmtBRL(product.priceCents)
              : t("aff.importPriceMissing")}
            {" · "}
            {t("admin.impPhotos", { n: product.photos.length })}
            {product.specs.length > 0
              ? ` · ${t("admin.impSpecs", { n: product.specs.length })}`
              : ""}
            {product.importedReviews.length > 0
              ? ` · ${t("admin.impImportedReviews", { n: product.importedReviews.length })}`
              : ""}
          </p>
          {product.note && (
            <p className="mt-1 text-xs text-[var(--dim)]">{product.note}</p>
          )}
        </div>
      </div>

      <div className="mt-3">
        <span className="mb-1 block text-sm font-semibold">
          {t("aff.importLinkLabel")}
        </span>
        <CopyField text={link} label={t("aff.importCopyLinkAria", { title: product.title })} />
      </div>
      <button
        type="button"
        onClick={() => setVisualOpen(true)}
        className="font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white"
      >
        <Pencil size={17} /> Abrir minha página editável
      </button>
      {product.priceCents <= 0 && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
          {t("aff.importPriceMissingNote")}
        </p>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`aff-imp-price-${product.slug}`} className={affLabelCls}>
            {t("aff.importPriceLabel")}
          </label>
          <input
            id={`aff-imp-price-${product.slug}`}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            className={affInputCls}
          />
          <p className="mt-1 text-xs text-[var(--dim)]">
            {t("aff.importPriceNote")}
          </p>
        </div>
        <div>
          <label htmlFor={`aff-imp-title-${product.slug}`} className={affLabelCls}>
            {t("aff.importTitleLabel")}
          </label>
          <input
            id={`aff-imp-title-${product.slug}`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={product.title}
            className={affInputCls}
          />
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor={`aff-imp-desc-${product.slug}`} className={affLabelCls}>
          {t("aff.importDescLabel")}
        </label>
        <textarea
          id={`aff-imp-desc-${product.slug}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder={t("aff.importDescPh")}
          className={affInputCls}
        />
      </div>
      <div className="mt-4 rounded-xl border border-[var(--border)] p-3">
        <p className="text-sm font-extrabold">Página em inglês (vender na gringa)</p>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          Gerada na importação. Quem abre seu link de fora do Brasil vê
          esta versão, com preço em dólar e PayPal.
        </p>
        <div className="mt-2 space-y-3">
          <div>
            <label htmlFor={`aff-imp-title-en-${product.slug}`} className={affLabelCls}>
              Título em inglês
            </label>
            <input
              id={`aff-imp-title-en-${product.slug}`}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              className={affInputCls}
            />
          </div>
          <div>
            <label htmlFor={`aff-imp-desc-en-${product.slug}`} className={affLabelCls}>
              Descrição em inglês
            </label>
            <textarea
              id={`aff-imp-desc-en-${product.slug}`}
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              rows={3}
              className={affInputCls}
            />
          </div>
          <div>
            <label htmlFor={`aff-imp-price-usd-${product.slug}`} className={affLabelCls}>
              Preço em dólar (US$)
            </label>
            <input
              id={`aff-imp-price-usd-${product.slug}`}
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              inputMode="decimal"
              placeholder="Ex.: 25.98"
              className={`${affInputCls} max-w-[160px]`}
            />
            <p className="mt-1 text-xs text-[var(--dim)]">Vazio/zero = converter do preço em R$ pela taxa do dólar da loja.</p>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-4 rounded-xl bg-[var(--space-surface-alt)] p-4">
        <div>
          <span className={affLabelCls}>{t("aff.photosTitle")}</span>
          <p className="text-xs text-[var(--dim)]">{t("aff.photosNote")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {photos.map((u, i) => (
              <span key={`${i}-${u}`} className="relative">
                <img src={resolveMedia(u)} alt="" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />
                <button
                  type="button"
                  aria-label={t("aff.removePhotoAria", { n: i + 1 })}
                  onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                  className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white"
                >
                  <X size={13} />
                </button>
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
                setPhotos([...photos, newPhotoUrl.trim()]);
                setNewPhotoUrl("");
              }}
              className="font-display flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
            >
              <Plus size={15} /> {t("aff.addPhoto")}
            </button>
          </div>
        </div>
        <div>
          <label htmlFor={`aff-imp-descimg-${product.slug}`} className={affLabelCls}>
            {t("aff.descImage")}
          </label>
          <input
            id={`aff-imp-descimg-${product.slug}`}
            value={descImage}
            onChange={(e) => setDescImage(e.target.value)}
            placeholder="https://…"
            className={affInputCls}
          />
        </div>
        <div>
          <span className={affLabelCls}>{t("aff.beforeAfter")}</span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`aff-imp-before-${product.slug}`} className="mb-1 block text-xs font-semibold text-[var(--dim)]">
                {t("aff.before")}
              </label>
              <input
                id={`aff-imp-before-${product.slug}`}
                value={beforeUrl}
                onChange={(e) => setBeforeUrl(e.target.value)}
                placeholder="https://…"
                className={affInputCls}
              />
            </div>
            <div>
              <label htmlFor={`aff-imp-after-${product.slug}`} className="mb-1 block text-xs font-semibold text-[var(--dim)]">
                {t("aff.after")}
              </label>
              <input
                id={`aff-imp-after-${product.slug}`}
                value={afterUrl}
                onChange={(e) => setAfterUrl(e.target.value)}
                placeholder="https://…"
                className={affInputCls}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm leading-relaxed">
        <p className="font-display font-extrabold">
          {t("aff.importEconomicsTitle", { price: fmtBRL(salePrice) })}
        </p>
        <ul className="mt-1.5 space-y-0.5">
          <li>
            {t("aff.importEconomicsCommission", { p: commissionPercent, v: fmtBRL(commission) })}
          </li>
          <li>
            {t("aff.importEconomicsFee", { p: feePercent, v: fmtBRL(fee) })}
          </li>
          <li className="text-emerald-700">
            {t("aff.importEconomicsGain", { v: fmtBRL(gain) })}
          </li>
        </ul>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
        >
          <Save size={16} /> {save.isPending ? t("aff.importSaving") : t("aff.importSave")}
        </button>
        {confirmDelete ? (
          <>
            <button
              type="button"
              disabled={del.isPending}
              onClick={() => del.mutate()}
              className="flex min-h-11 items-center gap-2 rounded-full bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              <Trash2 size={15} /> {t("aff.importDeleteConfirm")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-11 rounded-full border-2 border-[var(--border)] px-4 text-sm font-bold"
            >
              {t("common.cancel")}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-11 items-center gap-1.5 rounded-full border border-red-200 px-4 text-sm font-bold text-red-600"
          >
            <Trash2 size={15} /> {t("aff.importDelete")}
          </button>
        )}
        {msg && (
          <p className="text-sm font-semibold text-emerald-700">{msg}</p>
        )}
      </div>
      {visualOpen && (
        <VisualEditor
          key={product.slug}
          heading="Minha página editável"
          note="Produto clonado por você: confira preço e título, troque fotos com logomarca de outra loja e salve — só vende pelo seu link."
          initial={emptyVisualData({
            title: product.title,
            subtitle: product.subtitle,
            description: product.description,
            titleEn: product.titleEn,
            subtitleEn: product.subtitleEn,
            descriptionEn: product.descriptionEn,
            priceCents: product.priceCents,
            compareAtCents: product.compareAtCents,
            priceUsdCents: product.priceUsdCents,
            compareAtUsdCents: product.compareAtUsdCents,
            photos: [...product.photos],
            videoUrl: product.videoUrl,
            descriptionImage: product.descriptionImage,
            beforeAfter: product.beforeAfter,
            specs: structuredClone(product.specs),
            specsEn: structuredClone(product.specsEn),
            variations: structuredClone(product.variations),
            variationsEn: structuredClone(product.variationsEn),
            descriptionBlocks: structuredClone(product.descriptionBlocks),
            descriptionBlocksEn: structuredClone(
              product.descriptionBlocksEn,
            ),
            badges: [...product.badges],
            category: product.category,
            quantityTiers: structuredClone(product.quantityTiers),
            freeShipping: product.freeShipping,
            importedReviews: structuredClone(product.importedReviews),
            market:
              product.market === "intl" || product.market === "both"
                ? product.market
                : "br",
            language:
              product.language === "en" || product.language === "es"
                ? product.language
                : "auto",
          })}
          caps={AFFILIATE_VISUAL_CAPS}
          upload={{ kind: "affiliate", code }}
          onSave={saveVisualImport}
          publishLabel="Salvar e publicar no meu link"
          onPublish={async (d) => {
            await saveVisualImport(d);
            return "Publicado ✓ Sua página já está valendo no seu link.";
          }}
          onClose={() => setVisualOpen(false)}
        />
      )}
    </article>
  );
}

/**
 * Importação do afiliado: ele cola o link do produto do AliExpress ou
 * da CJ Dropshipping, importa, e o produto entra na lista DELE com a
 * página própria dele — com fotos, descrição, características e
 * avaliações vindas do fornecedor, como na importação do Admin.
 */
function AffiliateImportSection({
  code,
  imports,
  commissionPercent,
  feePercent,
}: {
  code: string;
  imports: AffiliateImport[];
  commissionPercent: number;
  feePercent: number;
}) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [market, setMarket] = useState<"br" | "intl" | "both">("both");
  const [language, setLanguage] = useState<"auto" | "en" | "es">("auto");
  const [msg, setMsg] = useState("");
  const [openSlug, setOpenSlug] = useState("");
  const imp = useMutation({
    mutationFn: (u: string) =>
      api.importAffiliateProduct({ code, url: u, market, language }),
    onSuccess: (r) => {
      setMsg(
        t("aff.importSuccess", {
          title: r.product.title,
          note: r.product.note,
        }),
      );
      setUrl("");
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
      // Clonou: abre direto a página montada editável bloco a bloco.
      setOpenSlug(r.product.slug);
    },
    onError: (e) =>
      setMsg(e instanceof Error ? e.message : t("aff.importError")),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="aff-imp-url" className="sr-only">
          {t("aff.importUrlLabel")}
        </label>
        <input
          id="aff-imp-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder={t("aff.importUrlPh")}
          className={`${affInputCls} flex-1`}
        />
        <button
          type="button"
          disabled={!url.trim() || imp.isPending}
          onClick={() => imp.mutate(url.trim())}
          className="font-display flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 font-extrabold text-white disabled:opacity-50"
        >
          <Download size={18} /> {imp.isPending ? t("aff.importing") : t("aff.importButton")}
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="aff-imp-market" className={affLabelCls}>
            {t("admin.impMarket")}
          </label>
          <select
            id="aff-imp-market"
            value={market}
            onChange={(e) => setMarket(e.target.value as "br" | "intl" | "both")}
            className={affInputCls}
          >
            <option value="br">{t("admin.impMarketBR")}</option>
            <option value="intl">{t("admin.impMarketIntl")}</option>
            <option value="both">{t("admin.impMarketBoth")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="aff-imp-lang" className={affLabelCls}>
            {t("admin.impLanguage")}
          </label>
          <select
            id="aff-imp-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value as "auto" | "en" | "es")}
            className={affInputCls}
          >
            <option value="auto">{t("admin.impLanguageAuto")}</option>
            <option value="en">{t("admin.impLanguageEN")}</option>
            <option value="es">{t("admin.impLanguageES")}</option>
          </select>
        </div>
      </div>
      {msg && (
        <p className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm font-semibold">
          {msg}
        </p>
      )}
      <p className="text-xs leading-relaxed text-[var(--dim)]">
        {t("aff.importNote")}
      </p>
      {imports.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">{t("aff.importEmpty")}</p>
      ) : (
        <div className="space-y-4">
          {imports.map((p) => (
            <AffiliateImportEditor
              key={p.slug}
              code={code}
              product={p}
              commissionPercent={commissionPercent}
              feePercent={feePercent}
              autoOpenVisual={p.slug === openSlug}
            />
          ))}
        </div>
      )}
    </div>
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
  const [productSearch, setProductSearch] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [visibleProducts, setVisibleProducts] = useState(12);
  const allAffProducts = panel.data?.products ?? [];
  const affCategories = Array.from(
    new Set(allAffProducts.map((p) => p.page.category).filter(Boolean)),
  );
  const normAff = (v: string) =>
    v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filteredAffProducts = allAffProducts.filter((p) => {
    if (productCategory && p.page.category !== productCategory) return false;
    const q = normAff(productSearch.trim());
    return !q || normAff(p.title).includes(q);
  });
  const scrollToId = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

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
            <nav
              aria-label="Menu do painel do afiliado"
              className="sticky top-2 z-20 flex gap-2 overflow-x-auto rounded-2xl bg-[var(--surface)] p-2 shadow-sm"
            >
              {[
                { label: "Início", action: () => scrollToId("aff-inicio") },
                { label: "Ganhos", action: () => scrollToId("aff-ganhos") },
                { label: "Vitrine de produtos", action: () => go("#/vitrine") },
                { label: "Meus produtos", action: () => scrollToId("aff-produtos") },
                { label: "Cupons", action: () => scrollToId("aff-cupons") },
                { label: "Importar produto", action: () => scrollToId("aff-importar") },
                { label: "Pixels", action: () => scrollToId("aff-pixels") },
                { label: "Vendas", action: () => scrollToId("aff-vendas") },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className="font-display min-h-11 shrink-0 rounded-full bg-[var(--accent)]/10 px-4 text-sm font-extrabold text-[var(--accent)]"
                >
                  {item.label}
                </button>
              ))}
            </nav>
            <section id="aff-inicio" className="scroll-mt-20 rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("aff.linkSectionAria")}>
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

<AssistantBox affiliateCode={aff.code} />

                        <section id="aff-ganhos" className="grid scroll-mt-20 grid-cols-2 gap-3 sm:grid-cols-3" aria-label={t("aff.statsAria")}>
              {[
                { icon: MousePointerClick, label: t("aff.statClicks"), value: String(aff.clicks) },
                { icon: ShoppingBag, label: t("aff.statSales"), value: String(panel.data.totals.salesCount) },
                { icon: TrendingUp, label: t("aff.statSold"), value: money(panel.data.totals.revenueCents) },
                { icon: PiggyBank, label: t("aff.statCommission"), value: money(panel.data.totals.commissionCents) },
                { icon: Clock, label: t("aff.statPending"), value: money(panel.data.totals.commissionPendingCents) },
                { icon: Check, label: t("aff.statPaid"), value: money(panel.data.totals.commissionPaidCents) },
              ].map((c) => (
                <div key={c.label} className="rounded-2xl bg-[var(--surface)] p-4 text-center shadow-sm">
                  <c.icon size={24} className="mx-auto text-[var(--accent)]" />
                  <p className="font-display mt-2 text-lg font-black leading-tight">{c.value}</p>
                  <p className="text-xs font-semibold text-[var(--dim)]">{c.label}</p>
                </div>
              ))}
            </section>
            <p className="rounded-2xl bg-[var(--surface)] px-5 py-3 text-sm shadow-sm">
              {t("aff.monthLine", {
                sales: String(panel.data.totals.monthSalesCount),
                sold: money(panel.data.totals.monthRevenueCents),
                commission: money(panel.data.totals.monthCommissionCents),
              })}
            </p>

            {panel.data.products.length > 0 && (
              <section
                id="aff-produtos"
                className="scroll-mt-20 rounded-2xl bg-[var(--surface)] p-5 shadow-sm"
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
                <div className="mt-4 space-y-3">
                  <label className="flex items-center gap-2 rounded-full border border-[var(--border)] px-4">
                    <Search size={18} className="shrink-0 text-[var(--dim)]" />
                    <input
                      value={productSearch}
                      onChange={(e) => { setProductSearch(e.target.value); setVisibleProducts(12); }}
                      placeholder="Buscar produto para vender ou editar…"
                      aria-label="Buscar produto para vender ou editar"
                      className="min-h-11 w-full bg-transparent text-[15px] outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" aria-pressed={productCategory === ""} onClick={() => { setProductCategory(""); setVisibleProducts(12); }} className={`min-h-11 rounded-full px-4 text-sm font-bold ${productCategory === "" ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] text-[var(--dim)]"}`}>Todos os nichos</button>
                    {affCategories.map((c) => (
                      <button key={c} type="button" aria-pressed={productCategory === c} onClick={() => { setProductCategory(productCategory === c ? "" : c); setVisibleProducts(12); }} className={`min-h-11 rounded-full px-4 text-sm font-bold ${productCategory === c ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] text-[var(--dim)]"}`}>{c}</button>
                    ))}
                  </div>
                  <p className="text-sm font-semibold text-[var(--dim)]">
                    {filteredAffProducts.length} produtos na sua vitrine — escolha, copie o link e venda. Para corrigir qualquer erro, abra “Abrir minha página editável”: só a sua cópia muda.
                  </p>
                </div>
                <div className="mt-4 space-y-4">
                  {filteredAffProducts.slice(0, visibleProducts).map((p) => (
                    <AffiliateProductEditor
                      key={p.slug}
                      code={aff.code}
                      product={p}
                    />
                  ))}
                  {filteredAffProducts.length === 0 && (
                    <p className="py-6 text-center font-semibold text-[var(--dim)]">Nenhum produto encontrado com essa busca/categoria.</p>
                  )}
                  {visibleProducts < filteredAffProducts.length && (
                    <button type="button" onClick={() => setVisibleProducts((n) => n + 12)} className="font-display flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[var(--accent)] font-extrabold text-[var(--accent)]">
                      Mostrar mais produtos ({filteredAffProducts.length - visibleProducts} restantes)
                    </button>
                  )}
                </div>
              </section>
            )}

            <div id="aff-cupons" className="scroll-mt-20">
              <AffiliateCouponsSection
                code={aff.code}
                coupons={panel.data.coupons}
                products={panel.data.products}
              />
            </div>

            <section
              id="aff-importar"
              className="scroll-mt-20 rounded-2xl bg-[var(--surface)] p-5 shadow-sm"
              aria-label={t("aff.importSectionAria")}
            >
              <h2 className="font-display text-lg font-extrabold">
                {t("aff.importTitle")}
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {t("aff.importSub")}
              </p>
              <div className="mt-4">
                <AffiliateImportSection
                  code={aff.code}
                  imports={panel.data.imports}
                  commissionPercent={aff.commissionPercent}
                  feePercent={aff.feePercent}
                />
              </div>
            </section>

            <section
              id="aff-pixels"
              className="scroll-mt-20 rounded-2xl bg-[var(--surface)] p-5 shadow-sm"
              aria-label={t("aff.pixelsSectionAria")}
            >
              <h2 className="font-display text-lg font-extrabold">
                {t("aff.pixelsTitle")}
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {t("aff.pixelsSub")}
              </p>
              <div className="mt-4">
                <AffiliatePixelsForm code={aff.code} initial={aff.pixels} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                {t("aff.pixelsNote")}
              </p>
            </section>

            {panel.data.byProduct.length > 0 && (
              <section className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("aff.byProductAria")}>
                <h2 className="font-display text-lg font-extrabold">{t("aff.byProductTitle")}</h2>
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {panel.data.byProduct.map((bp) => (
                    <li key={bp.slug} className="flex flex-wrap items-center gap-2 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-display font-extrabold">{bp.title}</p>
                        <p className="text-xs text-[var(--dim)]">
                          {t("aff.byProductSales", { n: bp.salesCount })}
                        </p>
                      </div>
                      <p className="text-sm font-semibold">{money(bp.revenueCents)}</p>
                      <p className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700">
                        + {money(bp.commissionCents)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section id="aff-vendas" className="scroll-mt-20 rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("aff.salesAria")}>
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
                        <p className="truncate text-sm">{sale.productTitle}</p>
                        <p className="text-xs text-[var(--dim)]">
                          {dateTime(sale.createdAt)} · {ORDER_STATUS_KEY[sale.status] ? t(ORDER_STATUS_KEY[sale.status] ?? "") : sale.status}
                        </p>
                      </div>
                      <p className="text-sm font-semibold">{money(sale.totalCents)}</p>
                      <p className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700">
                        + {money(sale.commissionCents)}
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          sale.commissionPaid
                            ? "bg-emerald-100 text-emerald-800"
                            : sale.paymentStatus === "aprovado"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {sale.commissionPaid
                          ? t("aff.salesPaid")
                          : sale.paymentStatus === "aprovado"
                            ? t("aff.salesPending")
                            : t("aff.salesAwaiting")}
                      </span>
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
