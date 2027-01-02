import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  BellRing,
  Bot,
  Check,
  ChevronRight,
  CircleDollarSign,
  CirclePause,
  CirclePlay,
  Clock,
  Copy,
  Download,
  Eye,
  Flame,
  HandCoins,
  Home,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Package,
  Pencil,
  PiggyBank,
  Plus,
  ReceiptText,
  Save,
  Search,
  ShoppingCart,
  Store,
  Target,
  TicketPercent,
  Trash2,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import { InstallAppButton, Logo, fmtBRL, resolveMedia } from "./lib";
import { useLocale } from "./i18n";
import {
  autoRepairPushSubscription,
  currentPushSubscription,
  isIOS,
  isStandaloneApp,
  notificationPermission,
  playCashRegisterSound,
  pushPreference,
  pushSupported,
  setPushPreference,
  subscribeToPush,
} from "./pwa";
import { validateAdPixels, type AdPixels } from "./pixels";
import {
  SingleImageControl,
  VisualEditor,
  emptyVisualData,
  type VisualCaps,
  type VisualProductData,
} from "./VisualEditor";
import { AssistantBox } from "./AssistantBox";
import { affiliateSession, affiliateSessionToken, clearAffiliateSession, saveAffiliateSession } from "./affiliate-session";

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
  detail = false,
}: {
  code: string;
  product: AffiliateProduct;
  /** Tela de detalhe estilo Kaiross: o cabeçalho vem de fora e o
   * preço vira o campo grande "Seu preço final". */
  detail?: boolean;
}) {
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
  // Editor visual completo para TODOS os produtos, inclusive a
  // escova: ele edita só a cópia dele (?ref=), nunca a página oficial.
  const isCatalog = true;
  const clearedSet = new Set(product.custom.cleared ?? []);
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
  const saleWithCoupon = Math.round(salePrice * 0.9);
  const commissionWithCoupon =
    product.commissionType === "fixed" && product.commissionValue > 0
      ? product.commissionValue
      : Math.round((saleWithCoupon * commPct) / 100);
  const feeWithCoupon = Math.round((saleWithCoupon * feePct) / 100);
  const gainWithCoupon = Math.max(
    0,
    markup + commissionWithCoupon - feeWithCoupon,
  );

  const link =
    product.slug === "escova"
      ? `#/escova?ref=${code}`
      : `#/produto/${product.slug}?ref=${code}`;

  const save = useMutation({
    mutationFn: () =>
      api.saveAffiliateProduct({ sessionToken: affiliateSessionToken(),
        code,
        productSlug: product.slug,
        customPriceCents: parsedPrice,
        customTitle: title,
        customDescription: description,
        customTitleEn: titleEn,
        customDescriptionEn: descriptionEn,
        // Fotos/vídeo/antes-depois/avaliações são do editor visual
        // abaixo; omitir aqui preserva o que ele já montou lá.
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
          // Campo que ele apagou de propósito (vazio, mas o dono tem
          // conteúdo) fica apagado na cópia — não volta a herdar.
          const cleared: string[] = [];
          const markCleared = (field: string, empty: boolean, baseHas: boolean) => { if (empty && baseHas) cleared.push(field); };
          markCleared("photos", d.photos.length === 0, product.basePhotos.length > 0);
          markCleared("videoUrl", !d.videoUrl.trim(), !!pg.videoUrl.trim());
          markCleared("descriptionImage", !d.descriptionImage.trim(), !!product.baseDescriptionImage.trim());
          markCleared("beforeAfter", !d.beforeAfter?.before && !d.beforeAfter?.after, !!product.baseBeforeAfter || product.slug === "escova");
          markCleared("badges", d.badges.length === 0, pg.badges.length > 0);
          markCleared("specs", d.specs.length === 0, pg.specs.length > 0);
          markCleared("specsEn", d.specsEn.length === 0, pg.specsEn.length > 0);
          markCleared("variations", d.variations.length === 0, pg.variations.length > 0);
          markCleared("variationsEn", d.variationsEn.length === 0, pg.variationsEn.length > 0);
          markCleared("descriptionBlocks", d.descriptionBlocks.length === 0, pg.descriptionBlocks.length > 0);
          markCleared("descriptionBlocksEn", d.descriptionBlocksEn.length === 0, pg.descriptionBlocksEn.length > 0);
          markCleared("importedReviews", d.importedReviews.length === 0, pg.importedReviews.length > 0);
          markCleared("quantityTiers", d.quantityTiers.length === 0, pg.quantityTiers.length > 0);
          // Campo igual ao do dono volta a herdar dele (vazio/null);
          // campo diferente vira personalização só da cópia dele.
          await api.saveAffiliateProduct({ sessionToken: affiliateSessionToken(),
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
            customCleared: cleared,
          });
          void queryClient.invalidateQueries({
            queryKey: ["affiliate-panel"],
          });
          void queryClient.invalidateQueries({ queryKey: ["vitrine"] });
  };

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      {!detail && (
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

      )}
      {!detail && (
      <div className="mt-3">
        <span className="mb-1 block text-sm font-semibold">
          Seu link de venda deste produto
        </span>
        <CopyField text={link} label={`Copiar link de venda de ${product.title}`} />
      </div>
      )}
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
            {detail
              ? "Seu preço final (R$)"
              : "Seu preço de venda (R$) — seu lucro em cima"}
          </label>
          <input
            id={`aff-price-${product.slug}`}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder={String(product.basePriceCents / 100).replace(".", ",")}
            className={
              detail
                ? "font-display w-full rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-2xl font-black outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
                : affInputCls
            }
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

      <p className="mt-4 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm leading-relaxed">
        Fotos, vídeo, antes e depois, descrição em blocos, características,
        variações e avaliações de clientes você edita no botão
        <strong> “Abrir minha página editável” </strong>
        aqui em cima, bloco por bloco. Tudo só vale no seu link — a página
        oficial da loja não muda.
      </p>

      <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed">
        <p className="font-display flex flex-wrap items-center justify-between gap-2 font-extrabold">
          Decomposição do preço
          <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-bold text-[var(--dim)]">
            {product.page.freeShipping || product.custom.freeShipping === "1"
              ? "Frete grátis"
              : "Frete calculado no checkout"}
          </span>
        </p>
        <ul className="mt-2 space-y-1">
          <li className="flex justify-between gap-3">
            <span>Preço de venda</span>
            <strong>{fmtBRL(salePrice)}</strong>
          </li>
          <li className="flex justify-between gap-3 text-[var(--dim)]">
            <span>Preço base da loja</span>
            <span>{fmtBRL(product.basePriceCents)}</span>
          </li>
          <li className="flex justify-between gap-3">
            <span>Seu adicional de preço</span>
            <strong>{fmtBRL(markup)}</strong>
          </li>
          <li className="flex justify-between gap-3">
            <span>
              Sua comissão
              {product.commissionType === "fixed" &&
              product.commissionValue > 0
                ? " (valor fixo)"
                : ` (${commPct}%)`}
            </span>
            <strong>+ {fmtBRL(commission)}</strong>
          </li>
          <li className="flex justify-between gap-3">
            <span>Taxa da plataforma ({feePct}%)</span>
            <strong>− {fmtBRL(fee)}</strong>
          </li>
          <li className="flex justify-between gap-3 border-t border-[var(--border)] pt-2 text-base text-emerald-700">
            <span className="font-bold">Seu ganho líquido sem cupom</span>
            <strong>{fmtBRL(gain)}</strong>
          </li>
          <li className="flex justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
            <span>
              Com cupom de 10% para a cliente ({fmtBRL(saleWithCoupon)}):
              ganho líquido estimado
            </span>
            <strong>{fmtBRL(gainWithCoupon)}</strong>
          </li>
        </ul>
        <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          Como funciona: o cliente compra pelo seu link, a loja cuida do
          pagamento e do envio, e o seu ganho (adicional + comissão −
          taxa, sobre o valor já com cupom/desconto) fica registrado aqui
          no painel para o dono te pagar.
        </p>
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
            photos: clearedSet.has("photos") ? [] : product.customPhotos.length > 0 ? [...product.customPhotos] : [...product.basePhotos],
            videoUrl: clearedSet.has("videoUrl") ? "" : product.custom.videoUrl || product.page.videoUrl,
            descriptionImage: clearedSet.has("descriptionImage") ? "" : product.customDescriptionImage || product.baseDescriptionImage,
            beforeAfter: clearedSet.has("beforeAfter") ? null : product.customBeforeAfter ?? product.baseBeforeAfter,
            specs: structuredClone(clearedSet.has("specs") ? [] : product.custom.specs.length > 0 ? product.custom.specs : product.page.specs),
            specsEn: structuredClone(clearedSet.has("specsEn") ? [] : product.custom.specsEn.length > 0 ? product.custom.specsEn : product.page.specsEn),
            variations: structuredClone(clearedSet.has("variations") ? [] : product.custom.variations.length > 0 ? product.custom.variations : product.page.variations),
            variationsEn: structuredClone(clearedSet.has("variationsEn") ? [] : product.custom.variationsEn.length > 0 ? product.custom.variationsEn : product.page.variationsEn),
            descriptionBlocks: structuredClone(clearedSet.has("descriptionBlocks") ? [] : product.custom.descriptionBlocks.length > 0 ? product.custom.descriptionBlocks : product.page.descriptionBlocks),
            descriptionBlocksEn: structuredClone(clearedSet.has("descriptionBlocksEn") ? [] : product.custom.descriptionBlocksEn.length > 0 ? product.custom.descriptionBlocksEn : product.page.descriptionBlocksEn),
            badges: clearedSet.has("badges") ? [] : product.custom.badges.length > 0 ? [...product.custom.badges] : [...product.page.badges],
            category: product.custom.category || product.page.category,
            quantityTiers: structuredClone(clearedSet.has("quantityTiers") ? [] : product.custom.quantityTiers.length > 0 ? product.custom.quantityTiers : product.page.quantityTiers),
            freeShipping:
              product.custom.freeShipping !== ""
                ? product.custom.freeShipping === "1"
                : product.page.freeShipping,
            importedReviews: structuredClone(clearedSet.has("importedReviews") ? [] : product.custom.importedReviews.length > 0 ? product.custom.importedReviews : product.page.importedReviews),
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
/** Logomarca própria do afiliado: só nas páginas do link dele. */
function AffiliateBrandingForm({ code, initialLogo, initialName }: { code: string; initialLogo: string; initialName: string }) {
  const queryClient = useQueryClient();
  const [logo, setLogo] = useState(initialLogo);
  const [name, setName] = useState(initialName);
  const [msg, setMsg] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveAffiliateBranding({ sessionToken: affiliateSessionToken(), code, customLogoUrl: logo.trim(), customStoreName: name.trim() }),
    onSuccess: () => { setMsg("Salvo! Sua logomarca já aparece nas páginas do seu link."); void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] }); },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar."),
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center rounded-2xl border border-[var(--border)] bg-white px-4 py-4">
        <Logo height={52} src={logo} name={name.trim() || "VF Shop"} />
      </div>
      <SingleImageControl upload={{ kind: "affiliate", code }} value={logo} onChange={setLogo} idPrefix="aff-logo" label="Sua logomarca" />
      <div>
        <label htmlFor="aff-store-name" className={affLabelCls}>Nome da sua loja (opcional)</label>
        <input id="aff-store-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="VF Shop" className={affInputCls} />
        <p className="mt-1 text-xs text-[var(--dim)]">Aparece no cabeçalho, no rodapé e no “Vendido por” das páginas do seu link. Vazio = VF Shop.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={save.isPending} onClick={() => save.mutate()} className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50">
          <Save size={16} /> {save.isPending ? "Salvando…" : "Salvar logomarca"}
        </button>
        {(logo || name) && (
          <button type="button" onClick={() => { setLogo(""); setName(""); }} className="min-h-11 px-2 text-sm font-bold text-[var(--accent)] underline underline-offset-2">
            Voltar para a logo VF Shop
          </button>
        )}
      </div>
      {msg && <p className="text-sm font-semibold text-emerald-700">{msg}</p>}
    </div>
  );
}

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
      api.saveAffiliatePixels({ sessionToken: affiliateSessionToken(),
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
      api.createAffiliateCoupon({ sessionToken: affiliateSessionToken(),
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
      api.setAffiliateCouponActive({ sessionToken: affiliateSessionToken(), affiliateCode: code, code: c.code, active: !c.active }),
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
  const saleWithCoupon = Math.round(salePrice * 0.9);
  const gainWithCoupon = Math.max(
    0,
    Math.round((saleWithCoupon * commissionPercent) / 100) -
      Math.round((saleWithCoupon * feePercent) / 100),
  );

  const link = `#/produto/${product.slug}?ref=${code}`;

  const save = useMutation({
    mutationFn: () =>
      api.saveAffiliateImport({ sessionToken: affiliateSessionToken(),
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
    await api.saveAffiliateImport({ sessionToken: affiliateSessionToken(),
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
    mutationFn: () => api.deleteAffiliateImport({ sessionToken: affiliateSessionToken(), code, slug: product.slug }),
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
          <li className="font-semibold text-emerald-700">
            {t("aff.importEconomicsGainCoupon", { v: fmtBRL(gainWithCoupon) })}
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
      api.importAffiliateProduct({ sessionToken: affiliateSessionToken(), code, url: u, market, language }),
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

type PanelData = ApiResponse<typeof api, "getAffiliatePanel">;
type PanelSale = PanelData["sales"][number];
type AffTab = "inicio" | "pedidos" | "vitrine" | "meus" | "mais";
type MaisScreen =
  | "menu"
  | "cupons"
  | "importar"
  | "pixels"
  | "assistente"
  | "financeiro"
  | "logomarca";
type Period = "hoje" | "ontem" | "mes" | "30d";

const PERIODS: { id: Period; label: string }[] = [
  { id: "hoje", label: "Hoje" },
  { id: "ontem", label: "Ontem" },
  { id: "mes", label: "Mês atual" },
  { id: "30d", label: "Últimos 30 dias" },
];

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
/** Intervalo [início, fim) do período e do período anterior comparável. */
function periodRanges(period: Period): {
  cur: [Date, Date];
  prev: [Date, Date];
  prevLabel: string;
} {
  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 1);
  if (period === "hoje")
    return {
      cur: [today, tomorrow],
      prev: [addDays(today, -1), today],
      prevLabel: "vs. ontem",
    };
  if (period === "ontem")
    return {
      cur: [addDays(today, -1), today],
      prev: [addDays(today, -2), addDays(today, -1)],
      prevLabel: "vs. dia anterior",
    };
  if (period === "mes") {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    const prevFirst = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevEnd = new Date(
      today.getFullYear(),
      today.getMonth() - 1,
      today.getDate() + 1,
    );
    return { cur: [first, tomorrow], prev: [prevFirst, prevEnd], prevLabel: "vs. mês passado" };
  }
  return {
    cur: [addDays(today, -29), tomorrow],
    prev: [addDays(today, -59), addDays(today, -29)],
    prevLabel: "vs. 30 dias anteriores",
  };
}

function inRange(iso: string, [a, b]: [Date, Date]): boolean {
  const t = new Date(iso).getTime();
  return t >= a.getTime() && t < b.getTime();
}

function deltaLabel(cur: number, prev: number): string {
  if (cur === 0 && prev === 0) return "0%";
  if (prev === 0) return "novo";
  const pct = Math.round(((cur - prev) / prev) * 100);
  return `${pct >= 0 ? "↑" : "↓"} ${Math.abs(pct)}%`;
}

function paymentLabel(m: string): string {
  const k = m.toLowerCase();
  if (k.includes("pix")) return "Pix";
  if (k.includes("boleto")) return "Boleto";
  if (k.includes("cart")) return "Cartão";
  if (k.includes("paypal")) return "PayPal";
  return m || "—";
}

function saleStatus(sale: PanelSale): { label: string; cls: string } {
  if (sale.paymentStatus !== "aprovado")
    return { label: "Aguardando pagamento", cls: "bg-amber-100 text-amber-800" };
  switch (sale.status) {
    case "enviado":
      return { label: "Enviado", cls: "bg-sky-100 text-sky-800" };
    case "entregue":
      return { label: "Entregue", cls: "bg-emerald-100 text-emerald-800" };
    case "preparacao":
      return { label: "Em preparação", cls: "bg-violet-100 text-violet-800" };
    default:
      return { label: "Confirmado", cls: "bg-emerald-50 text-emerald-700" };
  }
}

function productLink(code: string, slug: string): string {
  return slug === "escova"
    ? `#/escova?ref=${code}`
    : `#/produto/${slug}?ref=${code}`;
}

function fullLink(fragment: string): string {
  return `${window.location.origin}${window.location.pathname}${fragment}`;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

const normText = (v: string) =>
  v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof ShoppingCart;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent)]/10 text-[var(--accent)]">
        <Icon size={20} />
      </span>
      <p className="mt-2 text-sm font-semibold text-[var(--dim)]">{label}</p>
      <p className="font-display text-2xl font-black leading-tight">{value}</p>
      {sub && (
        <p className="mt-1 text-xs font-bold text-emerald-700">{sub}</p>
      )}
    </div>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <label className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 shadow-sm">
      <Search size={18} className="shrink-0 text-[var(--dim)]" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="min-h-12 w-full bg-transparent text-[15px] outline-none"
      />
    </label>
  );
}

function ChipRow({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-11 rounded-full px-4 text-sm font-bold ${
            value === o.id
              ? "bg-[var(--text)] text-white"
              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Painel do afiliado no estilo Kaiross (pedido do Flavio com prints em
 * 2026-12-15): barra de navegação embaixo (Início, Pedidos, Vitrine,
 * Meus, Mais), dashboard de vendas com período e gráfico, Meus
 * Produtos, vitrine para pegar produtos, detalhe com preço final e
 * decomposição, pedidos e menu Mais — marca e cores da VF Shop, dados
 * reais do afiliado, nada inventado.
 */
/** Notificações de venda do afiliado neste aparelho: só as vendas
 *  creditadas a ele (pedido pelo link dele e pagamento confirmado),
 *  com produto, valor e comissão. Tocando, abre este painel. */
function AffiliatePushPanel({ code }: { code: string }) {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [thisDevice, setThisDevice] = useState<boolean | null>(null);
  const [deviceEndpoint, setDeviceEndpoint] = useState("");
  const scope = `affiliate-${code}`;
  const [pref, setPref] = useState(() => pushPreference(scope));
  const status = useQuery({
    queryKey: ["affiliate-push-status", code, deviceEndpoint],
    queryFn: () => api.getAffiliatePushStatus({ sessionToken: affiliateSessionToken(), code, endpoint: deviceEndpoint }),
  });
  // Automático depois da primeira permissão, igual ao Admin: reinscreve
  // e regrava sozinho, com novas tentativas se a loja estiver
  // acordando, e confere de novo ao voltar para a tela/recuperar rede.
  const repair = async (): Promise<boolean> => {
    if (pushPreference(scope) === "off") {
      setThisDevice(false);
      return false;
    }
    if (notificationPermission() !== "granted") {
      const sub = await currentPushSubscription().catch(() => null);
      setDeviceEndpoint(sub?.endpoint ?? "");
      if (!sub) setThisDevice(false);
      return false;
    }
    const sub = await autoRepairPushSubscription({
      scope,
      getPublicKey: async () =>
        (await api.getAffiliatePushStatus({ sessionToken: affiliateSessionToken(), code, endpoint: "" })).publicKey,
      save: async (saved) => {
        await api.subscribeAffiliatePush({ sessionToken: affiliateSessionToken(),
          code,
          endpoint: saved.endpoint,
          p256dh: saved.p256dh,
          auth: saved.auth,
          userAgent: navigator.userAgent,
        });
      },
    });
    if (!sub) return false;
    setDeviceEndpoint(sub.endpoint);
    setThisDevice(true);
    queryClient.invalidateQueries({ queryKey: ["affiliate-push-status", code] });
    return true;
  };
  useEffect(() => {
    void repair();
    const recheck = () => {
      if (document.visibilityState === "visible") void repair();
    };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    window.addEventListener("online", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("online", recheck);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  useEffect(() => {
    if (status.data && deviceEndpoint) setThisDevice(status.data.registered);
  }, [status.data, deviceEndpoint]);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["affiliate-push-status", code] });
  const activate = async () => {
    setBusy(true); setMsg(""); setError("");
    try {
      const { publicKey } = status.data ?? (await api.getAffiliatePushStatus({ sessionToken: affiliateSessionToken(), code, endpoint: deviceEndpoint }));
      const sub = await subscribeToPush(publicKey);
      await api.subscribeAffiliatePush({ sessionToken: affiliateSessionToken(),
        code,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        userAgent: navigator.userAgent,
      });
      setPushPreference(scope, "on");
      setPref("on");
      setDeviceEndpoint(sub.endpoint);
      setThisDevice(true);
      setMsg("Notificações das suas vendas ativadas neste aparelho. Daqui para frente ficam automáticas, mesmo quando a loja atualizar. Manda um teste para conferir.");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ativar neste aparelho.");
    } finally { setBusy(false); }
  };
  const deactivate = async () => {
    setBusy(true); setMsg(""); setError("");
    setPushPreference(scope, "off");
    setPref("off");
    try {
      const endpoint = (await currentPushSubscription().catch(() => null))?.endpoint;
      if (endpoint) await api.unsubscribeAffiliatePush({ sessionToken: affiliateSessionToken(), code, endpoint });
      setDeviceEndpoint("");
      setThisDevice(false);
      setMsg("Notificações desativadas neste aparelho. Elas só voltam se você tocar em ativar de novo.");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível desativar.");
    } finally { setBusy(false); }
  };
  const hearSound = async () => {
    setError("");
    const heard = await playCashRegisterSound({ force: true });
    setMsg(heard
      ? "Som da caixa tocado neste aparelho. Se não ouviu, aumente o volume de mídia e tire o Não perturbar."
      : "O navegador bloqueou o som. Toque de novo neste botão com o aplicativo aberto e o volume de mídia alto.");
  };
  const test = async () => {
    setBusy(true); setMsg(""); setError("");
    try {
      const heard = await playCashRegisterSound({ force: true, suppressPushMs: 10000 });
      await repair().catch(() => false);
      const r = await api.sendAffiliateTestPush({ sessionToken: affiliateSessionToken(), code });
      setMsg(r.sent > 0
        ? `Teste enviado para ${r.sent} aparelho(s). ${heard ? "Som da caixa tocado neste aparelho." : "Notificação enviada, mas o som foi bloqueado neste aparelho: toque em Ouvir som da caixa."}`
        : r.failed > 0
          ? "O envio foi recusado para os aparelhos inscritos. Feche e abra o painel para a inscrição ser refeita automaticamente e mande outro teste."
          : "Nenhum aparelho recebeu. Ative as notificações neste aparelho primeiro.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao enviar o teste.");
    } finally { setBusy(false); }
  };
  return (
    <div className="mt-4 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <h2 className="font-display flex items-center gap-2 text-lg font-black">
        <BellRing size={20} className="text-[var(--accent)]" /> Notificações das suas vendas
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Receba um aviso no celular a cada venda pelo seu link e a cada
        pagamento confirmado, com valor e sua comissão. Na venda paga, com
        o aplicativo aberto e o som liberado por um toque na tela, toca a
        caixa registradora; com ele fechado, o Android usa o som padrão.
        Só as suas vendas — nunca as
        de outro afiliado.
      </p>
      {isIOS() && !isStandaloneApp() && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          No iPhone, primeiro instale a VF Shop na tela de início
          (Compartilhar &gt; Adicionar à Tela de Início) e abra pelo
          ícone, entrando neste painel. Só assim o iPhone libera as
          notificações.
        </p>
      )}
      {!pushSupported() && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          Este navegador não suporta notificações. Abra a VF Shop no
          Chrome (Android) ou pelo ícone instalado na tela de início
          (iPhone).
        </p>
      )}
      <p className="mt-3 text-sm text-[var(--dim)]">
        {thisDevice
          ? "Este aparelho está recebendo os avisos das suas vendas, de forma automática."
          : pref === "off"
            ? "Você desativou os avisos neste aparelho. Eles só voltam se você tocar em ativar."
            : "Este aparelho ainda não está recebendo os avisos das suas vendas. Toque em ativar uma vez para dar a permissão; depois fica automático."}
        {status.data ? ` Aparelhos inscritos: ${status.data.subscriptions}.` : ""}
      </p>
      {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!thisDevice ? (
          <button type="button" onClick={activate} disabled={busy}
            className="flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-60">
            <BellRing size={17} /> Ativar notificações de vendas neste aparelho
          </button>
        ) : (
          <>
            <button type="button" onClick={test} disabled={busy}
              className="flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-60">
              <BellRing size={17} /> Enviar notificação de teste
            </button>
            <button type="button" onClick={hearSound} disabled={busy}
              className="flex min-h-11 items-center gap-2 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)] disabled:opacity-60">
              <BellRing size={17} /> Ouvir som da caixa
            </button>
            <button type="button" onClick={deactivate} disabled={busy}
              className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--border)] px-4 text-sm font-extrabold disabled:opacity-60">
              Desativar neste aparelho
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Oferta/ledzinho/botões do afiliado: só no link dele; sem edição,
 *  herda a oficial; botão volta ao padrão da loja. */
function AffiliateStoreCustomizationPanel({ aff }: { aff: NonNullable<PanelData["affiliate"]> }) {
  const queryClient = useQueryClient();
  const parse = (raw: string, fallback: Record<string, unknown>) => {
    try { return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback }; }
    catch { return { ...fallback }; }
  };
  const [offer, setOffer] = useState(() => parse(aff.customOffer, aff.officialOffer as unknown as Record<string, unknown>));
  const [buttons, setButtons] = useState(() => parse(aff.customButtons, aff.officialButtons as unknown as Record<string, unknown>));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const inputCls2 = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)]";
  const labelCls2 = "mb-1 block text-sm font-semibold";
  const save = async (reset: boolean) => {
    setBusy(true); setMsg("");
    try {
      await api.saveAffiliateStoreCustomization({ sessionToken: affiliateSessionToken(),
        code: aff.code,
        reset,
        offer: reset ? null : (offer as never),
        buttons: reset ? null : (buttons as never),
      });
      setMsg(reset ? "Voltou ao padrão da loja." : "Salvo! Já vale no seu link.");
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
      void queryClient.invalidateQueries({ queryKey: ["store"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally { setBusy(false); }
  };
  const marqueeText = (k: string) => (Array.isArray(offer[k]) ? (offer[k] as string[]).join("\n") : "");
  return (
    <div className="mt-4 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <h2 className="font-display text-lg font-black">Minha oferta e botões</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Ledzinho, faixa da oferta com cronômetro e botões de compra do
        seu link, em português, inglês e espanhol. Sem mexer, vale o
        padrão da loja. Só muda no seu link — a loja oficial não muda.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {([["namePt","Nome da oferta (PT)"],["nameEn","Offer name (EN)"],["nameEs","Nombre de la oferta (ES)"],
           ["subtitlePt","Subtítulo (PT)"],["subtitleEn","Subtitle (EN)"],["subtitleEs","Subtítulo (ES)"]] as const).map(([k,label]) => (
          <div key={k}>
            <label className={labelCls2} htmlFor={`aff-offer-${k}`}>{label}</label>
            <input id={`aff-offer-${k}`} className={inputCls2} value={String(offer[k] ?? "")}
              onChange={(e) => setOffer({ ...offer, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {([["marqueePt","Ledzinho (PT) — um item por linha"],["marqueeEn","Marquee (EN) — one per line"],["marqueeEs","Letrero (ES) — uno por línea"]] as const).map(([k,label]) => (
          <div key={k}>
            <label className={labelCls2} htmlFor={`aff-offer-${k}`}>{label}</label>
            <textarea id={`aff-offer-${k}`} className={inputCls2} rows={4} value={marqueeText(k)}
              onChange={(e) => setOffer({ ...offer, [k]: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 10) })} />
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls2} htmlFor="aff-offer-countdown">Cronômetro da minha oferta</label>
          <select id="aff-offer-countdown" className={inputCls2} value={String(offer.countdownMode ?? "endOfDay")}
            onChange={(e) => setOffer({ ...offer, countdownMode: e.target.value })}>
            <option value="endOfDay">Fim do dia de hoje (23:59)</option>
            <option value="fixed">Data e hora fixa</option>
            <option value="minutes">Duração em minutos, em ciclo</option>
          </select>
          {offer.countdownMode === "fixed" && (
            <input type="datetime-local" className={`${inputCls2} mt-2`} value={String(offer.countdownEndsAt ?? "")}
              onChange={(e) => setOffer({ ...offer, countdownEndsAt: e.target.value })} />
          )}
        </div>
        <div className="flex items-end pb-1">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={offer.topBarEnabled === true}
              onChange={(e) => setOffer({ ...offer, topBarEnabled: e.target.checked, ...(e.target.checked ? { showMarquee: true, showOfferBar: true } : {}) })}
              className="h-5 w-5 accent-[#0b7ab8]" /> Ledzinho + cronômetro do topo no meu link
          </label>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {([["buyNowPt","Comprar Agora (PT)"],["buyNowEn","Buy Now (EN)"],["buyNowEs","Comprar ahora (ES)"],
           ["addToBagPt","Adicionar à Sacola (PT)"],["addToBagEn","Add to Bag (EN)"],["addToBagEs","Añadir a la bolsa (ES)"]] as const).map(([k,label]) => (
          <div key={k}>
            <label className={labelCls2} htmlFor={`aff-btn-${k}`}>{label}</label>
            <input id={`aff-btn-${k}`} className={inputCls2} value={String(buttons[k] ?? "")}
              onChange={(e) => setButtons({ ...buttons, [k]: e.target.value })} />
          </div>
        ))}
        <div>
          <label className={labelCls2} htmlFor="aff-btn-color">Cor do Comprar Agora</label>
          <input id="aff-btn-color" type="color" value={String(buttons.color || "#3483fa")}
            onChange={(e) => setButtons({ ...buttons, color: e.target.value })}
            className="h-11 w-16 cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1" />
        </div>
      </div>
      {msg && <p className="mt-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void save(false)}
          className="flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-60">
          Salvar minha oferta e botões
        </button>
        <button type="button" disabled={busy} onClick={() => void save(true)}
          className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--border)] px-4 text-sm font-extrabold disabled:opacity-60">
          Voltar ao padrão da loja
        </button>
      </div>
    </div>
  );
}

/** Recebimento do afiliado: chave Pix/conta + solicitar saque. */
function AffiliateFinancePanel({ aff }: { aff: NonNullable<PanelData["affiliate"]> }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ ...aff.payout });
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"pix" | "banco">("pix");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const inputCls2 = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)]";
  const labelCls2 = "mb-1 block text-sm font-semibold";
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
  const save = async () => {
    if (!window.confirm("Salvar estes dados de recebimento? Confira a chave/conta com atenção: é para onde suas comissões serão pagas.")) return;
    setBusy(true); setMsg("");
    try {
      await api.saveAffiliatePayoutAccount({ sessionToken: affiliateSessionToken(), code: aff.code, ...form, pixType: form.pixType as never, bankType: form.bankType as never });
      setMsg("Dados de recebimento salvos.");
      refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Erro ao salvar."); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm("Remover sua chave Pix e conta bancária cadastradas?")) return;
    setBusy(true); setMsg("");
    try {
      await api.saveAffiliatePayoutAccount({ sessionToken: affiliateSessionToken(), code: aff.code, pixType: "", pixKey: "", pixHolder: "", bankName: "", bankAgency: "", bankAccount: "", bankType: "", bankHolder: "", bankDocument: "" });
      setForm({ pixType: "", pixKey: "", pixHolder: "", bankName: "", bankAgency: "", bankAccount: "", bankType: "", bankHolder: "", bankDocument: "" });
      setMsg("Dados de recebimento removidos.");
      refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Erro ao remover."); }
    finally { setBusy(false); }
  };
  const withdraw = async () => {
    const cents = Math.round(Number(amount.replace(/\./g, "").replace(",", ".")) * 100);
    if (!cents || cents <= 0) { setMsg("Informe o valor do saque."); return; }
    if (!window.confirm(`Solicitar saque de ${fmtBRL(cents)} via ${method === "pix" ? "Pix" : "conta bancária"}? O pedido fica pendente para a loja pagar.`)) return;
    setBusy(true); setMsg("");
    try {
      await api.requestAffiliateWithdrawal({ sessionToken: affiliateSessionToken(), code: aff.code, amountCents: cents, method });
      setMsg("Saque solicitado! Ele aparece abaixo como pendente.");
      setAmount("");
      refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Erro ao solicitar saque."); }
    finally { setBusy(false); }
  };
  const field = (key: keyof typeof form, label: string, ph = "") => (
    <div>
      <label className={labelCls2} htmlFor={`pay-${key}`}>{label}</label>
      <input id={`pay-${key}`} className={inputCls2} value={form[key]} placeholder={ph}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </div>
  );
  return (
    <div className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
      <h2 className="font-display text-lg font-extrabold">Receber minhas comissões</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Saldo disponível para saque: <strong className="text-emerald-700">{fmtBRL(aff.availableCents)}</strong>
        {aff.withdrawalMinCents > 0 ? ` · mínimo ${fmtBRL(aff.withdrawalMinCents)}` : ""}
      </p>
      {aff.withdrawalNote && <p className="mt-1 text-sm text-[var(--dim)]">{aff.withdrawalNote}</p>}
      <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
        Segurança: cadastre só a sua chave/conta, confira antes de salvar
        e nunca compartilhe senha ou código do banco — a loja nunca pede isso.
      </p>
      <h3 className="mt-4 font-extrabold">Chave Pix</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <div>
          <label className={labelCls2} htmlFor="pay-pixType">Tipo da chave</label>
          <select id="pay-pixType" className={inputCls2} value={form.pixType}
            onChange={(e) => setForm({ ...form, pixType: e.target.value })}>
            <option value="">Selecione</option>
            <option value="cpf">CPF</option>
            <option value="cnpj">CNPJ</option>
            <option value="email">E-mail</option>
            <option value="telefone">Telefone</option>
            <option value="aleatoria">Aleatória</option>
          </select>
        </div>
        {field("pixKey", "Chave Pix")}
        {field("pixHolder", "Nome do titular")}
      </div>
      <h3 className="mt-4 font-extrabold">Conta bancária (opcional)</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {field("bankName", "Banco")}
        {field("bankAgency", "Agência")}
        {field("bankAccount", "Conta com dígito")}
        <div>
          <label className={labelCls2} htmlFor="pay-bankType">Tipo</label>
          <select id="pay-bankType" className={inputCls2} value={form.bankType}
            onChange={(e) => setForm({ ...form, bankType: e.target.value })}>
            <option value="">Selecione</option>
            <option value="corrente">Corrente</option>
            <option value="poupanca">Poupança</option>
          </select>
        </div>
        {field("bankHolder", "Titular")}
        {field("bankDocument", "CPF/CNPJ do titular")}
      </div>
      {msg && <p className="mt-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void save()}
          className="min-h-11 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-60">
          Salvar dados de recebimento
        </button>
        <button type="button" disabled={busy} onClick={() => void remove()}
          className="min-h-11 rounded-full border border-red-200 px-4 text-sm font-extrabold text-red-600 disabled:opacity-60">
          Remover dados
        </button>
      </div>
      <h3 className="mt-6 font-extrabold">Solicitar saque</h3>
      {aff.availableCents <= 0 ? (
        <p className="mt-1 text-sm text-[var(--dim)]">Você ainda não tem saldo disponível. Assim que uma venda pelo seu link for paga, o saldo aparece aqui.</p>
      ) : !aff.payout.pixKey && !aff.payout.bankAccount ? (
        <p className="mt-1 text-sm text-[var(--dim)]">Cadastre sua chave Pix ou conta acima e salve para poder sacar.</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div>
            <label className={labelCls2} htmlFor="withdraw-amount">Valor (R$)</label>
            <input id="withdraw-amount" className={inputCls2} inputMode="decimal" value={amount}
              placeholder={(aff.availableCents / 100).toFixed(2).replace(".", ",")}
              onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <label className={labelCls2} htmlFor="withdraw-method">Receber via</label>
            <select id="withdraw-method" className={inputCls2} value={method}
              onChange={(e) => setMethod(e.target.value as "pix" | "banco")}>
              <option value="pix">Pix</option>
              <option value="banco">Conta bancária</option>
            </select>
          </div>
          <button type="button" disabled={busy} onClick={() => void withdraw()}
            className="min-h-11 rounded-full bg-emerald-600 px-4 text-sm font-extrabold text-white disabled:opacity-60">
            Solicitar saque
          </button>
        </div>
      )}
      {aff.withdrawals.length > 0 && (
        <div className="mt-5">
          <h3 className="font-extrabold">Meus saques</h3>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {aff.withdrawals.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="font-bold">{fmtBRL(w.amountCents)}</span>
                <span className="text-[var(--dim)]">via {w.method === "pix" ? "Pix" : "banco"} · {new Date(w.createdAt).toLocaleDateString("pt-BR")}</span>
                <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-extrabold ${w.status === "pago" ? "bg-emerald-100 text-emerald-800" : w.status === "recusado" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                  {w.status}
                </span>
                {w.reason && <span className="w-full text-[var(--dim)]">Motivo: {w.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}


/** Clientes do afiliado: só pedidos/leads do link dele. WhatsApp
 * completo só com consentimento do cliente; sem consentimento fica
 * mascarado. Link assistido expira em 72h e o cliente paga ele mesmo. */
function AffiliateCustomers({ code }: { code: string }) {
  const [msg, setMsg] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ["affiliate-customers", code],
    queryFn: () => api.getAffiliateCustomers({ sessionToken: affiliateSessionToken(), code }),
  });
  const customers = q.data?.customers ?? [];
  const fill = (tpl: string, c: (typeof customers)[number], link: string) =>
    tpl
      .replaceAll("{nome}", c.name.split(" ")[0] || c.name)
      .replaceAll("{codigo}", c.ref)
      .replaceAll("{produto}", c.productTitle)
      .replaceAll("{valor}", c.totalCents ? fmtBRL(c.totalCents) : "")
      .replaceAll("{link}", link);
  const assisted = async (c: (typeof customers)[number]) => {
    try {
      const r = await api.createAssistedCheckoutLink({ sessionToken: affiliateSessionToken(), code, kind: c.kind, ref: c.ref });
      const link = `${window.location.origin}/${r.path}`;
      const tpl = c.kind === "pedido" ? (q.data?.messagePending ?? "") : (q.data?.messageLead ?? "");
      const text = drafts[c.ref] ?? fill(tpl, c, link);
      const finalText = text.includes(link) ? text : `${text}\n${link}`;
      await copyText(finalText);
      setMsg(`Link assistido de ${c.name} criado (vale 72h) e mensagem copiada. Toque em Chamar no WhatsApp e cole, ou envie a mensagem copiada.`);
      return { link, finalText };
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não consegui gerar o link.");
      return null;
    }
  };
  return (
    <section aria-label="Clientes do afiliado" className="mt-6 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <h2 className="font-display text-xl font-black">Meus clientes</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Só quem comprou ou se cadastrou pelo seu link. WhatsApp aparece
        só de quem autorizou contato; sem autorização fica mascarado.
        Nunca peça cartão, CPF completo ou senha: o cliente finaliza e
        paga ele mesmo pelo link seguro.
      </p>
      {msg && <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{msg}</p>}
      {q.isPending ? (
        <p className="py-4 text-sm text-[var(--dim)]">Carregando clientes…</p>
      ) : !q.data?.enabled ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
          Recurso de clientes desligado no momento. Fale com a VF Shop para liberar.
        </p>
      ) : customers.length === 0 ? (
        <p className="py-4 text-sm text-[var(--dim)]">
          Nenhum cliente ainda. Quando alguém comprar ou se cadastrar pelo seu link, aparece aqui.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {customers.map((c) => {
            const tpl = c.kind === "pedido" ? (q.data?.messagePending ?? "") : (q.data?.messageLead ?? "");
            const draft = drafts[c.ref] ?? fill(tpl, c, "{link}");
            return (
              <li key={`${c.kind}-${c.ref}`} className="rounded-2xl border border-[var(--border)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{c.name}</p>
                  <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-extrabold">
                    {c.kind === "pedido" ? c.ref : "Cadastro com cupom"}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {c.productTitle}{c.totalCents ? ` · ${fmtBRL(c.totalCents)}` : ""}
                  {c.city ? ` · ${c.neighborhood ? `${c.neighborhood}, ` : ""}${c.city}/${c.uf}` : ""}
                  {c.kind === "pedido" ? ` · ${c.paymentStatus === "aprovado" ? "pago" : "aguardando pagamento"}` : ""}
                </p>
                <p className="mt-1 text-sm font-semibold">
                  WhatsApp: {c.whatsapp ? c.whatsapp : `${c.whatsappMasked} (sem autorização de contato)`}
                </p>
                {c.whatsapp && (
                  <>
                    <label className="mt-2 block text-xs font-bold text-[var(--dim)]">
                      Mensagem pronta (pode editar; o link seguro entra ao gerar)
                      <textarea
                        value={draft}
                        onChange={(e) => setDrafts((d) => ({ ...d, [c.ref]: e.target.value }))}
                        rows={4}
                        className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await assisted(c);
                          if (r) {
                            const phone = c.whatsapp.startsWith("55") ? c.whatsapp : `55${c.whatsapp}`;
                            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(r.finalText)}`, "_blank");
                          }
                        }}
                        className="flex min-h-11 items-center rounded-full bg-emerald-600 px-4 text-sm font-extrabold text-white"
                      >
                        Chamar no WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => void assisted(c)}
                        className="flex min-h-11 items-center rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)]"
                      >
                        Enviar link para finalizar
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function AffiliatePage({ initialCode }: { initialCode: string }) {
  const { t, dateTime } = useLocale();
  const queryClient = useQueryClient();
  const [, setCodeInput] = useState(initialCode || affiliateSession().code);
  const [code, setCode] = useState(initialCode || affiliateSession().code);
  const [identifier, setIdentifier] = useState(initialCode || affiliateSession().code);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [authError, setAuthError] = useState("");
  const activationToken = (() => {
    try {
      const hash = window.location.hash;
      const q = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
      return new URLSearchParams(q).get("acesso") ?? "";
    } catch { return ""; }
  })();
  const [tab, setTab] = useState<AffTab>("inicio");
  const [maisScreen, setMaisScreen] = useState<MaisScreen>("menu");
  const [detailSlug, setDetailSlug] = useState("");
  const [period, setPeriod] = useState<Period>("hoje");
  const [orderPeriod, setOrderPeriod] = useState<Period | "todos">("todos");
  const [orderStatus, setOrderStatus] = useState("todos");
  const [orderSearch, setOrderSearch] = useState("");
  const [vitrineSearch, setVitrineSearch] = useState("");
  const [vitrineCategory, setVitrineCategory] = useState("");
  const [meusSearch, setMeusSearch] = useState("");
  const [meusFilter, setMeusFilter] = useState("todos");
  const [toast, setToast] = useState("");

  const panel = useQuery({
    queryKey: ["affiliate-panel", code, affiliateSession().token],
    queryFn: () => api.getAffiliatePanel({ sessionToken: affiliateSession().code === code ? affiliateSessionToken() : "", code }),
    enabled: code.trim().length >= 2,
  });
  const aff = panel.data?.affiliate ?? null;
  const data = panel.data;
  const products = data?.products ?? [];
  const sales = data?.sales ?? [];
  const detail = products.find((p) => p.slug === detailSlug) ?? null;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 3000);
  };

  const enterPanel = (nextCode: string, token: string) => {
    saveAffiliateSession(nextCode, token);
    setCode(nextCode);
    setCodeInput(nextCode);
    setIdentifier(nextCode);
    setPassword("");
    setPasswordConfirm("");
    setAuthError("");
    try { window.history.replaceState(null, "", `#/afiliado/${nextCode}`); } catch { /* mantem a rota */ }
    void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
  };
  const login = useMutation({
    mutationFn: () => api.affiliateLogin({ identifier: identifier.trim(), password }),
    onSuccess: (r) => enterPanel(r.code, r.sessionToken),
    onError: (e) => setAuthError(e instanceof Error ? e.message : "Não foi possível entrar."),
  });
  const activate = useMutation({
    mutationFn: () => api.activateAffiliateAccess({ token: activationToken, password }),
    onSuccess: (r) => enterPanel(r.code, r.sessionToken),
    onError: (e) => setAuthError(e instanceof Error ? e.message : "Não foi possível ativar o acesso."),
  });

  const saveProductState = useMutation({
    mutationFn: (args: { product: AffiliateProduct; paused?: boolean }) =>
      api.saveAffiliateProduct({ sessionToken: affiliateSessionToken(),
        code: aff?.code ?? code,
        productSlug: args.product.slug,
        customPriceCents: args.product.customPriceCents,
        customTitle: args.product.customTitle,
        customDescription: args.product.customDescription,
        customTitleEn: args.product.customTitleEn,
        customDescriptionEn: args.product.customDescriptionEn,
        paused: args.paused,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
      void queryClient.invalidateQueries({ queryKey: ["vitrine"] });
    },
    onError: (e) =>
      showToast(e instanceof Error ? e.message : "Erro ao salvar."),
  });

  const pickProduct = async (p: AffiliateProduct) => {
    if (!aff) return;
    if (!p.inShowcase) {
      try {
        await saveProductState.mutateAsync({ product: p, paused: false });
      } catch {
        return;
      }
    }
    const ok = await copyText(fullLink(productLink(aff.code, p.slug)));
    showToast(
      ok
        ? "Produto na sua vitrine e link copiado! É só divulgar."
        : "Produto na sua vitrine! Copie o link em Meus Produtos.",
    );
  };

  const togglePause = async (p: AffiliateProduct) => {
    try {
      await saveProductState.mutateAsync({ product: p, paused: !p.paused });
    } catch {
      return;
    }
    showToast(
      p.paused
        ? "Vendas reativadas neste produto pelo seu link."
        : "Vendas pausadas neste produto pelo seu link.",
    );
  };

  const openTab = (next: AffTab) => {
    setTab(next);
    setDetailSlug("");
    if (next === "mais") setMaisScreen("menu");
    window.scrollTo({ top: 0 });
  };

  // ---------- Dashboard ----------
  const ranges = periodRanges(period);
  const approved = sales.filter((s) => s.paymentStatus === "aprovado");
  const curSales = approved.filter((s) => inRange(s.createdAt, ranges.cur));
  const prevSales = approved.filter((s) => inRange(s.createdAt, ranges.prev));
  const sum = (list: PanelSale[], f: (s: PanelSale) => number) =>
    list.reduce((a, s) => a + f(s), 0);
  const curRevenue = sum(curSales, (s) => s.totalCents);
  const prevRevenue = sum(prevSales, (s) => s.totalCents);
  const curCommission = sum(curSales, (s) => s.commissionCents);
  const prevCommission = sum(prevSales, (s) => s.commissionCents);
  const curTicket = curSales.length ? Math.round(curRevenue / curSales.length) : 0;
  const prevTicket = prevSales.length
    ? Math.round(prevRevenue / prevSales.length)
    : 0;

  const chartBuckets = (() => {
    if (period === "hoje" || period === "ontem") {
      const buckets = Array.from({ length: 12 }, (_, i) => ({
        label: `${i * 2}h`,
        value: 0,
      }));
      for (const s of curSales) {
        const h = new Date(s.createdAt).getHours();
        const b = buckets[Math.floor(h / 2)];
        if (b) b.value += s.totalCents;
      }
      return buckets;
    }
    const [start] = ranges.cur;
    const days =
      period === "mes"
        ? new Date().getDate()
        : 30;
    const buckets = Array.from({ length: days }, (_, i) => {
      const d = addDays(start, i);
      return {
        label: `${d.getDate()}/${d.getMonth() + 1}`,
        value: 0,
        day: startOfDay(d).getTime(),
      };
    });
    for (const s of curSales) {
      const day = startOfDay(new Date(s.createdAt)).getTime();
      const b = buckets.find((x) => x.day === day);
      if (b) b.value += s.totalCents;
    }
    return buckets;
  })();
  const chartMax = Math.max(1, ...chartBuckets.map((b) => b.value));

  // ---------- Pedidos ----------
  const orderRanges =
    orderPeriod === "todos" ? null : periodRanges(orderPeriod).cur;
  const filteredOrders = sales.filter((s) => {
    if (orderRanges && !inRange(s.createdAt, orderRanges)) return false;
    if (orderStatus === "aguardando" && s.paymentStatus === "aprovado")
      return false;
    if (
      orderStatus !== "todos" &&
      orderStatus !== "aguardando" &&
      (s.paymentStatus !== "aprovado" || s.status !== orderStatus)
    )
      return false;
    const q = normText(orderSearch.trim());
    return (
      !q ||
      normText(`${s.code} ${s.customerName} ${s.productTitle}`).includes(q)
    );
  });

  // ---------- Produtos ----------
  const categories = Array.from(
    new Set(products.map((p) => p.categoryName).filter(Boolean)),
  );
  const vitrineProducts = products.filter((p) => {
    if (vitrineCategory && p.categoryName !== vitrineCategory) return false;
    const q = normText(vitrineSearch.trim());
    return !q || normText(`${p.title} ${p.categoryName}`).includes(q);
  });
  const myProducts = products.filter((p) => p.inShowcase);
  const myActive = myProducts.filter((p) => !p.paused);
  const myPaused = myProducts.filter((p) => p.paused);
  const meusVisible = myProducts.filter((p) => {
    if (meusFilter === "ativos" && p.paused) return false;
    if (meusFilter === "pausados" && !p.paused) return false;
    const q = normText(meusSearch.trim());
    return !q || normText(p.title).includes(q);
  });

  const gainOf = (p: AffiliateProduct) => p.economics.gainWithCouponCents;

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 pt-safe backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => go("#/")}
            aria-label={t("common.backToStoreAria")}
            className="flex items-center gap-2"
          >
            <Logo height={38} />
          </button>
          {aff ? (
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-extrabold">{aff.name}</p>
              <p className="text-xs font-bold text-[var(--accent)]">
                Código {aff.code} · comissão {aff.commissionPercent}%
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => go("#/")}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
            >
              {t("common.backToStore")}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-28 pt-5">
        {!aff && (
          <section className="mx-auto max-w-md">
            <h1 className="font-display text-2xl font-black">Painel de comissões</h1>
            <p className="mt-1 text-[15px] text-[var(--dim)]">
              Este painel é privado. O link público de venda não abre suas
              métricas: entre com seu e-mail ou código e a sua senha.
            </p>
            {activationToken ? (
              <form
                className="mt-5 rounded-3xl bg-[var(--surface)] p-5 shadow-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (password.length < 8) { setAuthError("Crie uma senha com pelo menos 8 caracteres."); return; }
                  if (password !== passwordConfirm) { setAuthError("As senhas não conferem."); return; }
                  activate.mutate();
                }}
              >
                <h2 className="font-display text-lg font-extrabold">Ativar seu acesso privado</h2>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Crie a senha do seu painel. Este link vale uma vez e
                  expira em 72 horas; depois, você entra com e-mail/código e senha.
                </p>
                <label className="mt-4 block text-sm font-semibold" htmlFor="aff-new-password">Nova senha</label>
                <input id="aff-new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={affInputCls} />
                <label className="mt-3 block text-sm font-semibold" htmlFor="aff-new-password-confirm">Repita a senha</label>
                <input id="aff-new-password-confirm" type="password" autoComplete="new-password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} className={affInputCls} />
                {authError && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{authError}</p>}
                <button type="submit" disabled={activate.isPending} className="font-display mt-4 min-h-12 w-full rounded-full bg-[var(--accent)] font-black text-white disabled:opacity-50">
                  {activate.isPending ? "Ativando..." : "Criar senha e entrar"}
                </button>
              </form>
            ) : (
              <form
                className="mt-5 rounded-3xl bg-[var(--surface)] p-5 shadow-sm"
                onSubmit={(e) => { e.preventDefault(); setAuthError(""); login.mutate(); }}
              >
                <label className="block text-sm font-semibold" htmlFor="aff-identifier">E-mail ou código</label>
                <input id="aff-identifier" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Seu e-mail ou código" className={affInputCls} />
                <label className="mt-3 block text-sm font-semibold" htmlFor="aff-password">Senha</label>
                <input id="aff-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={affInputCls} />
                {authError && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{authError}</p>}
                <button type="submit" disabled={login.isPending || !identifier.trim() || !password} className="font-display mt-4 min-h-12 w-full rounded-full bg-[var(--accent)] font-black text-white disabled:opacity-50">
                  {login.isPending ? "Entrando..." : "Entrar no meu painel"}
                </button>
                <p className="mt-3 text-center text-sm text-[var(--dim)]">
                  Ainda não criou sua senha? Peça à VF Shop o link privado de ativação.
                </p>
              </form>
            )}
            <p className="mt-4 text-center text-sm text-[var(--dim)]">
              Ainda não é parceira?{" "}
              <button type="button" onClick={() => go("#/afiliado/cadastro")} className="font-semibold text-[var(--accent)] underline underline-offset-2">
                Fazer cadastro
              </button>
            </p>
          </section>
        )}

        {aff && data && detail && (
          <section aria-label={`Detalhe de ${detail.title}`}>
            <button
              type="button"
              onClick={() => setDetailSlug("")}
              className="flex min-h-11 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold shadow-sm"
            >
              <ArrowLeft size={16} /> Voltar
            </button>
            <div className="mt-4 flex items-start gap-3">
              {detail.photo && (
                <img
                  src={resolveMedia(detail.photo)}
                  alt={detail.title}
                  className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                  loading="lazy"
                />
              )}
              <div className="min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                    detail.paused
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${detail.paused ? "bg-amber-500" : "bg-emerald-500"}`}
                  />
                  {detail.paused ? "Pausado" : "Vendendo"}
                </span>
                <h1 className="font-display mt-1.5 text-xl font-black leading-snug">
                  {detail.customTitle || detail.title}
                </h1>
                <p className="text-sm font-semibold text-[var(--dim)]">
                  {detail.categoryName}
                  {detail.marketReferenceCents > detail.salePriceCents
                    ? ` · referência de mercado ${fmtBRL(detail.marketReferenceCents)}`
                    : ""}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => go(productLink(aff.code, detail.slug))}
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold shadow-sm"
              >
                <Eye size={16} /> Ver página de venda
              </button>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    fullLink(productLink(aff.code, detail.slug)),
                  ).then((ok) =>
                    showToast(ok ? "Seu link foi copiado!" : "Não consegui copiar."),
                  )
                }
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold shadow-sm"
              >
                <Link2 size={16} /> Copiar meu link
              </button>
              <button
                type="button"
                disabled={saveProductState.isPending}
                onClick={() => void togglePause(detail)}
                className={`flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold disabled:opacity-50 ${
                  detail.paused
                    ? "bg-emerald-600 text-white"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {detail.paused ? <CirclePlay size={16} /> : <CirclePause size={16} />}
                {detail.paused ? "Reativar vendas" : "Pausar vendas"}
              </button>
            </div>
            <div className="mt-3">
              <CopyField
                text={fullLink(productLink(aff.code, detail.slug))}
                label={`Copiar link de venda de ${detail.title}`}
              />
            </div>
            <p className="mt-3 text-sm text-[var(--dim)]">
              Defina o preço final que o cliente vê no seu link e edite a
              página em blocos: só a sua cópia muda, nunca o produto do dono.
            </p>
            <div className="mt-3">
              <AffiliateProductEditor
                key={detail.slug}
                code={aff.code}
                product={detail}
                detail
              />
            </div>
          </section>
        )}

        {aff && data && !detail && tab === "inicio" && (
          <section aria-label="Início do painel do afiliado">
            <h1 className="font-display text-3xl font-black">
              Detalhes das vendas
            </h1>
            <p className="mt-1 text-[15px] text-[var(--dim)]">
              Olá, {aff.name.split(" ")[0]}! Acompanhe o desempenho das suas
              vendas em tempo real.
            </p>
            {!aff.active && (
              <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                {t("aff.paused")}
              </p>
            )}
            <div className="mt-4 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
              <p className="text-sm font-semibold text-[var(--dim)]">
                Seu link de divulgação
              </p>
              <div className="mt-2">
                <CopyField
                  text={fullLink(`#/?ref=${aff.code}`)}
                  label={t("aff.copyLinkAria")}
                />
              </div>
              <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
                Comissão de {aff.commissionPercent}% · taxa de {aff.feePercent}%
                · ganho líquido = adicional + comissão − taxa, sobre o valor
                já com cupom/desconto · {aff.clicks} cliques no seu link
              </p>
            </div>

            <AffiliatePushPanel code={aff.code} />
            <div className="mt-4">
              <label htmlFor="aff-period" className="sr-only">
                Período
              </label>
              <select
                id="aff-period"
                value={period}
                onChange={(e) => setPeriod(e.target.value as Period)}
                className="font-display min-h-12 w-full rounded-full bg-[var(--text)] px-5 font-extrabold text-white outline-none sm:w-auto"
              >
                {PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>
                    Período: {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
              <p className="text-sm font-semibold text-[var(--dim)]">
                Comissão a receber
              </p>
              <p className="font-display text-4xl font-black">
                {fmtBRL(data.totals.commissionPendingCents)}
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-[var(--dim)]">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--orange)]" />
                Sua comissão no período: {fmtBRL(curRevenue)} · já pago:{" "}
                {fmtBRL(data.totals.commissionPaidCents)}
              </p>
              <div
                className="mt-5 flex h-36 items-end gap-1"
                role="img"
                aria-label={`Gráfico de comissão do período: total ${fmtBRL(curRevenue)}`}
              >
                {chartBuckets.map((b, i) => (
                  <div
                    key={i}
                    className="flex min-w-0 flex-1 flex-col items-center gap-1"
                    title={`${b.label}: ${fmtBRL(b.value)}`}
                  >
                    <div
                      className={`w-full rounded-t-lg ${b.value > 0 ? "bg-[var(--orange)]" : "bg-[var(--border)]"}`}
                      style={{
                        height: `${Math.max(3, (b.value / chartMax) * 112)}px`,
                      }}
                    />
                    {(chartBuckets.length <= 12 ||
                      i % 5 === 0 ||
                      i === chartBuckets.length - 1) && (
                      <span className="text-[10px] font-bold text-[var(--dim)]">
                        {b.label}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {curSales.length === 0 && (
                <p className="mt-2 text-center text-sm font-semibold text-[var(--dim)]">
                  Sem vendas pagas neste período ainda. Pegue um produto na
                  Vitrine e divulgue seu link!
                </p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <StatCard
                icon={ShoppingCart}
                label="Vendas"
                value={String(curSales.length)}
                sub={`${deltaLabel(curSales.length, prevSales.length)} ${ranges.prevLabel}`}
              />
              <StatCard
                icon={TrendingUp}
                label="Comissão no período"
                value={fmtBRL(curRevenue)}
                sub={`${deltaLabel(curRevenue, prevRevenue)} ${ranges.prevLabel}`}
              />
              <StatCard
                icon={HandCoins}
                label="Comissão líquida"
                value={fmtBRL(curCommission)}
                sub={`${deltaLabel(curCommission, prevCommission)} ${ranges.prevLabel}`}
              />
              <StatCard
                icon={ReceiptText}
                label="Comissão média por venda"
                value={fmtBRL(curTicket)}
                sub={`${deltaLabel(curTicket, prevTicket)} ${ranges.prevLabel}`}
              />
            </div>

            <button
              type="button"
              onClick={() => openTab("vitrine")}
              className="font-display mt-4 flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[var(--orange)] px-5 py-3.5 font-black text-white shadow-sm"
            >
              <Store size={19} /> Buscar produtos na vitrine
            </button>
          </section>
        )}

        {aff && data && !detail && tab === "pedidos" && (
          <section aria-label="Pedidos do afiliado">
            <h1 className="font-display text-3xl font-black">Pedidos</h1>
            <p className="mt-1 text-[15px] text-[var(--dim)]">
              Acompanhe cada pedido feito pelo seu link — do checkout à
              entrega.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <StatCard
                icon={ShoppingCart}
                label="Pedidos gerados (todos)"
                value={String(sales.length)}
              />
              <StatCard
                icon={Truck}
                label="Em trânsito"
                value={String(
                  sales.filter(
                    (s) => s.paymentStatus === "aprovado" && s.status === "enviado",
                  ).length,
                )}
              />
              <StatCard
                icon={BadgeCheck}
                label="Comissão confirmada"
                value={fmtBRL(sum(approved, (s) => s.totalCents))}
              />
              <StatCard
                icon={Wallet}
                label="Comissão líquida"
                value={fmtBRL(sum(approved, (s) => s.commissionCents))}
              />
              <StatCard
                icon={Clock}
                label="Aguardando pagamento"
                value={String(
                  sales.filter((s) => s.paymentStatus === "aguardando").length,
                )}
              />
              <StatCard
                icon={PiggyBank}
                label="A receber"
                value={fmtBRL(data.totals.commissionPendingCents)}
              />
            </div>

            <div className="mt-4 space-y-3">
              <ChipRow
                options={[
                  { id: "todos", label: "Todos os períodos" },
                  ...PERIODS.map((p) => ({ id: p.id, label: p.label })),
                ]}
                value={orderPeriod}
                onChange={(id) => setOrderPeriod(id as Period | "todos")}
              />
              <label htmlFor="aff-order-status" className="sr-only">
                Status do pedido
              </label>
              <select
                id="aff-order-status"
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value)}
                className="font-display min-h-12 w-full rounded-full bg-[var(--text)] px-5 font-extrabold text-white outline-none"
              >
                <option value="todos">Status: Todos</option>
                <option value="aguardando">Aguardando pagamento</option>
                <option value="confirmado">Confirmado</option>
                <option value="preparacao">Em preparação</option>
                <option value="enviado">Enviado</option>
                <option value="entregue">Entregue</option>
              </select>
              <SearchBox
                value={orderSearch}
                onChange={setOrderSearch}
                placeholder="Buscar por código, cliente ou produto…"
                label="Buscar pedido"
              />
            </div>

            {filteredOrders.length === 0 ? (
              <div className="mt-4 rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
                <ReceiptText size={30} className="mx-auto text-[var(--dim)]" />
                <p className="font-display mt-2 font-extrabold">
                  Nenhum pedido aqui ainda
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Quando alguém comprar pelo seu link, o pedido aparece nesta
                  lista.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {filteredOrders.map((sale) => {
                  const st = saleStatus(sale);
                  return (
                    <li
                      key={sale.code}
                      className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-display font-black">{sale.code}</p>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-extrabold ${st.cls}`}
                        >
                          ● {st.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">
                        {dateTime(sale.createdAt)}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-bold">
                            {sale.customerName || "Cliente"}
                          </p>
                          <p className="truncate text-sm text-[var(--dim)]">
                            {sale.productTitle}
                            {sale.quantity > 1 ? ` × ${sale.quantity}` : ""}
                          </p>
                        </div>
                        <p className="font-display shrink-0 text-lg font-black">
                          {fmtBRL(sale.totalCents)}
                        </p>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1">
                          {paymentLabel(sale.paymentMethod)}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                          {sale.paymentStatus === "aprovado" ? `Sua comissão: ${fmtBRL(sale.commissionCents)}` : `Comissão prevista: ${fmtBRL(sale.commissionCents)} — após o pagamento`}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 ${
                            sale.commissionPaid
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {sale.commissionPaid
                            ? "Comissão paga"
                            : sale.paymentStatus === "aprovado"
                              ? "Comissão a receber"
                              : "Comissão após o pagamento"}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {aff && data && !detail && tab === "pedidos" && (
          <AffiliateCustomers code={aff.code} />
        )}

        {aff && data && !detail && tab === "vitrine" && (
          <section aria-label="Vitrine de produtos para afiliados">
            <h1 className="font-display text-3xl font-black">Vitrine</h1>
            <p className="mt-1 text-[15px] text-[var(--dim)]">
              Escolha um produto, pegue seu link e comece a vender. A
              comissão é sua em cada venda pelo seu link.
            </p>
            <div className="mt-4 space-y-3">
              <SearchBox
                value={vitrineSearch}
                onChange={setVitrineSearch}
                placeholder="Buscar produtos por nome ou categoria…"
                label="Buscar produtos na vitrine"
              />
              <ChipRow
                options={[
                  { id: "", label: "Todos" },
                  ...categories.map((c) => ({ id: c, label: c })),
                ]}
                value={vitrineCategory}
                onChange={setVitrineCategory}
              />
              <p className="text-sm font-semibold text-[var(--dim)]">
                <strong className="text-[var(--text)]">
                  {vitrineProducts.length} produtos
                </strong>{" "}
                em {vitrineCategory || "Todos"}
              </p>
            </div>
            {vitrineProducts.length === 0 ? (
              <p className="mt-4 rounded-3xl bg-[var(--surface)] p-6 text-center font-semibold text-[var(--dim)] shadow-sm">
                Nenhum produto encontrado com essa busca.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {vitrineProducts.map((p) => (
                  <article
                    key={p.slug}
                    className="overflow-hidden rounded-3xl bg-[var(--surface)] shadow-sm"
                  >
                    <div className="relative">
                      {p.photo ? (
                        <img
                          src={resolveMedia(p.photo)}
                          alt={p.title}
                          className="aspect-[4/3] w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="flex aspect-[4/3] w-full items-center justify-center bg-[var(--space-surface-alt)] text-[var(--dim)]">
                          <Package size={36} />
                        </span>
                      )}
                      {p.inShowcase && (
                        <span className="absolute left-3 top-3 rounded-full bg-emerald-600 px-3 py-1 text-xs font-black uppercase text-white">
                          ✓ Na sua vitrine
                        </span>
                      )}
                      {p.hot && (
                        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-[var(--orange)] px-3 py-1 text-xs font-black uppercase text-white">
                          <Flame size={13} /> Em alta
                        </span>
                      )}
                    </div>
                    <div className="p-4">
                      {p.categoryName && (
                        <span className="rounded-full bg-[var(--accent)]/10 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--accent)]">
                          {p.categoryName}
                        </span>
                      )}
                      <h2 className="font-display mt-1.5 line-clamp-2 font-extrabold leading-snug">
                        {p.title}
                      </h2>
                      {p.hot && (
                        <p className="mt-1 text-xs font-bold text-[var(--orange)]">
                          {p.storeSalesCount} vendas na loja
                        </p>
                      )}
                      <div className="mt-2 flex items-end justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                            Preço de venda
                          </p>
                          <p className="font-display text-2xl font-black text-[var(--accent)]">
                            {fmtBRL(p.salePriceCents)}
                          </p>
                          {p.marketReferenceCents > p.salePriceCents && (
                            <p className="text-xs font-semibold text-[var(--dim)]">
                              Referência de mercado:{" "}
                              {fmtBRL(p.marketReferenceCents)}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                            Você ganha
                          </p>
                          <p className="font-display text-lg font-black text-emerald-700">
                            {fmtBRL(gainOf(p))}
                          </p>
                          <p className="text-xs font-semibold text-[var(--dim)]">
                            líquido estimado com cupom de 10%
                            {p.economics.commissionPercent > 0
                              ? ` · comissão ${p.economics.commissionPercent}%`
                              : ""}
                          </p>
                        </div>
                      </div>
                      {p.inShowcase ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTab("meus");
                            setDetailSlug(p.slug);
                            window.scrollTo({ top: 0 });
                          }}
                          className="font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-emerald-600 font-black text-white"
                        >
                          Ver em Meus Produtos
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saveProductState.isPending}
                          onClick={() => void pickProduct(p)}
                          className="font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--orange)] font-black text-white disabled:opacity-50"
                        >
                          <Link2 size={17} /> Pegar meu link
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {aff && data && !detail && tab === "meus" && (
          <section aria-label="Meus produtos">
            <h1 className="font-display text-3xl font-black">Meus Produtos</h1>
            <p className="mt-1 text-[15px] text-[var(--dim)]">
              Os produtos que você está vendendo, com seu preço, sua comissão
              e suas vendas.
            </p>
            <button
              type="button"
              onClick={() => openTab("vitrine")}
              className="font-display mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--orange)] px-5 font-black text-white shadow-sm"
            >
              <ShoppingCart size={18} /> Buscar produtos na vitrine
            </button>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <StatCard
                icon={Package}
                label="Produtos ativos"
                value={String(myActive.length + data.imports.length)}
              />
              <StatCard
                icon={Store}
                label="Total na vitrine"
                value={String(products.length)}
              />
            </div>
            <div className="mt-4 space-y-3">
              <SearchBox
                value={meusSearch}
                onChange={setMeusSearch}
                placeholder="Buscar nos meus produtos…"
                label="Buscar nos meus produtos"
              />
              <ChipRow
                options={[
                  { id: "todos", label: `Todos (${myProducts.length})` },
                  { id: "ativos", label: `Ativos (${myActive.length})` },
                  { id: "pausados", label: `Pausados (${myPaused.length})` },
                ]}
                value={meusFilter}
                onChange={setMeusFilter}
              />
            </div>
            {myProducts.length === 0 && data.imports.length === 0 ? (
              <div className="mt-4 rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
                <Package size={30} className="mx-auto text-[var(--dim)]" />
                <p className="font-display mt-2 font-extrabold">
                  Você ainda não pegou nenhum produto
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Vá na Vitrine, escolha um produto e toque em “Pegar meu
                  link”. Ele aparece aqui para você editar preço e página.
                </p>
              </div>
            ) : meusVisible.length === 0 && data.imports.length === 0 ? (
              <p className="mt-4 rounded-3xl bg-[var(--surface)] p-6 text-center font-semibold text-[var(--dim)] shadow-sm">
                Nenhum produto neste filtro.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {meusVisible.map((p) => (
                  <li
                    key={p.slug}
                    className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDetailSlug(p.slug);
                        window.scrollTo({ top: 0 });
                      }}
                      className="flex w-full items-start gap-3 text-left"
                      aria-label={`Abrir ${p.title}`}
                    >
                      {p.photo ? (
                        <img
                          src={resolveMedia(p.photo)}
                          alt=""
                          className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--space-surface-alt)] text-[var(--dim)]">
                          <Package size={24} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="font-display line-clamp-2 font-extrabold leading-snug">
                          {p.customTitle || p.title}
                        </span>
                        <span
                          className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-extrabold ${
                            p.paused
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${p.paused ? "bg-amber-500" : "bg-emerald-500"}`}
                          />
                          {p.paused ? "Pausado" : "Ativo"}
                        </span>
                      </span>
                      <ChevronRight size={20} className="mt-1 shrink-0 text-[var(--dim)]" />
                    </button>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[var(--border)] pt-3 text-sm">
                      <div>
                        <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                          Venda
                        </dt>
                        <dd className="font-display font-black">
                          {fmtBRL(p.salePriceCents)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                          Referência de mercado
                        </dt>
                        <dd className="font-display font-black">
                          {p.marketReferenceCents > 0
                            ? fmtBRL(p.marketReferenceCents)
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                          Ganho líquido c/ cupom 10%
                        </dt>
                        <dd className="font-display font-black text-emerald-700">
                          {fmtBRL(gainOf(p))}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                          Vendas (mês)
                        </dt>
                        <dd className="font-display font-black">
                          {p.salesMonthCount}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}

            {data.imports.length > 0 && (
              <div className="mt-6">
                <h2 className="font-display text-lg font-extrabold">
                  Produtos que você importou
                </h2>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Só seus, vendidos só pelo seu link.
                </p>
                <div className="mt-3 space-y-4">
                  {data.imports.map((p) => (
                    <AffiliateImportEditor
                      key={p.slug}
                      code={aff.code}
                      product={p}
                      commissionPercent={aff.commissionPercent}
                      feePercent={aff.feePercent}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {aff && data && !detail && tab === "mais" && maisScreen === "menu" && (
          <section aria-label="Mais opções do painel">
            <h1 className="font-display text-3xl font-black">Mais</h1>
            <p className="mt-1 text-[15px] text-[var(--dim)]">
              Tudo do seu painel em um lugar só.
            </p>
            <nav
              aria-label="Menu do painel do afiliado"
              className="mt-4 overflow-hidden rounded-3xl bg-[var(--surface)] shadow-sm"
            >
              {[
                {
                  icon: LayoutDashboard,
                  label: "Dashboard",
                  action: () => openTab("inicio"),
                },
                {
                  icon: Package,
                  label: "Meus Produtos",
                  badge: String(myProducts.length),
                  action: () => openTab("meus"),
                },
                {
                  icon: Store,
                  label: "Vitrine",
                  action: () => openTab("vitrine"),
                },
                {
                  icon: ReceiptText,
                  label: "Pedidos",
                  badge: String(sales.length),
                  action: () => openTab("pedidos"),
                },
                {
                  icon: TicketPercent,
                  label: "Cupons",
                  action: () => setMaisScreen("cupons"),
                },
                {
                  icon: Download,
                  label: "Importar produto",
                  action: () => setMaisScreen("importar"),
                },
                {
                  icon: Store,
                  label: "Minha logomarca",
                  action: () => setMaisScreen("logomarca"),
                },
                {
                  icon: Target,
                  label: "Meus pixels",
                  action: () => setMaisScreen("pixels"),
                },
                {
                  icon: Bot,
                  label: "Assistente",
                  action: () => setMaisScreen("assistente"),
                },
                {
                  icon: Wallet,
                  label: "Financeiro",
                  action: () => setMaisScreen("financeiro"),
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className="flex min-h-14 w-full items-center gap-3 border-b border-[var(--border)] px-4 text-left last:border-b-0"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent)]/10 text-[var(--accent)]">
                    <item.icon size={19} />
                  </span>
                  <span className="flex-1 font-bold">{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--dim)]">
                      {item.badge}
                    </span>
                  )}
                  <ChevronRight size={18} className="text-[var(--dim)]" />
                </button>
              ))}
            </nav>
            {/* Baixar o aplicativo da loja: mesmo app, com atalho para
                este painel; some quando já aberto pelo ícone. */}
            <div className="mt-4 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
              <InstallAppButton variant="light" />
            </div>
            <AffiliatePushPanel code={aff.code} />
            <AffiliateStoreCustomizationPanel aff={aff} />
            <div className="mt-4 flex items-center gap-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
              <span className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--orange)] font-black text-white">
                {aff.name
                  .split(" ")
                  .slice(0, 2)
                  .map((w) => w[0] ?? "")
                  .join("")
                  .toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{aff.name}</p>
                <p className="truncate text-sm text-[var(--dim)]">
                  {aff.email || `Código ${aff.code}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void api.logoutAffiliate({ sessionToken: affiliateSessionToken() }).catch(() => undefined);
                  clearAffiliateSession();
                  setCode("");
                  setCodeInput("");
                  setIdentifier("");
                  setTab("inicio");
                  setDetailSlug("");
                  void queryClient.invalidateQueries({ queryKey: ["affiliate-panel"] });
                }}
                className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-extrabold text-red-600"
              >
                <LogOut size={17} /> Sair
              </button>
            </div>
          </section>
        )}

        {aff && data && !detail && tab === "mais" && maisScreen !== "menu" && (
          <section aria-label="Seção do painel do afiliado">
            <button
              type="button"
              onClick={() => setMaisScreen("menu")}
              className="flex min-h-11 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-bold shadow-sm"
            >
              <ArrowLeft size={16} /> Voltar
            </button>
            <div className="mt-4">
              {maisScreen === "cupons" && (
                <AffiliateCouponsSection
                  code={aff.code}
                  coupons={data.coupons}
                  products={products}
                />
              )}
              {maisScreen === "importar" && (
                <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
                  <h1 className="font-display text-xl font-black">
                    {t("aff.importTitle")}
                  </h1>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    {t("aff.importSub")}
                  </p>
                  <div className="mt-4">
                    <AffiliateImportSection
                      code={aff.code}
                      imports={data.imports}
                      commissionPercent={aff.commissionPercent}
                      feePercent={aff.feePercent}
                    />
                  </div>
                </div>
              )}
              {maisScreen === "logomarca" && (
                <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
                  <h1 className="font-display text-xl font-black">Minha logomarca</h1>
                  <p className="mt-1 text-sm text-[var(--dim)]">Coloque a sua logomarca no lugar da VF Shop nas páginas do seu link. A loja oficial e os outros afiliados não mudam.</p>
                  <div className="mt-4">
                    <AffiliateBrandingForm code={aff.code} initialLogo={aff.customLogoUrl} initialName={aff.customStoreName} />
                  </div>
                </div>
              )}
              {maisScreen === "pixels" && (
                <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
                  <h1 className="font-display text-xl font-black">
                    {t("aff.pixelsTitle")}
                  </h1>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    {t("aff.pixelsSub")}
                  </p>
                  <div className="mt-4">
                    <AffiliatePixelsForm code={aff.code} initial={aff.pixels} />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                    {t("aff.pixelsNote")}
                  </p>
                </div>
              )}
              {maisScreen === "assistente" && (
                <AssistantBox affiliateCode={aff.code} />
              )}
              {maisScreen === "financeiro" && (
                <div>
                  <h1 className="font-display text-3xl font-black">
                    Financeiro
                  </h1>
                  <p className="mt-1 text-[15px] text-[var(--dim)]">
                    Suas comissões: o que já foi pago e o que está a receber.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <StatCard
                      icon={Clock}
                      label="A receber"
                      value={fmtBRL(data.totals.commissionPendingCents)}
                    />
                    <StatCard
                      icon={BadgeCheck}
                      label="Já pago"
                      value={fmtBRL(data.totals.commissionPaidCents)}
                    />
                    <StatCard
                      icon={CircleDollarSign}
                      label="Comissão total"
                      value={fmtBRL(data.totals.commissionCents)}
                    />
                    <StatCard
                      icon={TrendingUp}
                      label="Comissão no período"
                      value={fmtBRL(data.totals.revenueCents)}
                    />
                  </div>
                  <p className="mt-3 rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm shadow-sm">
                    Neste mês: {data.totals.monthSalesCount} venda(s) paga(s) ·{" "}
                    {fmtBRL(data.totals.monthRevenueCents)} de comissão ·{" "}
                    {fmtBRL(data.totals.monthCommissionCents)} de comissão.
                  </p>
                  <AffiliateFinancePanel aff={aff} />
                  {data.byProduct.length > 0 && (
                    <div className="mt-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
                      <h2 className="font-display text-lg font-extrabold">
                        Ganhos por produto
                      </h2>
                      <ul className="mt-2 divide-y divide-[var(--border)]">
                        {data.byProduct.map((bp) => (
                          <li
                            key={bp.slug}
                            className="flex flex-wrap items-center gap-2 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-display truncate font-extrabold">
                                {bp.title}
                              </p>
                              <p className="text-xs text-[var(--dim)]">
                                {bp.salesCount} venda(s) paga(s) ·{" "}
                                {fmtBRL(bp.revenueCents)} de comissão
                              </p>
                            </div>
                            <p className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700">
                              + {fmtBRL(bp.commissionCents)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {aff && (
        <nav
          aria-label="Navegação do painel do afiliado"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-safe shadow-[0_-4px_20px_rgba(14,27,44,0.08)]"
        >
          <div className="mx-auto grid max-w-3xl grid-cols-5">
            {(
              [
                { id: "inicio", label: "Início", icon: Home },
                { id: "pedidos", label: "Pedidos", icon: ReceiptText },
                { id: "vitrine", label: "Vitrine", icon: Store },
                { id: "meus", label: "Meus", icon: Package },
                { id: "mais", label: "Mais", icon: Menu },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => openTab(item.id)}
                  className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-extrabold ${
                    active ? "text-[var(--orange)]" : "text-[var(--dim)]"
                  }`}
                >
                  {active && (
                    <span className="absolute inset-x-6 top-0 h-1 rounded-b-full bg-[var(--orange)]" />
                  )}
                  <item.icon size={23} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {toast && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md rounded-full bg-[var(--text)] px-5 py-3 text-center text-sm font-bold text-white shadow-lg"
        >
          {toast}
        </p>
      )}
    </div>
  );
}
