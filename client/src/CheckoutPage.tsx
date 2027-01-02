import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
BadgePercent,
Banknote,
Barcode,
Check,
ChevronDown,
CreditCard,
Lock,
Minus,
PiggyBank,
Plus,
QrCode,
RotateCcw,
ShieldCheck,
Star,
Truck,
Wallet,
} from "lucide-react";
import { api } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import {
Footer,
Logo,
OfferTopBar,
WhatsAppSupport,
deliveryRangeParts,
galleryOf,
parseDeliveryEta,
resolveMedia,
tierPercentFor,
type Settings,
withNoTranslate,
KitSelector,
brushIntlIncludedCents,
} from "./lib";
import { useLocale } from "./i18n";
import { readAttribution } from "./attribution";
import { takeWelcomeCoupon } from "./WelcomePopup";
import { clearBagDraft, readBagDraft } from "./draft";
import { trackFunnelEvent, useAllAdPixels, useCookieConsentAccepted } from "./pixels";
import {
  CARD_BRAND_LABELS,
  detectCardBrand,
  expiryValid,
  installmentPerCents,
  luhnValid,
  maskCardExpiry,
  maskCardNumber,
  tokenizeCard,
} from "./mercadopago";

const FIELDS = actionFields<typeof Actions>();

// Produto oculto de teste interno da Appmax: checkout travado em
// 1 unidade, Pix, frete padrão grátis, sem cupom e sem order bump,
// para o total fechar exatamente R$ 5,00.
const APPMAX_TEST_SLUG = "produto-de-teste-interno-appmax-pix-5";
const PAYPAL_TEST_1USD_SLUG = "international-test-product-us-1-00-checkout";

function go(hash: string) {
  window.location.hash = hash;
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25";
const labelCls = "mb-1 block text-sm font-semibold";

function maskCPF(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}
/**
 * National digits of a Brazilian phone (DDD + number), dropping a leading
 * country code 55 when the typed/pasted value carries one. Accepts numbers
 * with 10 digits (fixo / celular sem o 9) or 11 digits (celular com o 9).
 *
 * The mask itself renders a "+55" prefix, so while the customer types,
 * the raw input value always starts with the country code digits — if
 * those were kept, the DDD would wrongly become "55" after the second
 * keystroke and the field could never be filled correctly (the bug the
 * owner reported). So: when the value carries mask characters (+ or
 * parentheses) the leading 55 is the mask's own prefix and is always
 * dropped; a plain pasted digit string drops it only when it is longer
 * than a national number (i.e. it really carries the country code).
 */
export function phoneNationalDigits(v: string): string {
  const fromMask = v.includes("+") || v.includes("(");
  let d = v.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length > 11 || fromMask)) d = d.slice(2);
  return d.slice(0, 11);
}

export function isValidBRPhone(v: string): boolean {
  const d = phoneNationalDigits(v);
  if (d.length !== 10 && d.length !== 11) return false;
  const ddd = Number(d.slice(0, 2));
  return ddd >= 11 && ddd <= 99;
}

function maskPhone(v: string): string {
  const d = phoneNationalDigits(v);
  if (!d.length) return "";
  if (d.length <= 2) return `+55 (${d}`;
  if (d.length <= 6) return `+55 (${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `+55 (${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `+55 (${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
function maskCEP(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

// ---------------------------------------------------------------------------
// Checkout próprio de cartão (dentro da loja)
//
// Os dados do cartão são digitados aqui e tokenizados no navegador com a
// Public Key do Mercado Pago — para o servidor vai SÓ o token, as parcelas
// e a bandeira. Os dados do cartão nunca passam pelo servidor da loja nem
// são salvos em lugar nenhum.
// ---------------------------------------------------------------------------
type CardForm = {
  number: string;
  name: string;
  expiry: string;
  cvv: string;
  installments: number;
};
const emptyCardForm = (): CardForm => ({
  number: "",
  name: "",
  expiry: "",
  cvv: "",
  installments: 1,
});

function cardFormValid(f: CardForm): boolean {
  return (
    luhnValid(f.number) &&
    f.name.trim().length >= 3 &&
    expiryValid(f.expiry) &&
    /^\d{3,4}$/.test(f.cvv.replace(/\D/g, "")) &&
    f.installments >= 1 &&
    f.installments <= 12
  );
}

/** Rótulo das parcelas: "À vista" ou "12x de R$ 10,83". */
function installmentLabel(
  money: (cents: number) => string,
  tr: (k: string, params?: Record<string, string | number>) => string,
  chargeCents: number,
  n: number,
): string {
  if (n <= 1) return tr("checkout.cardInstallmentCash", { v: money(chargeCents) });
  return tr("checkout.cardInstallmentOption", {
    n,
    v: money(installmentPerCents(chargeCents, n)),
  });
}

/**
 * Formulário do cartão dentro da loja: número (com máscara e bandeira),
 * nome impresso, validade, CVV e parcelas de 1x a 12x.
 */
function CardFormFields({
  form,
  onChange,
  chargeCents,
  idPrefix,
  appmaxForm = false,
  pagarmeForm = false,
  gatewayName = "Mercado Pago",
  pagarmeIndex = 0,
  maxInstallments = 12,
}: {
  form: CardForm;
  onChange: (f: CardForm) => void;
  chargeCents: number;
  idPrefix: string;
  appmaxForm?: boolean;
  pagarmeForm?: boolean;
  gatewayName?: string;
  pagarmeIndex?: number;
  maxInstallments?: number;
}) {
  const { t: tr, money } = useLocale();
  const digits = form.number.replace(/\D/g, "");
  const brand = detectCardBrand(form.number);
  const numberError = digits.length >= 13 && !luhnValid(form.number);
  const expiryError = form.expiry.length === 5 && !expiryValid(form.expiry);
  const cvvDigits = form.cvv.replace(/\D/g, "");
  const cvvError = cvvDigits.length >= 3 && !/^\d{3,4}$/.test(cvvDigits);
  const nameError = form.name.trim().length > 0 && form.name.trim().length < 3;
  // Appmax: cada parcela precisa ser de pelo menos R$ 5,00. Numa
  // parte pequena do dividido, 12x pode ficar abaixo disso e a
  // cobrança é recusada — o seletor só oferece o que a Appmax aceita.
  const effectiveMaxInstallments = appmaxForm
    ? Math.max(1, Math.min(maxInstallments, Math.floor(chargeCents / 500) || 1))
    : Math.min(12, Math.max(1, maxInstallments));
  const errCls = "mt-1 text-xs font-semibold text-red-600";
  const Wrapper = appmaxForm || pagarmeForm ? "form" : "div";
  const [expMonth = "", expYear = ""] = form.expiry.split("/");
  return (
    <Wrapper
      {...(appmaxForm
        ? { "data-appmax-checkout": true, method: "POST", onSubmit: (e: React.FormEvent) => e.preventDefault() }
        : pagarmeForm
          ? { "data-pagarmecheckout-form": true, method: "POST", onSubmit: (e: React.FormEvent) => e.preventDefault() }
          : {})}
      className="mt-3 rounded-xl border-2 border-[var(--border)] p-4"
    >
      {appmaxForm && (
        <>
          <input type="hidden" name="card-number" value={digits} readOnly />
          <input type="hidden" name="card-holder-name" value={form.name} readOnly />
          <input type="hidden" name="exp-month" value={expMonth} readOnly />
          <input type="hidden" name="exp-year" value={expYear} readOnly />
          <input type="hidden" name="cvv" value={cvvDigits} readOnly />
        </>
      )}
      {pagarmeForm && (
        <>
          {/* tokenizecard.js lê estes campos e devolve só o token;
              o índice casa a resposta com a parte do dividido. */}
          <input type="hidden" name={`holder-name-${pagarmeIndex}`} data-pagarmecheckout-element={`holder_name-${pagarmeIndex}`} value={form.name} readOnly />
          <input type="hidden" name={`card-number-${pagarmeIndex}`} data-pagarmecheckout-element={`number-${pagarmeIndex}`} value={digits} readOnly />
          <input type="hidden" name={`exp-month-${pagarmeIndex}`} data-pagarmecheckout-element={`exp_month-${pagarmeIndex}`} value={expMonth} readOnly />
          <input type="hidden" name={`exp-year-${pagarmeIndex}`} data-pagarmecheckout-element={`exp_year-${pagarmeIndex}`} value={expYear} readOnly />
          <input type="hidden" name={`cvv-${pagarmeIndex}`} data-pagarmecheckout-element={`cvv-${pagarmeIndex}`} value={cvvDigits} readOnly />
          <input type="hidden" name="vf-part-index" value={pagarmeIndex} readOnly />
        </>
      )}
      <p className="font-display flex items-center gap-2 text-sm font-extrabold">
        <CreditCard size={17} className="text-[var(--accent)]" />
        {tr("checkout.cardTitle")}
      </p>
      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor={`${idPrefix}-number`} className={labelCls}>
            {tr("checkout.cardNumber")}
          </label>
          <div className="relative">
            <input
              id={`${idPrefix}-number`}
              inputMode="numeric"
              autoComplete="cc-number"
              value={form.number}
              onChange={(e) => onChange({ ...form, number: maskCardNumber(e.target.value) })}
              placeholder="1234 5678 9012 3456"
              maxLength={23}
              className={inputCls}
            />
            {brand && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-gray-100 px-2 py-0.5 text-xs font-black uppercase text-gray-700">
                {CARD_BRAND_LABELS[brand] ?? brand}
              </span>
            )}
          </div>
          {numberError && (
            <p role="alert" className={errCls}>
              {tr("checkout.cardInvalidNumber")}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${idPrefix}-name`} className={labelCls}>
            {tr("checkout.cardName")}
          </label>
          <input
            id={`${idPrefix}-name`}
            autoComplete="cc-name"
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value.toUpperCase() })}
            placeholder={tr("checkout.cardNamePh")}
            maxLength={40}
            className={inputCls}
          />
          {nameError && (
            <p role="alert" className={errCls}>
              {tr("checkout.cardInvalidName")}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${idPrefix}-expiry`} className={labelCls}>
              {tr("checkout.cardExpiry")}
            </label>
            <input
              id={`${idPrefix}-expiry`}
              inputMode="numeric"
              autoComplete="cc-exp"
              value={form.expiry}
              onChange={(e) => onChange({ ...form, expiry: maskCardExpiry(e.target.value) })}
              placeholder="MM/AA"
              maxLength={5}
              className={inputCls}
            />
            {expiryError && (
              <p role="alert" className={errCls}>
                {tr("checkout.cardInvalidExpiry")}
              </p>
            )}
          </div>
          <div>
            <label htmlFor={`${idPrefix}-cvv`} className={labelCls}>
              {tr("checkout.cardCvv")}
            </label>
            <input
              id={`${idPrefix}-cvv`}
              inputMode="numeric"
              autoComplete="cc-csc"
              value={form.cvv}
              onChange={(e) =>
                onChange({ ...form, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })
              }
              placeholder="123"
              maxLength={4}
              className={inputCls}
            />
            {cvvError && (
              <p role="alert" className={errCls}>
                {tr("checkout.cardInvalidCvv")}
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-installments`} className={labelCls}>
            {tr("checkout.cardInstallments")}
          </label>
          <select
            id={`${idPrefix}-installments`}
            value={Math.min(form.installments, effectiveMaxInstallments)}
            onChange={(e) => onChange({ ...form, installments: Number(e.target.value) })}
            className={inputCls}
          >
            {Array.from({ length: effectiveMaxInstallments }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {installmentLabel(money, tr, chargeCents, n)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
        <Lock size={13} className="mt-0.5 shrink-0 text-emerald-600" />
        {tr("checkout.cardSecureNote", { gateway: gatewayName })}
      </p>
    </Wrapper>
  );
}

type Method = "cartao" | "pix" | "boleto" | "paypal" | "stripe";

// ---------------------------------------------------------------------------
// Rascunho do checkout neste aparelho (localStorage, 7 dias)
//
// Se o cliente sair sem querer (fechar a aba, voltar, trocar de
// aplicativo) e retornar, ele continua de onde parou: produto, kit/
// quantidade, variação, cupom, etapa, nome, contato e endereço voltam
// preenchidos. Por segurança NUNCA entram no rascunho: CPF/documento,
// número do cartão, validade, CVV nem senha — esses ele redigita.
// O rascunho some ao concluir o pedido, ao tocar em "apagar" no aviso
// de restauração ou depois de 7 dias.
// ---------------------------------------------------------------------------
const CHECKOUT_DRAFT_KEY = "vf-checkout-draft-v1";
const CHECKOUT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type CheckoutDraft = {
  savedAt: number;
  productSlug: string;
  qty: number;
  variations: { name: string; option: string }[];
  step: number;
  name: string;
  email: string;
  phone: string;
  contactConsent: boolean;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  uf: string;
  shippingId: string;
  couponInput: string;
  coupon: { code: string; percent: number } | null;
  couponManual: boolean;
  bumpChecked: boolean;
  selectedBumpSlugs: string[];
  method: Method;
  split: boolean;
  part1Method: Method;
  part2Method: Method;
};

function readCheckoutDraft(): CheckoutDraft | null {
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<CheckoutDraft>;
    if (!d || typeof d.savedAt !== "number" || Date.now() - d.savedAt > CHECKOUT_DRAFT_TTL_MS) {
      localStorage.removeItem(CHECKOUT_DRAFT_KEY);
      return null;
    }
    const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");
    const method = (v: unknown, fallback: Method): Method =>
      v === "cartao" || v === "pix" || v === "boleto" || v === "paypal" || v === "stripe" ? v : fallback;
    return {
      savedAt: d.savedAt,
      productSlug: str(d.productSlug),
      qty: Math.min(20, Math.max(1, Number(d.qty) || 1)),
      variations: Array.isArray(d.variations)
        ? d.variations.filter(
            (v): v is { name: string; option: string } =>
              typeof v === "object" && v !== null &&
              typeof (v as { name?: unknown }).name === "string" &&
              typeof (v as { option?: unknown }).option === "string",
          ).slice(0, 10)
        : [],
      step: Math.min(3, Math.max(1, Number(d.step) || 1)),
      name: str(d.name), email: str(d.email), phone: str(d.phone),
      contactConsent: d.contactConsent === true,
      cep: str(d.cep), street: str(d.street), number: str(d.number),
      complement: str(d.complement), neighborhood: str(d.neighborhood),
      city: str(d.city), uf: str(d.uf),
      shippingId: str(d.shippingId) || "padrao",
      couponInput: str(d.couponInput),
      coupon:
        d.coupon && typeof d.coupon.code === "string" && typeof d.coupon.percent === "number"
          ? { code: d.coupon.code.slice(0, 40), percent: Math.min(90, Math.max(0, d.coupon.percent)) }
          : null,
      couponManual: d.couponManual === true,
      bumpChecked: d.bumpChecked !== false,
      selectedBumpSlugs: Array.isArray(d.selectedBumpSlugs)
        ? d.selectedBumpSlugs.filter((x): x is string => typeof x === "string").slice(0, 6)
        : [],
      method: method(d.method, "pix"),
      split: d.split === true,
      part1Method: method(d.part1Method, "pix"),
      part2Method: method(d.part2Method, "cartao"),
    };
  } catch {
    return null;
  }
}

function clearCheckoutDraft() {
  try { localStorage.removeItem(CHECKOUT_DRAFT_KEY); } catch { /* sem storage */ }
}

export function CheckoutPage({ settings: baseSettings }: { settings: Settings }) {
  const { t: tr, money, isIntl, locale, currency, setLocaleSession } = useLocale();
  const allPixels = useAllAdPixels(baseSettings.adPixels);
  const cookieAccepted = useCookieConsentAccepted();
  const initiateCheckoutFired = useRef("");
  // Checkout de um produto da vitrine: quando a compra veio da página
  // individual de um produto (#/produto/<slug>), TODO o checkout é
  // daquele produto — título, foto e preço dele (com o preço do
  // afiliado, se o link for dele). Sem slug, é a escova de sempre.
  // Rascunho guardado neste aparelho (lido uma vez, na abertura).
  const [draft] = useState<CheckoutDraft | null>(() => readCheckoutDraft());
  const [bag] = useState(() => readBagDraft());
  const sessionProductSlug = (() => {
    try {
      return sessionStorage.getItem("vf-product-slug") ?? "";
    } catch {
      return "";
    }
  })();
  // Voltou direto ao checkout sem passar pelo produto: retoma o
  // produto do rascunho. Veio de um produto novo: esse manda, e só os
  // dados pessoais/endereço do rascunho são reaproveitados.
  const sameDraftProduct = !sessionProductSlug || sessionProductSlug === (draft?.productSlug ?? "");
  const productSlug = sessionProductSlug || (draft?.productSlug ?? "") || (bag?.slug ?? "");
  const isAppmaxTestCheckout = productSlug === APPMAX_TEST_SLUG;
  const isPaypalTest1UsdCheckout = productSlug === PAYPAL_TEST_1USD_SLUG;
  const isInternalTestCheckout =
    isAppmaxTestCheckout || isPaypalTest1UsdCheckout;
  const refCode = (() => {
    try {
      return localStorage.getItem("vf-ref") ?? "";
    } catch {
      return "";
    }
  })();
  const catalogQuery = useQuery({
    queryKey: ["checkout-product", productSlug, refCode],
    queryFn: () => api.getCatalogProduct({ slug: productSlug, refCode }),
    enabled: productSlug.length > 0,
  });
  const catalogProduct = catalogQuery.data?.product ?? null;
  // Cliente veio pelo link de uma criadora/afiliado: o checkout
  // mostra a indicação e pré-aplica o cupom dela em vez do
  // VFSHOP10 (correção de 2027-01-02). Só no Brasil: cupom de
  // criadora brasileira não vaza para a gringa.
  const checkoutAffiliateQuery = useQuery({
    queryKey: ["checkout-affiliate", refCode, productSlug],
    queryFn: () =>
      api.getCheckoutAffiliate({
        code: refCode,
        productSlug: productSlug || "escova",
      }),
    enabled: !isIntl && refCode.length > 0 && !isInternalTestCheckout,
    staleTime: 60_000,
  });
  const checkoutAffiliate = checkoutAffiliateQuery.data?.affiliate ?? null;
  const affiliateCoupon = checkoutAffiliateQuery.data?.coupon ?? null;
  const bumpCatalogQuery = useQuery({
    queryKey: ["checkout-bumps", isIntl ? "intl" : "br", refCode],
    queryFn: () => api.getPublicCatalog({ market: isIntl ? "intl" : "br", refCode }),
    enabled: !isInternalTestCheckout && baseSettings.orderBump.carouselEnabled !== false,
    staleTime: 60_000,
  });
  // Variações escolhidas na página do produto (cor, voltagem, modelo,
  // kit): guardadas em sessionStorage pela página de vendas; validadas
  // de novo no servidor. Cada opção pode mudar o preço unitário.
  const chosenVariations: { name: string; option: string }[] = (() => {
    try {
      const raw = sessionStorage.getItem("vf-variation");
      if (!raw) return sameDraftProduct ? (draft?.variations ?? bag?.variations ?? []) : (bag?.variations ?? []);
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (v): v is { name: string; option: string } =>
          typeof v === "object" &&
          v !== null &&
          typeof (v as { name?: unknown }).name === "string" &&
          typeof (v as { option?: unknown }).option === "string",
      );
    } catch {
      return [];
    }
  })();
  // O checkout segue o mercado e o idioma do produto comprado (mesma
  // regra da página de vendas): produto só do Brasil → português e R$
  // com Mercado Pago; internacional com idioma fixo → esse idioma e US$
  // com PayPal; internacional "auto" com visitante em português →
  // inglês. A escova ("both") mantém o mercado do visitante.
  // A troca é só da visita (setLocaleSession): o checkout nunca grava
  // "vf-locale", senão um visitante no Brasil que comprar um produto
  // internacional ficaria preso na loja em inglês/dólar depois.
  useEffect(() => {
    if (!catalogProduct) return;
    if (isPaypalTest1UsdCheckout) {
      if (locale !== "en" || currency !== "USD") setLocaleSession("en", "USD");
    } else if (catalogProduct.market === "br") {
      if (locale !== "pt" || currency !== "BRL") setLocaleSession("pt", "BRL");
    } else if (catalogProduct.market === "intl") {
      if (catalogProduct.language === "en" || catalogProduct.language === "es") {
        if (locale !== catalogProduct.language) setLocaleSession(catalogProduct.language);
      } else if (locale === "pt" && currency === "BRL") {
        // Visitante no Brasil abrindo produto internacional: inglês/US$.
        // Português fora do Brasil (Portugal/€, EUA/US$) mantém o
        // idioma e a moeda do lugar dele.
        setLocaleSession("en");
      }
    }
  }, [catalogProduct, locale, currency, setLocaleSession]);
  // Sacola salva manda no mercado quando o produto vende nos dois:
  // montada na gringa, o checkout reabre na gringa (sem virar Pix/R$
  // no meio do caminho); produto só-BR ou só-gringa já força acima.
  useEffect(() => {
    if (!bag) return;
    const both = !catalogProduct || catalogProduct.market === "both";
    if (!both) return;
    if (bag.market === "intl" && !isIntl) setLocaleSession("en");
  }, [bag, catalogProduct, isIntl, setLocaleSession]);

  const settings: Settings = catalogProduct
    ? {
        ...baseSettings,
        // Checkout em inglês mostra o título em inglês do produto;
        // no mercado internacional, o preço próprio em dólar manda
        // (em R$ pela taxa do Admin, igual ao servidor cobra).
        productTitle:
          locale !== "pt" && catalogProduct.titleEn
            ? catalogProduct.titleEn
            : catalogProduct.title,
        priceCents:
          isIntl && catalogProduct.priceUsdCents > 0
            ? Math.round(catalogProduct.priceUsdCents * baseSettings.usdRate)
            : catalogProduct.priceCents,
        compareAtCents:
          isIntl && catalogProduct.compareAtUsdCents > 0
            ? Math.round(
                catalogProduct.compareAtUsdCents * baseSettings.usdRate,
              )
            : catalogProduct.compareAtCents,
        photos: catalogProduct.photos,
      }
    : {
        ...baseSettings,
        // Escova oficial: título no idioma do visitante no checkout.
        productTitle:
          locale === "en" && baseSettings.productTitleEn
            ? baseSettings.productTitleEn
            : locale === "es" && baseSettings.productTitleEs
              ? baseSettings.productTitleEs
              : baseSettings.productTitle,
      };
  const gallery = galleryOf(settings);
  const [step, setStep] = useState(() => (sameDraftProduct ? (draft?.step ?? 1) : 1));
  const [draftRestored, setDraftRestored] = useState(() => !!draft && (draft.name.trim().length > 0 || draft.email.trim().length > 0 || draft.step > 1));
  // Conferência antes de avançar: ao clicar em continuar, o cliente vê
  // um resumo dos dados digitados e confirma que está tudo certo (ou
  // volta para corrigir, sem perder nada digitado).
  const [reviewFor, setReviewFor] = useState<1 | 2 | 3 | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [qtyChoice, setQty] = useState(() => {
    const fromSession = Number(sessionStorage.getItem("vf-qty") ?? 0) || 0;
    return Math.min(20, Math.max(1, fromSession || (sameDraftProduct ? (draft?.qty ?? bag?.qty ?? 1) : (bag?.qty ?? 1))));
  });
  const qty = isInternalTestCheckout ? 1 : qtyChoice;

  // Step 1
  const [name, setName] = useState(() => draft?.name ?? "");
  const [email, setEmail] = useState(() => draft?.email ?? "");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState(() => draft?.phone ?? "");
  const [contactConsent, setContactConsent] = useState(() => draft?.contactConsent ?? false);
  // Step 2
  const [cep, setCep] = useState(() => draft?.cep ?? "");
  const [street, setStreet] = useState(() => draft?.street ?? "");
  const [number, setNumber] = useState(() => draft?.number ?? "");
  const [complement, setComplement] = useState(() => draft?.complement ?? "");
  const [neighborhood, setNeighborhood] = useState(() => draft?.neighborhood ?? "");
  const [city, setCity] = useState(() => draft?.city ?? "");
  const [uf, setUf] = useState(() => draft?.uf ?? "");
  const [cepMsg, setCepMsg] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [shippingId, setShippingId] = useState(() => (isAppmaxTestCheckout ? "padrao" : draft?.shippingId || settings.shippingOptions[0]?.id || "padrao"));
  // Coupon + payment
  const [couponInput, setCouponInput] = useState(() => (!isInternalTestCheckout && sameDraftProduct ? (draft?.couponInput ?? "") : ""));
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(() => (!isInternalTestCheckout && sameDraftProduct ? (draft?.coupon ?? null) : null));
  const [couponMsg, setCouponMsg] = useState("");
  const [couponManual, setCouponManual] = useState(
    () => !isInternalTestCheckout && sameDraftProduct && draft?.couponManual === true,
  );
  // Order bump (Admin > Order bump): produto extra opcional, marcado
  // por padrão quando está ligado no Admin; o cliente pode desmarcar.
  const [bumpChecked, setBumpChecked] = useState(() => (!isInternalTestCheckout && (draft?.bumpChecked ?? true)));
  const [selectedBumpSlugs, setSelectedBumpSlugs] = useState<string[]>(() => (!isInternalTestCheckout && sameDraftProduct ? (draft?.selectedBumpSlugs ?? []) : []));
  const [method, setMethod] = useState<Method>(() => (isAppmaxTestCheckout ? "pix" : isPaypalTest1UsdCheckout ? "paypal" : draft?.method ?? "pix"));
  // Split payment: one order paid in two parts (two cards, Pix + card, …).
  const [split, setSplit] = useState(() => (!isInternalTestCheckout && (draft?.split ?? false)));
  const [part1Method, setPart1Method] = useState<Method>(() => draft?.part1Method ?? "pix");
  const [part2Method, setPart2Method] = useState<Method>(() => draft?.part2Method ?? "cartao");
  const [part1Cents, setPart1Cents] = useState<number | null>(null);
  const [error, setError] = useState("");
  // Checkout próprio de cartão: os dados digitados ficam só aqui, no
  // navegador — na hora de confirmar, eles viram um token do Mercado
  // Pago (só o token vai para o servidor). Um formulário para o
  // pagamento único e um para cada parte do dividido.
  const [cardForm, setCardForm] = useState<CardForm>(emptyCardForm);
  const [partCardForms, setPartCardForms] = useState<[CardForm, CardForm]>([
    emptyCardForm(),
    emptyCardForm(),
  ]);
  const [cardBusy, setCardBusy] = useState(false);
  // Public Key do Mercado Pago (chave do frontend): sem ela, o cartão
  // não pode ser tokenizado — o cliente vê um aviso, em vez do
  // formulário, e o cartão fica indisponível até o dono salvar a chave.
  const hasMpPublicKey = (settings.mpPublicKey ?? "").trim().length > 0;
  // Appmax principal do Brasil: cartão tokenizado pelo Appmax JS
  // (external_id), IP coletado pelo mesmo script. Sem external_id o
  // cartão fica indisponível (Pix/boleto seguem normais).
  const appmaxActive = !isIntl && settings.brGateway === "appmax" && settings.appmaxConfigured;
  const appmaxCardReady = appmaxActive && (settings.appmaxExternalId ?? "").trim().length > 0;
  // Pagar.me principal: cartão tokenizado pelo tokenizecard.js com a
  // chave pública. Sem chave pública o cartão fica indisponível
  // (Pix/boleto seguem normais pela chave secreta no servidor).
  const pagarmeActive = !isIntl && settings.brGateway === "pagarme" && settings.pagarmeConfigured;
  const brGatewayName = settings.brGateway === "appmax" ? "Appmax" : settings.brGateway === "pagarme" ? "Pagar.me" : "Mercado Pago";
  const brGatewayConfigured = settings.brGateway === "appmax" ? settings.appmaxConfigured : settings.brGateway === "pagarme" ? settings.pagarmeConfigured : settings.mpConfigured;
  const brMaxInstallments = settings.brGateway === "appmax" ? settings.appmaxMaxInstallments || 12 : settings.brGateway === "pagarme" ? settings.pagarmeMaxInstallments || 12 : 12;
  const pagarmeCardReady = pagarmeActive && (settings.pagarmePublicKey ?? "").trim().length > 0;
  const hasCardTokenization = pagarmeActive ? pagarmeCardReady : appmaxActive ? appmaxCardReady : hasMpPublicKey;
  const [customerIp, setCustomerIp] = useState("");
  const appmaxTokenWaiters = useRef<Array<{ resolve: (t: string) => void; reject: (e: Error) => void }>>([]);
  useEffect(() => {
    if (!appmaxActive) return;
    const src = settings.appmaxEnv === "sandbox"
      ? "https://scripts.sandboxappmax.com.br/appmax.min.js"
      : "https://scripts.appmax.com.br/appmax.min.js";
    const init = () => {
      const w = window as unknown as { AppmaxScripts?: { init: (o: Record<string, unknown>) => void } };
      try {
        w.AppmaxScripts?.init({
          externalId: (settings.appmaxExternalId ?? "").trim(),
          onIp: ({ ip }: { ip: string }) => setCustomerIp(ip),
          onTokenize: ({ token }: { token: string }) => {
            const waiter = appmaxTokenWaiters.current.shift();
            waiter?.resolve(token);
          },
          onError: () => {
            const waiter = appmaxTokenWaiters.current.shift();
            waiter?.reject(new Error("appmax-tokenize"));
          },
        });
      } catch { /* sem external_id o init pode lançar; cartão fica bloqueado */ }
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) { init(); return; }
    const script = document.createElement("script");
    script.src = src; script.async = true; script.onload = init;
    document.head.appendChild(script);
    // Re-inicializa quando os formulários de cartão montam (o SDK faz
    // querySelector uma vez só — guia SPA da Appmax).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appmaxActive, settings.appmaxEnv, settings.appmaxExternalId]);
  const pagarmeTokenWaiters = useRef<Array<{ index: number; resolve: (t: string) => void; reject: (e: Error) => void }>>([]);
  useEffect(() => {
    if (!pagarmeActive || !pagarmeCardReady) return;
    const publicKey = (settings.pagarmePublicKey ?? "").trim();
    const init = () => {
      const w = window as unknown as { PagarmeCheckout?: { init: (ok: (data: unknown) => boolean, fail: (err: unknown) => void) => void } };
      try {
        w.PagarmeCheckout?.init(
          (data) => {
            // Sucesso: data traz o token e os campos extras do form
            // (vf-part-index casa com a parte). Retornar false impede
            // o envio do formulário — quem cria o pedido é a loja.
            const rec = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
            const idx = Number(rec["vf-part-index"] ?? rec["vfPartIndex"] ?? 0);
            const token = String(rec.pagarmetoken ?? rec.token ?? rec.card_token ?? "");
            const pos = pagarmeTokenWaiters.current.findIndex((x) => x.index === idx);
            const waiter = pos >= 0 ? pagarmeTokenWaiters.current.splice(pos, 1)[0] : pagarmeTokenWaiters.current.shift();
            if (waiter) {
              if (token) waiter.resolve(token);
              else waiter.reject(new Error("pagarme-tokenize"));
            }
            return false;
          },
          () => {
            pagarmeTokenWaiters.current.shift()?.reject(new Error("pagarme-tokenize"));
          },
        );
      } catch { /* sem chave/domínio liberado o init pode falhar; cartão fica bloqueado */ }
    };
    const src = "https://checkout.pagar.me/v1/tokenizecard.js";
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.appId !== publicKey) existing.dataset.appId = publicKey;
      init();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.appId = publicKey;
    script.setAttribute("data-pagarmecheckout-app-id", publicKey);
    script.onload = init;
    document.head.appendChild(script);
    // Re-inicializa quando os formulários de cartão montam (os campos
    // mapeados precisam estar no DOM na chamada do init).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagarmeActive, pagarmeCardReady, settings.pagarmePublicKey, split, step, method, part1Method, part2Method]);
  // Payment methods follow the MARKET, not the language: Brazil (PT-BR)
  // pays with Pix and credit card (boleto desativado pelo dono); the
  // international market (EN/ES, USD) pays with PayPal or credit card
  // charged on PayPal's secure page. The two never mix.
  const availableMethods: Method[] = isAppmaxTestCheckout
    ? ["pix"]
    : isPaypalTest1UsdCheckout
      ? ["paypal"]
    : isIntl
      ? (settings.stripeConfigured ? ["stripe", "paypal"] : ["paypal", "cartao"])
      : ["pix", "cartao"];
  // Split payment: only Pix and credit card (Pix + card, Pix + Pix,
  // or card + card). Boleto está desativado também no pagamento único.
  const splitMethods: Method[] = isIntl ? availableMethods : ["pix", "cartao"];
  // Pagamento dividido (Pix + cartão) é só do Brasil: fora do Brasil
  // um rascunho antigo com split ligado é desligado.
  useEffect(() => {
    if (isIntl && split) setSplit(false);
  }, [isIntl, split]);
  // Escova na gringa com frete incluso (Admin > Mercado
  // Internacional): preço único e frete grátis aqui, mesmo total de
  // antes. Outros produtos internacionais seguem com frete separado.
  const isBrushCheckout = !productSlug || productSlug === "escova";
  const includedShippingCents = isBrushCheckout
    ? brushIntlIncludedCents(settings, isIntl)
    : 0;
  // Produto de teste do PayPal (link direto, fora da vitrine): frete
  // zero para o teste pequeno custar só os centavos do produto.
  const isPaypalTestCheckout =
    productSlug === "international-test-product-us-0-11-checkout" ||
    isPaypalTest1UsdCheckout;
  // International shipping is a single option, priced in the Admin
  // (Mercado Internacional) and charged in USD via PayPal.
  const shippingOptions = isAppmaxTestCheckout
    ? [
        {
          id: "padrao",
          name:
            settings.shippingOptions.find((o) => o.id === "padrao")?.name ??
            "Entrega Padrão",
          priceCents: 0,
          eta:
            settings.shippingOptions.find((o) => o.id === "padrao")?.eta ??
            "3 a 5 dias úteis",
        },
      ]
    : isIntl
      ? [
          {
            id: "internacional",
            name: tr("checkout.intlShipping"),
            priceCents:
              includedShippingCents > 0 || isPaypalTestCheckout
                ? 0
                : settings.intlShippingCents,
            eta: tr("checkout.intlShippingEta"),
          },
        ]
      : settings.shippingOptions;
  const effShippingId = isAppmaxTestCheckout
    ? "padrao"
    : isIntl
      ? "internacional"
      : shippingId;
  const effMethod: Method = availableMethods.includes(method)
    ? method
    : (availableMethods[0] ?? "cartao");
  const effPart1Method: Method = splitMethods.includes(part1Method)
    ? part1Method
    : (splitMethods[0] ?? "cartao");
  const effPart2Method: Method = splitMethods.includes(part2Method)
    ? part2Method
    : (splitMethods[1] ?? splitMethods[0] ?? "cartao");
  // Cartão dentro da loja só existe no Brasil (mercado br): fora do
  // Brasil o cartão continua sendo cobrado na página do PayPal.
  const cardSingleNeeded = !split && effMethod === "cartao" && !isIntl;
  const cardPartNeeded: [boolean, boolean] = [
    split && effPart1Method === "cartao" && !isIntl,
    split && effPart2Method === "cartao" && !isIntl,
  ];
  const cardBlocked =
    (cardSingleNeeded || cardPartNeeded[0] || cardPartNeeded[1]) && !hasCardTokenization;
  const cardInvalid =
    (cardSingleNeeded && !cardFormValid(cardForm)) ||
    (cardPartNeeded[0] && !cardFormValid(partCardForms[0])) ||
    (cardPartNeeded[1] && !cardFormValid(partCardForms[1]));

  const ship = shippingOptions.find((o) => o.id === effShippingId) ?? shippingOptions[0];
  useEffect(() => {
    if (!appmaxActive) return;
    const w = window as unknown as { AppmaxScripts?: { init: (o: Record<string, unknown>) => void } };
    if (!w.AppmaxScripts) return;
    try {
      w.AppmaxScripts.init({
        externalId: (settings.appmaxExternalId ?? "").trim(),
        onIp: ({ ip }: { ip: string }) => setCustomerIp(ip),
        onTokenize: ({ token }: { token: string }) => appmaxTokenWaiters.current.shift()?.resolve(token),
        onError: () => appmaxTokenWaiters.current.shift()?.reject(new Error("appmax-tokenize")),
      });
    } catch { /* idem */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appmaxActive, split, effMethod, effPart1Method, effPart2Method]);
  // Preço unitário efetivo: preço base + acréscimo das opções de
  // variação escolhidas. Desconto por quantidade próprio do produto
  // quando ele tem faixas; senão, as faixas globais da loja.
  const variationDelta = catalogProduct
    ? (catalogProduct.variations ?? []).reduce((acc, v) => {
        const chosen =
          chosenVariations.find((c) => c.name === v.name)?.option ??
          v.options[0]?.label;
        return acc + (v.options.find((o) => o.label === chosen)?.priceDeltaCents ?? 0);
      }, 0)
    : 0;
  const unitPrice = settings.priceCents + variationDelta;
  const effTiers =
    catalogProduct && (catalogProduct.quantityTiers ?? []).length > 0
      ? catalogProduct.quantityTiers
      : settings.quantityTiers;
  const subtotal = unitPrice * qty;
  // Progressive quantity discount first; the coupon percent applies on the
  // already-discounted subtotal so both stack cleanly (server recomputes).
  const tierPct = tierPercentFor(effTiers, qty);
  const tierDiscount = Math.round((subtotal * tierPct) / 100);
  const discount =
    !isInternalTestCheckout && coupon
      ? Math.round(((subtotal - tierDiscount) * coupon.percent) / 100)
      : 0;
  const shipCents = ship?.priceCents ?? 0;
  // Order bump: valor fechado, somado depois de quantidade/cupom/frete.
  // Cupom e desconto por quantidade valem só para o produto principal.
  const bumpRaw = settings.orderBump;
  const bump = {
    ...bumpRaw,
    title:
      locale === "en"
        ? bumpRaw.titleEn?.trim() || bumpRaw.title
        : locale === "es"
          ? bumpRaw.titleEs?.trim() || bumpRaw.titleEn?.trim() || bumpRaw.title
          : bumpRaw.title,
    description:
      locale === "en"
        ? bumpRaw.descriptionEn?.trim() || bumpRaw.description
        : locale === "es"
          ? bumpRaw.descriptionEs?.trim() || bumpRaw.descriptionEn?.trim() || bumpRaw.description
          : bumpRaw.description,
  };
  const bumpActive =
    !isInternalTestCheckout &&
    bump.enabled &&
    bump.priceCents > 0 &&
    bump.title.trim().length > 0;
  // Carrossel de order bumps: produtos reais da vitrine do mesmo
  // mercado, relacionados ao produto principal. Admin pode fixar os
  // slugs; vazio = automático por nicho/palavras (limpeza puxa
  // limpeza/casa/cozinha). Produto principal, sem estoque, sem preço
  // e com variação de escolha ficam fora para não duplicar nem
  // vender variação errada.
  const mainSlug = catalogProduct ? productSlug : "escova";
  const configuredBumpSlugs = (bump.productSlugs ?? []).map((x) => x.trim()).filter(Boolean);
  const bumpPriceOf = (p: { priceCents: number; priceUsdCents: number }) =>
    isIntl && p.priceUsdCents > 0 ? Math.round(p.priceUsdCents * baseSettings.usdRate) : p.priceCents;
  const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const mainText = norm(`${settings.productTitle} ${catalogProduct?.category ?? "casa-e-decoracao"}`);
  const cleaningMain = /escova|limpeza|clean|scrub|banheiro|cozinha|pano|microfibra/.test(mainText);
  const relatedBumps = (() => {
    if (isInternalTestCheckout) return [];
    const all = (bumpCatalogQuery.data?.products ?? []).filter(
      (p) => p.slug !== mainSlug && p.inStock && !p.hasVariations && bumpPriceOf(p) > 0,
    );
    if (configuredBumpSlugs.length > 0) {
      return configuredBumpSlugs
        .map((slug) => all.find((p) => p.slug === slug))
        .filter((p): p is NonNullable<typeof p> => !!p)
        .slice(0, 12);
    }
    const mainCategory = (bumpCatalogQuery.data?.products ?? []).find((p) => p.slug === mainSlug)?.categorySlug ?? "";
    const score = (p: (typeof all)[number]) => {
      const text = norm(`${p.title} ${p.titleEn} ${p.subtitle} ${p.categorySlug}`);
      let n = 0;
      if (mainCategory && p.categorySlug === mainCategory) n += 40;
      if (cleaningMain && /limpeza|clean|escova|pano|microfibra|banheiro|cozinha|casa|organiz/.test(text)) n += 35;
      if (/casa|cozinha|utilidade|ferramenta/.test(p.categorySlug)) n += 8;
      if (p.freeShipping) n += 3;
      return n;
    };
    return [...all]
      .sort((a, b) => score(b) - score(a) || bumpPriceOf(a) - bumpPriceOf(b))
      .slice(0, 10);
  })();
  const selectedBumps = relatedBumps.filter((p) => selectedBumpSlugs.includes(p.slug));
  const toggleBumpSlug = (slug: string) =>
    setSelectedBumpSlugs((cur) => cur.includes(slug) ? cur.filter((x) => x !== slug) : [...cur, slug].slice(0, 6));
  const bumpCents =
    (bumpActive && bumpChecked ? bump.priceCents : 0) +
    selectedBumps.reduce((acc, p) => acc + bumpPriceOf(p), 0);
  const totalBeforePix = subtotal - tierDiscount - discount + includedShippingCents + shipCents + bumpCents;
  const tiers = [...effTiers].sort((a, b) => a.minQty - b.minQty);
  const activeTier = tiers.reduce(
    (acc, t) => (qty >= t.minQty && t.minQty >= acc.minQty ? t : acc),
    tiers[0] ?? { minQty: 1, percent: 0 },
  );
  const total = useMemo(
    () =>
      // Desconto Pix só sobre o produto principal; o order bump entra
      // integral no total (mesma regra do servidor).
      effMethod === "pix" && settings.pixDiscountPercent > 0
        ? Math.round((totalBeforePix - bumpCents) * (1 - settings.pixDiscountPercent / 100)) + bumpCents
        : totalBeforePix,
    [effMethod, totalBeforePix, bumpCents, settings.pixDiscountPercent],
  );
  // Split payment math: the two parts are shares of totalBeforePix and must
  // add up to it exactly; the Pix discount applies only to Pix part(s).
  const chargeOf = (m: Method, cents: number) =>
    m === "pix" && settings.pixDiscountPercent > 0
      ? Math.round(cents * (1 - settings.pixDiscountPercent / 100))
      : cents;
  const effPart1 = Math.min(
    Math.max(part1Cents ?? Math.floor(totalBeforePix / 2), 0),
    totalBeforePix,
  );
  const effPart2 = totalBeforePix - effPart1;
  const part1Charge = chargeOf(effPart1Method, effPart1);
  const part2Charge = chargeOf(effPart2Method, effPart2);
  const splitValid = effPart1 >= 100 && effPart2 >= 100;
  const finalTotal = split ? part1Charge + part2Charge : total;
  // Total savings vs. the plain subtotal: quantity tier + coupon + Pix.
  const pixSavings = totalBeforePix - finalTotal;
  const totalSaved = tierDiscount + discount + pixSavings;
  const totalSavedPct = subtotal + includedShippingCents > 0 ? Math.round((totalSaved / (subtotal + includedShippingCents)) * 100) : 0;
  // Economia real deste pedido para o aviso de saída: preço "de" do
  // produto x quantidade menos o que o cliente paga pelo produto
  // (já com desconto por quantidade, cupom e Pix), nunca número
  // inventado. Frete grátis entra como selo, sem valor chutado.
  const productPaid = finalTotal - shipCents - bumpCents;
  // InitiateCheckout: painel interno conta na abertura do checkout
  // mesmo sem aceite de cookies (agregado, sem dado pessoal); pixel
  // externo sai no aceite, sem duplicar o interno. Produto de teste
  // interno não entra no funil.
  useEffect(() => {
    if (initiateCheckoutFired.current === "ext") return;
    if (initiateCheckoutFired.current === "interno" && !cookieAccepted) return;
    if (isAppmaxTestCheckout || isPaypalTestCheckout) return;
    if (productSlug && !catalogProduct) return;
    const recordInternal = initiateCheckoutFired.current !== "interno";
    initiateCheckoutFired.current = cookieAccepted ? "ext" : "interno";
    trackFunnelEvent(allPixels, "InitiateCheckout", {
      recordInternal,
      valueCentsBRL: totalBeforePix,
      currency: isIntl ? (currency === "EUR" ? "EUR" : "USD") : "BRL",
      usdRate: baseSettings.usdRate,
      eurPerUsd: baseSettings.eurPerUsd,
      contentId: mainSlug,
      contentName: settings.productTitle,
      quantity: qty,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cookieAccepted, catalogProduct?.slug, isIntl, currency]);
  const exitSavings = Math.max(
    0,
    totalSaved,
    settings.compareAtCents * qty + includedShippingCents - productPaid,
  );

  // Salva o rascunho a cada mudança (com pequena espera para não
  // gravar a cada tecla). CPF e dados do cartão ficam fora de propósito.
  const draftClearedRef = useRef(false);
  useEffect(() => {
    if (draftClearedRef.current) return;
    const hasData = [name, email, phone, cep, street, city].some((v) => v.trim().length > 0) || step > 1;
    if (!hasData) return;
    const timer = window.setTimeout(() => {
      try {
        const value: CheckoutDraft = {
          savedAt: Date.now(),
          productSlug, qty, variations: chosenVariations, step,
          name, email, phone, contactConsent,
          cep, street, number, complement, neighborhood, city, uf,
          shippingId, couponInput, coupon, couponManual, bumpChecked, selectedBumpSlugs,
          method, split, part1Method, part2Method,
        };
        localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(value));
      } catch { /* storage cheio/indisponível: checkout segue normal */ }
    }, 350);
    return () => window.clearTimeout(timer);
    // chosenVariations é derivado da sessão/rascunho na abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productSlug, qty, step, name, email, phone, contactConsent, cep, street, number, complement, neighborhood, city, uf, shippingId, couponInput, coupon, couponManual, bumpChecked, selectedBumpSlugs, method, split, part1Method, part2Method]);

  const discardDraft = () => {
    draftClearedRef.current = true;
    clearCheckoutDraft();
    clearBagDraft();
    setDraftRestored(false);
    setName(""); setEmail(""); setCpf(""); setPhone(""); setContactConsent(false);
    setCep(""); setStreet(""); setNumber(""); setComplement("");
    setNeighborhood(""); setCity(""); setUf("");
    setCouponInput(""); setCoupon(null); setCouponManual(false); setSelectedBumpSlugs([]);
    setStep(1);
    // Volta a salvar normalmente se o cliente digitar de novo.
    window.setTimeout(() => { draftClearedRef.current = false; }, 600);
  };

  const applyCoupon = useMutation({
    mutationFn: (code: string) =>
      api.applyCoupon({
        code,
        productSlug: catalogProduct ? productSlug : "escova",
        affiliateCode: refCode,
      }),
    onSuccess: (r, code) => {
      if (r.valid) {
        setCoupon({ code: code.trim().toUpperCase(), percent: r.percent });
        setCouponMsg(isIntl ? tr("checkout.couponApplied", { p: r.percent }) : r.message);
      } else {
        setCoupon(null);
        setCouponMsg(isIntl ? tr("checkout.couponInvalid") : r.message);
      }
    },
    onError: () => setCouponMsg(tr("checkout.couponError")),
  });

  // Cupom automático (pedido do dono em 26/12/2026): o cliente não
  // precisa digitar. Ao abrir o checkout, aplica sozinho o cupom
  // guardado do popup (VF15/VFAPP20, quando houver), senão o cupom
  // já salvo no rascunho, senão o VFSHOP10. Quem tiver outro cupom
  // pode trocar no campo e tocar em aplicar.
  const couponFromPopup = useRef(false);
  useEffect(() => {
    if (isInternalTestCheckout || couponFromPopup.current) return;
    // Com ref de criadora, espera saber o cupom dela antes de
    // aplicar qualquer coisa, senão o VFSHOP10 entra primeiro e
    // toma o lugar do cupom dela.
    if (!isIntl && refCode && checkoutAffiliateQuery.isPending) return;
    const welcome = takeWelcomeCoupon();
    const draftCode = sameDraftProduct ? draft?.coupon?.code ?? "" : "";
    // Prioridade: troca manual da cliente > cupom guardado maior
    // do popup (VF15/VFAPP20) > cupom da criadora > rascunho >
    // VFSHOP10. Sem ref, o comportamento de sempre continua.
    const code =
      (couponManual && draftCode ? draftCode : "") ||
      welcome ||
      affiliateCoupon?.code ||
      draftCode ||
      "VFSHOP10";
    couponFromPopup.current = true;
    setCouponInput(code);
    applyCoupon.mutate(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutAffiliateQuery.isPending]);

  const createOrder = useMutation({
    mutationFn: (
      cardPayments: Array<{
        partIndex: number;
        token: string;
        installments: number;
        paymentMethodId: string;
        holderName: string;
      }>,
    ) =>
      api.createOrder({
        customerName: name.trim(),
        email: email.trim(),
        // CPF só existe no Brasil; fora do Brasil fica vazio.
        cpf: isIntl ? "" : cpf,
        phone,
        cep,
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        uf: isIntl ? uf.trim() : uf.trim().toUpperCase(),
        quantity: qty,
        shippingId: effShippingId,
        couponCode: isInternalTestCheckout ? "" : coupon?.code ?? "",
        orderBump: !isInternalTestCheckout && bumpActive && bumpChecked,
        orderBumpSlugs: isInternalTestCheckout
          ? []
          : selectedBumps.map((p) => p.slug),
        paymentMethod: effMethod,
        paymentParts: !isInternalTestCheckout && split
          ? [
              { method: effPart1Method, amountCents: effPart1 },
              { method: effPart2Method, amountCents: effPart2 },
            ]
          : [],
        affiliateCode: isInternalTestCheckout
          ? ""
          : (() => {
              try {
                return localStorage.getItem("vf-ref") ?? "";
              } catch {
                return "";
              }
            })(),
        productSlug: catalogProduct ? productSlug : "",
        variations: isInternalTestCheckout ? [] : chosenVariations,
        // Mercado deste checkout: "br" ou "intl" — decide meios de
        // pagamento, moeda e validação no servidor.
        market: isAppmaxTestCheckout ? "br" : isIntl ? "intl" : "br",
        // Idioma/moeda que o cliente viu: o pedido guarda os dois e o
        // PayPal cobra em US$ ou € conforme o país dele.
        locale: isPaypalTest1UsdCheckout ? "en" : locale,
        currency: isPaypalTest1UsdCheckout ? "USD" : currency,
        // Checkout próprio de cartão: só os tokens (nunca os dados do
        // cartão) — [] quando não há cartão no Brasil.
        cardPayments,
        customerIp,
        contactConsent,
        attribution: readAttribution(),
      }),
    onSuccess: (r) => {
      draftClearedRef.current = true;
      clearCheckoutDraft();
      clearBagDraft();
      sessionStorage.removeItem("vf-qty");
      sessionStorage.removeItem("vf-product-slug");
      sessionStorage.removeItem("vf-variation");
      go(`#/pedido/${r.order.code}`);
    },
    onError: (e) =>
      // Erro do servidor vem em português: fora do Brasil, mostra a
      // mensagem genérica no idioma do cliente em vez de vazar PT.
      setError(
        !isIntl && e instanceof Error ? e.message : tr("checkout.orderError"),
      ),
  });

  const lookupCep = async (value: string) => {
    const digits = value.replace(/\D/g, "");
    if (digits.length !== 8) return;
    setCepLoading(true);
    setCepMsg("");
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = (await res.json()) as {
        erro?: boolean;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro) {
        setCepMsg(tr("checkout.cepNotFound"));
      } else {
        setStreet(data.logradouro ?? "");
        setNeighborhood(data.bairro ?? "");
        setCity(data.localidade ?? "");
        setUf(data.uf ?? "");
        setCepMsg(tr("checkout.cepFound"));
      }
    } catch {
      setCepMsg(tr("checkout.cepFail"));
    } finally {
      setCepLoading(false);
    }
  };

  const phoneDigits = phone.replace(/\D/g, "");
  const phoneValid = isIntl
    ? phoneDigits.length >= 7 && phoneDigits.length <= 15
    : isValidBRPhone(phone);
  const phoneError =
    phone.trim().length > 0 && !phoneValid
      ? tr(isIntl ? "checkout.phoneErrorIntl" : "checkout.phoneError")
      : "";
  // Step 1: no Brasil, CPF com 11 dígitos; fora do Brasil não há CPF.
  const step1Valid =
    name.trim().length >= 3 &&
    /.+@.+\..+/.test(email) &&
    (isIntl || cpf.replace(/\D/g, "").length === 11) &&
    phoneValid;
  // Step 2: no Brasil, CEP com 8 dígitos e UF com 2 letras; fora do
  // Brasil, código postal livre e estado/região por extenso.
  const step2Valid =
    (isIntl ? cep.trim().length >= 2 : cep.replace(/\D/g, "").length === 8) &&
    street.trim().length >= 2 &&
    number.trim().length >= 1 &&
    city.trim().length >= 2 &&
    (isIntl ? uf.trim().length >= 2 : uf.trim().length === 2);

  const steps = [tr("checkout.step1"), tr("checkout.step2"), tr("checkout.step3")];

  // Rótulo da forma de pagamento escolhida, para a conferência.
  const methodLabel = (m: Method) =>
    tr(
      {
        pix: "checkout.methodPix",
        cartao: "checkout.methodCard",
        boleto: "checkout.methodBoleto",
        paypal: "checkout.methodPaypal",
        stripe: "checkout.methodStripe",
      }[m],
    );

  // Tokeniza os cartões do checkout próprio antes de criar o pedido:
  // cada cartão em cartão no Brasil vira um token do Mercado Pago
  // (partIndex = índice da parte; 0 no pagamento único). Sem cartão,
  // devolve [] e o pedido segue normal (Pix, boleto ou PayPal).
  const buildCardPayments = async (): Promise<
    Array<{
      partIndex: number;
      token: string;
      installments: number;
      paymentMethodId: string;
      holderName: string;
    }>
  > => {
    const jobs: Array<{ partIndex: number; form: CardForm; charge: number }> = [];
    if (cardSingleNeeded) {
      jobs.push({ partIndex: 0, form: cardForm, charge: total });
    }
    if (cardPartNeeded[0]) {
      jobs.push({ partIndex: 0, form: partCardForms[0], charge: part1Charge });
    }
    if (cardPartNeeded[1]) {
      jobs.push({ partIndex: 1, form: partCardForms[1], charge: part2Charge });
    }
    if (jobs.length === 0) return [];
    if (pagarmeActive) {
      if (!pagarmeCardReady) throw new Error("no-public-key");
      const forms = Array.from(document.querySelectorAll<HTMLFormElement>("form[data-pagarmecheckout-form]"));
      const outP: Array<{ partIndex: number; token: string; installments: number; paymentMethodId: string; holderName: string }> = [];
      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i]!;
        const formEl = forms[i];
        if (!formEl) throw new Error("pagarme-tokenize");
        const token = await new Promise<string>((resolve, reject) => {
          const waiter = { index: job.partIndex, resolve, reject };
          pagarmeTokenWaiters.current.push(waiter);
          setTimeout(() => {
            const idx = pagarmeTokenWaiters.current.indexOf(waiter);
            if (idx >= 0) { pagarmeTokenWaiters.current.splice(idx, 1); reject(new Error("pagarme-tokenize")); }
          }, 30000);
          formEl.requestSubmit();
        });
        outP.push({ partIndex: job.partIndex, token, installments: Math.min(job.form.installments, settings.pagarmeMaxInstallments || 12), paymentMethodId: detectCardBrand(job.form.number) ?? "visa", holderName: job.form.name.trim() });
      }
      return outP;
    }
    if (appmaxActive) {
      if (!appmaxCardReady) throw new Error("no-public-key");
      const forms = Array.from(document.querySelectorAll<HTMLFormElement>("form[data-appmax-checkout]"));
      const outA: Array<{ partIndex: number; token: string; installments: number; paymentMethodId: string; holderName: string }> = [];
      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i]!;
        const formEl = forms[i];
        if (!formEl) throw new Error("appmax-tokenize");
        const token = await new Promise<string>((resolve, reject) => {
          const waiter = { resolve, reject };
          appmaxTokenWaiters.current.push(waiter);
          setTimeout(() => {
            const idx = appmaxTokenWaiters.current.indexOf(waiter);
            if (idx >= 0) { appmaxTokenWaiters.current.splice(idx, 1); reject(new Error("appmax-tokenize")); }
          }, 30000);
          formEl.requestSubmit();
        });
        outA.push({ partIndex: job.partIndex, token, installments: Math.max(1, Math.min(job.form.installments, settings.appmaxMaxInstallments || 12, Math.floor(job.charge / 500) || 1)), paymentMethodId: detectCardBrand(job.form.number) ?? "visa", holderName: job.form.name.trim() });
      }
      return outA;
    }
    const publicKey = (settings.mpPublicKey ?? "").trim();
    if (!publicKey) throw new Error("no-public-key");
    const out: Array<{
      partIndex: number;
      token: string;
      installments: number;
      paymentMethodId: string;
      holderName: string;
    }> = [];
    for (const job of jobs) {
      const res = await tokenizeCard(publicKey, {
        cardNumber: job.form.number,
        cardholderName: job.form.name,
        expiry: job.form.expiry,
        securityCode: job.form.cvv,
        cpf,
      });
      out.push({
        partIndex: job.partIndex,
        token: res.token,
        installments: job.form.installments,
        paymentMethodId: res.paymentMethodId,
        holderName: job.form.name.trim(),
      });
    }
    return out;
  };

  const cardTokenErrorMessage = (e: unknown): string => {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "brand") return tr("checkout.cardBrandError");
    if (msg === "sdk") return tr("checkout.cardSdkError", { gateway: brGatewayName });
    if (msg === "no-public-key") return tr("checkout.cardNoPublicKey", { gateway: brGatewayName });
    return tr("checkout.cardTokenError");
  };

  // Confirmação da conferência: avança de etapa ou, na etapa 3, cria o
  // pedido. Fechar a conferência sem confirmar não apaga nada. Na etapa
  // 3, o cartão é tokenizado ANTES de criar o pedido: se a tokenização
  // falhar, o cliente corrige os dados na hora, sem criar pedido.
  const confirmReview = async () => {
    if (reviewFor === 1) {
      setReviewFor(null);
      setStep(2);
    } else if (reviewFor === 2) {
      setReviewFor(null);
      setStep(3);
    } else if (reviewFor === 3) {
      setCardBusy(true);
      setError("");
      try {
        const cardPayments = await buildCardPayments();
        setReviewFor(null);
        createOrder.mutate(cardPayments);
      } catch (e) {
        setReviewFor(null);
        setError(cardTokenErrorMessage(e));
      } finally {
        setCardBusy(false);
      }
    }
  };

  // Aviso de saída do checkout (estilo Mercado Livre, marca VF Shop):
  // ao tentar voltar/sair, mostra a economia real do pedido, uma vez
  // por sessão de compra. Não aparece com pagamento já iniciado nem
  // depois do pedido confirmado, e o interruptor fica no Admin.
  const [exitOpen, setExitOpen] = useState(false);
  const pendingExitRef = useRef<string | null>(null);
  const paymentBusy = createOrder.isPending || cardBusy;
  const paymentBusyRef = useRef(false);
  paymentBusyRef.current = paymentBusy;
  const exitEnabled = settings.checkoutExitOfferEnabled !== false;
  const exitSavingsRef = useRef(0);
  exitSavingsRef.current = exitSavings;
  const exitShown = () => {
    try {
      return sessionStorage.getItem("vf-exit-offer-shown") === "1";
    } catch {
      return false;
    }
  };
  const markExitShown = () => {
    try {
      sessionStorage.setItem("vf-exit-offer-shown", "1");
    } catch {
      /* storage unavailable */
    }
  };
  const requestExit = (hash: string) => {
    if (!exitEnabled || paymentBusy || exitShown() || exitSavings <= 0) {
      go(hash);
      return;
    }
    markExitShown();
    pendingExitRef.current = hash;
    setExitOpen(true);
  };
  const confirmExit = () => {
    const target = pendingExitRef.current;
    pendingExitRef.current = null;
    setExitOpen(false);
    if (target === "__back__") {
      // Volta de verdade para a página anterior ao checkout.
      window.history.go(-2);
    } else {
      go(target ?? "#/");
    }
  };
  // Botão voltar do navegador: uma entrada-guarda no histórico segura
  // a primeira tentativa de sair e abre o aviso; "Continuar a compra"
  // mantém tudo preenchido, "Sair e perder benefícios" sai de verdade.
  useEffect(() => {
    if (!exitEnabled) return;
    window.history.pushState({ vfCheckoutGuard: true }, "", window.location.href);
    const onPop = () => {
      if (paymentBusyRef.current) return;
      if (exitShown() || exitSavingsRef.current <= 0) {
        window.history.go(-1);
        return;
      }
      markExitShown();
      pendingExitRef.current = "__back__";
      window.history.pushState(
        { vfCheckoutGuard: true },
        "",
        window.location.href,
      );
      setExitOpen(true);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exitEnabled]);

  return (
    <div className="min-h-screen">
      {/* Ledzinho + oferta com cronômetro, igual a todas as páginas de venda */}
      <OfferTopBar settings={settings} sticky={false} intlFreeShipping={includedShippingCents > 0} />

      {/* Logo + steps */}
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 pb-4 pt-3">
          <button type="button" onClick={() => requestExit("#/")} aria-label={tr("common.backToStoreAria")}>
            <Logo height={48} src={catalogProduct?.logoUrl} name={catalogProduct?.storeName} />
          </button>
          <ol className="mt-3 flex w-full items-center" aria-label={tr("checkout.stepsAria")}>
            {steps.map((label, i) => {
              const n = i + 1;
              const state = n < step ? "done" : n === step ? "active" : "todo";
              return (
                <li key={label} className={`flex items-center ${i < 2 ? "flex-1" : ""}`}>
                  <span className="flex items-center gap-2">
                    <span
                      className={`font-display flex h-8 w-8 items-center justify-center rounded-full text-sm font-black ${
                        state === "done"
                          ? "bg-emerald-500 text-white"
                          : state === "active"
                            ? "bg-[var(--accent)] text-white"
                            : "bg-gray-200 text-gray-500"
                      }`}
                    >
                      {state === "done" ? <Check size={16} /> : n}
                    </span>
                    <span
                      className={`text-sm font-bold ${state === "todo" ? "text-[var(--dim)]" : ""}`}
                    >
                      {label}
                    </span>
                  </span>
                  {i < 2 && (
                    <span
                      className={`mx-2 h-0.5 flex-1 rounded ${n < step ? "bg-emerald-500" : "bg-gray-200"}`}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </header>

      {appmaxActive && <form data-appmax-customer hidden />}
      <main className="mx-auto max-w-3xl px-4 pb-10 pt-4">
        {draftRestored && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl bg-emerald-50 px-4 py-3.5 shadow-sm ring-1 ring-emerald-600/20" role="status">
            <Check size={22} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-snug text-emerald-900">{tr("checkout.draftRestored")}</p>
              <p className="mt-0.5 text-sm leading-snug text-emerald-800/80">{tr("checkout.draftRestoredNote")}</p>
              <button type="button" onClick={discardDraft} className="mt-1.5 text-sm font-bold text-emerald-700 underline underline-offset-2">
                {tr("checkout.draftDiscard")}
              </button>
            </div>
          </div>
        )}
        {/* Banner do cupom em HTML: o texto acompanha o idioma do
            cliente (a imagem antiga tinha português embutido). */}
        {!isInternalTestCheckout && checkoutAffiliate ? (
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3.5 shadow-sm ring-1 ring-emerald-600/20">
            <BadgePercent size={26} className="shrink-0 text-emerald-600" aria-hidden="true" />
            <p className="text-[15px] leading-snug">
              {affiliateCoupon
                ? withNoTranslate(
                    tr("checkout.affiliateBannerCoupon", {
                      name: checkoutAffiliate.name,
                      code: affiliateCoupon.code,
                    }),
                    affiliateCoupon.code,
                  )
                : tr("checkout.affiliateBanner", {
                    name: checkoutAffiliate.name,
                  })}
            </p>
          </div>
        ) : !isInternalTestCheckout ? (
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-sky-50 to-cyan-50 px-4 py-3.5 shadow-sm ring-1 ring-black/5">
            <BadgePercent size={26} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <p className="text-[15px] leading-snug">
              {withNoTranslate(tr("checkout.couponBannerAlt"), "VFSHOP10")}
            </p>
          </div>
        ) : null}
        {/* RESUMO */}
        <section className="overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm" aria-label={tr("checkout.summaryAria")}>
          <button
            type="button"
            onClick={() => setSummaryOpen(!summaryOpen)}
            aria-expanded={summaryOpen}
            className="flex w-full items-center justify-between px-4 py-3.5"
          >
            <span className="font-display text-sm font-black uppercase tracking-wide">
              {tr("checkout.summary")} · {qty} {qty === 1 ? tr("checkout.item") : tr("checkout.items")}
            </span>
            <span className="flex items-center gap-2">
              <span className="font-display text-lg font-black">{money(finalTotal)}</span>
              <ChevronDown
                size={20}
                className={`transition-transform ${summaryOpen ? "rotate-180" : ""}`}
              />
            </span>
          </button>
          {summaryOpen && (
            <div className="border-t border-[var(--border)] px-4 py-4">
              <div className="flex gap-3">
                <img
                  src={gallery[0]}
                  alt=""
                  className="h-16 w-16 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{settings.productTitle}</p>
                  {chosenVariations.length > 0 && (
                    <p className="mt-0.5 text-sm font-semibold text-[var(--accent)]">
                      {chosenVariations.map((v) => `${v.name}: ${v.option}`).join(" · ")}
                    </p>
                  )}
                  <p className="mt-0.5 text-sm text-[var(--dim)]">{tr("checkout.perUnitShort", { v: money(includedShippingCents > 0 ? Math.round((subtotal - tierDiscount + includedShippingCents) / qty) : unitPrice) })}</p>
                </div>
                {!isInternalTestCheckout && (
                <div className="flex shrink-0 items-center self-start rounded-full border border-[var(--border)]">
                  <button
                    type="button"
                    aria-label={tr("checkout.decreaseQtySummary")}
                    onClick={() => setQty(Math.max(1, qty - 1))}
                    className="flex h-9 w-9 items-center justify-center"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="w-6 text-center font-display font-bold">{qty}</span>
                  <button
                    type="button"
                    aria-label={tr("checkout.increaseQtySummary")}
                    onClick={() => setQty(Math.min(20, qty + 1))}
                    className="flex h-9 w-9 items-center justify-center"
                  >
                    <Plus size={16} />
                  </button>
                </div>
                )}
              </div>

              {/* Kits em quadradinhos estilo Velo, componente único. */}
              {!isInternalTestCheckout && (
                <KitSelector tiers={tiers} unitPriceCents={unitPrice} activeMinQty={activeTier.minQty} onSelect={setQty} money={money} locale={locale} includedShippingCents={includedShippingCents} />
              )}

              {!isInternalTestCheckout && (
              <>
              <div className="mt-4 flex gap-2">
                <label htmlFor="coupon" className="sr-only">{tr("checkout.couponLabel")}</label>
                <input {...FIELDS.applyCoupon.code}
                  id="coupon"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder={tr("checkout.couponPlaceholder")}
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!couponInput.trim()) {
                      setCouponMsg(tr("checkout.couponEmpty"));
                      return;
                    }
                    setCouponManual(true);
                    applyCoupon.mutate(couponInput.trim());
                  }}
                  disabled={applyCoupon.isPending}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 font-display font-bold text-white disabled:opacity-60"
                >
                  <BadgePercent size={17} /> {tr("checkout.apply")}
                </button>
              </div>
              {couponMsg && (
                <p className={`mt-1.5 text-sm ${coupon ? "font-semibold text-emerald-600" : "text-red-600"}`}>
                  {couponMsg}
                </p>
              )}
              </>
              )}

              {/* Order bump: produto extra opcional, marcado por padrão */}
              {bumpActive && (
                <label
                  className={`mt-4 flex cursor-pointer gap-3 rounded-xl border-2 p-3.5 ${
                    bumpChecked ? "border-[var(--accent)] bg-[var(--accent)]/5" : "border-[var(--border)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={bumpChecked}
                    onChange={(e) => setBumpChecked(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[#0b7ab8]"
                    aria-label={tr("checkout.bumpAria", { title: bump.title })}
                  />
                  {bump.imageUrl.trim() ? (
                    <img
                      src={resolveMedia(bump.imageUrl.trim())}
                      alt=""
                      className="h-16 w-16 shrink-0 rounded-lg object-cover"
                      loading="lazy"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold leading-snug">
                      {tr("checkout.bumpOffer")} {bump.title}
                    </span>
                    {bump.description.trim() ? (
                      <span className="mt-0.5 block text-sm leading-snug text-[var(--dim)]">
                        {bump.description}
                      </span>
                    ) : null}
                    <span className="font-display mt-1 block font-black">
                      + {money(bump.priceCents)}
                    </span>
                  </span>
                </label>
              )}

              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--dim)]">{tr("checkout.subtotal")}</dt>
                  <dd className="font-semibold">{money(subtotal + includedShippingCents)}</dd>
                </div>
                {bumpActive && bumpChecked && (
                  <div className="flex justify-between">
                    <dt className="text-[var(--dim)]">
                      {tr("checkout.bumpLine", { title: bump.title })}
                    </dt>
                    <dd className="font-semibold">+ {money(bump.priceCents)}</dd>
                  </div>
                )}
                {selectedBumps.map((p) => (
                  <div key={p.slug} className="flex justify-between gap-3">
                    <dt className="min-w-0 text-[var(--dim)]">
                      {tr("checkout.bumpLine", { title: locale !== "pt" && p.titleEn ? p.titleEn : p.title })}
                    </dt>
                    <dd className="shrink-0 font-semibold">+ {money(bumpPriceOf(p))}</dd>
                  </div>
                ))}
                {tierDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <dt>{tr("checkout.qtyDiscount", { qty, p: tierPct })}</dt>
                    <dd className="font-semibold">− {money(tierDiscount)}</dd>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <dt>{coupon ? withNoTranslate(tr("checkout.couponDiscountFull", { code: coupon.code, p: coupon.percent }), coupon.code) : tr("checkout.couponDiscount")}</dt>
                    <dd className="font-semibold">− {money(discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-[var(--dim)]">{tr("checkout.shippingLine")} {ship ? `(${ship.name})` : ""}</dt>
                  <dd className="font-semibold">
                    {shipCents === 0 ? tr("checkout.free") : money(shipCents)}
                  </dd>
                </div>
                {pixSavings > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <dt>
                      {split
                        ? tr("checkout.pixDiscountSplit", { p: settings.pixDiscountPercent })
                        : tr("checkout.pixDiscount", { p: settings.pixDiscountPercent })}
                    </dt>
                    <dd className="font-semibold">− {money(pixSavings)}</dd>
                  </div>
                )}
                {split && (
                  <div className="flex justify-between text-[var(--dim)]">
                    <dt>{tr("checkout.splitLine")}</dt>
                    <dd className="font-semibold">
                      {money(part1Charge)} + {money(part2Charge)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base">
                  <dt className="font-display font-extrabold">{tr("checkout.total")}</dt>
                  <dd className="font-display font-black">{money(finalTotal)}</dd>
                </div>
              </dl>

              {totalSaved > 0 && (
                <div
                  className="mt-3 flex items-center gap-3 rounded-xl bg-emerald-600 px-4 py-3 text-white shadow-sm"
                  role="status"
                  aria-label={tr("checkout.youSavedAria", { v: money(totalSaved), p: totalSavedPct })}
                >
                  <PiggyBank size={30} className="shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-display text-lg font-black leading-tight">
                      {tr("checkout.youSaved", { v: money(totalSaved) })}
                    </p>
                    <p className="text-sm font-semibold text-white/90">
                      {tr("checkout.savedPct", { p: totalSavedPct })}
                      {tierPct > 0 || coupon || pixSavings > 0
                        ? ` (${[
                            tierPct > 0 ? tr("checkout.savedQtyPart", { p: tierPct }) : null,
                            coupon ? tr("checkout.savedCouponPart", { p: coupon.percent }) : null,
                            pixSavings > 0 ? tr("checkout.savedPixPart", { p: settings.pixDiscountPercent }) : null,
                          ]
                            .filter(Boolean)
                            .join(" + ")})`
                        : ""}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* STEP 1 */}
        {step === 1 && (
          <section className="mt-4 rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={tr("checkout.step1")}>
            <h2 className="font-display text-lg font-extrabold">{tr("checkout.yourData")}</h2>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="f-name" className={labelCls}>{tr("checkout.fullName")}</label>
                <input {...FIELDS.createOrder.customerName} id="f-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("checkout.fullNamePh")} autoComplete="name" className={inputCls} />
              </div>
              <div>
                <label htmlFor="f-email" className={labelCls}>{tr("checkout.email")}</label>
                <input {...FIELDS.createOrder.email} id="f-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr("checkout.emailPh")} autoComplete="email" className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">
                  {tr("checkout.emailNote")}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {!isIntl && (
                  <div>
                    <label htmlFor="f-cpf" className={labelCls}>{tr("checkout.cpf")}</label>
                    <input {...FIELDS.createOrder.cpf} id="f-cpf" inputMode="numeric" value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} placeholder={tr("checkout.cpfPh")} className={inputCls} />
                  </div>
                )}
                <div>
                  <label htmlFor="f-phone" className={labelCls}>{tr("checkout.phone")}</label>
                  <input {...FIELDS.createOrder.phone} id="f-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(isIntl ? e.target.value : maskPhone(e.target.value))} placeholder={isIntl ? (locale === "es" ? "+34 612 34 56 78" : locale === "pt" ? "+351 912 345 678" : tr("checkout.phonePhIntl")) : tr("checkout.phonePh")} autoComplete="tel" aria-invalid={phoneError ? true : undefined} aria-describedby={phoneError ? "f-phone-error" : undefined} className={inputCls} />
                  {phoneError ? (
                    <p id="f-phone-error" role="alert" className="mt-1 text-xs font-semibold text-red-600">
                      {phoneError}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      {tr(isIntl ? "checkout.phoneHintIntl" : "checkout.phoneHint")}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-[var(--space-surface-alt)] p-3 text-sm">
              <input type="checkbox" checked={contactConsent} onChange={(e) => setContactConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0b7ab8]" />
              <span>{tr(refCode ? "checkout.consentAffiliate" : "checkout.consent")}</span>
            </label>
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => requestExit("#/")}
                className="font-display flex min-h-13 items-center justify-center rounded-full border-2 border-[var(--border)] px-5 py-3 font-extrabold"
              >
                {tr("common.backToStore")}
              </button>
              <button
                type="button"
                disabled={!step1Valid}
                onClick={() => setReviewFor(1)}
                className="font-display flex min-h-13 flex-1 items-center justify-center rounded-full bg-[var(--orange)] py-3.5 text-lg font-black uppercase text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {tr("checkout.continueDelivery")}
              </button>
            </div>
            {!step1Valid && (
              <p className="mt-2 text-center text-sm text-[var(--dim)]">
                {isIntl ? tr("checkout.step1HintIntl") : tr("checkout.step1Hint")}
              </p>
            )}
          </section>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <section className="mt-4 rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={tr("checkout.deliveryAddress")}>
            <h2 className="font-display text-lg font-extrabold">{tr("checkout.deliveryAddress")}</h2>
            <div className="mt-4 space-y-4">
              <div className="max-w-[220px]">
                <label htmlFor="f-cep" className={labelCls}>{isIntl ? tr("checkout.postalCode") : tr("checkout.cep")}</label>
                <input {...FIELDS.createOrder.cep}
                  id="f-cep"
                  inputMode={isIntl ? "text" : "numeric"}
                  value={cep}
                  onChange={(e) => setCep(isIntl ? e.target.value.slice(0, 20) : maskCEP(e.target.value))}
                  onBlur={(e) => { if (!isIntl) void lookupCep(e.target.value); }}
                  placeholder={isIntl ? tr("checkout.postalCodePh") : tr("checkout.cepPh")}
                  autoComplete="postal-code"
                  className={inputCls}
                />
                {!isIntl && cepLoading && <p className="mt-1 text-xs text-[var(--dim)]">{tr("checkout.cepLoading")}</p>}
                {!isIntl && cepMsg && <p className="mt-1 text-xs font-medium text-[var(--accent)]">{cepMsg}</p>}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_110px]">
                <div>
                  <label htmlFor="f-street" className={labelCls}>{tr("checkout.street")}</label>
                  <input {...FIELDS.createOrder.street} id="f-street" value={street} onChange={(e) => setStreet(e.target.value)} autoComplete="street-address" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="f-number" className={labelCls}>{tr("checkout.number")}</label>
                  <input {...FIELDS.createOrder.number} id="f-number" value={number} onChange={(e) => setNumber(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="f-complement" className={labelCls}>{tr("checkout.complement")}</label>
                <input {...FIELDS.createOrder.complement} id="f-complement" value={complement} onChange={(e) => setComplement(e.target.value)} placeholder={tr("checkout.complementPh")} className={inputCls} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr_80px]">
                <div>
                  <label htmlFor="f-neighborhood" className={labelCls}>{tr("checkout.neighborhood")}</label>
                  <input {...FIELDS.createOrder.neighborhood} id="f-neighborhood" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="f-city" className={labelCls}>{tr("checkout.city")}</label>
                  <input {...FIELDS.createOrder.city} id="f-city" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="f-uf" className={labelCls}>{isIntl ? tr("checkout.stateRegion") : tr("checkout.uf")}</label>
                  <input {...FIELDS.createOrder.uf} id="f-uf" value={uf} onChange={(e) => setUf(isIntl ? e.target.value.slice(0, 60) : e.target.value.toUpperCase().slice(0, 2))} placeholder={isIntl ? "California" : "SP"} className={inputCls} />
                </div>
              </div>
            </div>

            <fieldset className="mt-6">
              <legend className="font-display flex items-center gap-2 font-extrabold">
                <Truck size={18} className="text-[var(--accent)]" /> {tr("checkout.shippingOptions")}
              </legend>
              <div className="mt-3 space-y-2">
                {shippingOptions.map((o) => {
                  // Estimativa estilo Mercado Livre, igual à da página de
                  // vendas: "Chegará entre 14 e 16/dez" — hoje + o prazo
                  // desta opção de frete, em dias úteis.
                  const [oMin, oMax] = parseDeliveryEta(o.eta);
                  const oRange = deliveryRangeParts(oMin, oMax, locale);
                  return (
                  <label
                    key={o.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 ${effShippingId === o.id ? "border-[var(--accent)] bg-[var(--accent)]/5" : "border-[var(--border)]"}`}
                  >
                    <input
                      type="radio"
                      name="shipping"
                      value={o.id}
                      checked={effShippingId === o.id}
                      onChange={() => setShippingId(o.id)}
                      className="h-5 w-5 accent-[#0b7ab8]"
                    />
                    <span className="flex-1">
                      <span className="block font-bold">{o.name}</span>
                      <span className="block text-sm font-semibold text-[#00a650]">
                        {tr("checkout.arrivesBetween", { from: oRange.from, to: oRange.to, eta: o.eta })}
                      </span>
                    </span>
                    <span className="font-display font-black">
                      {o.priceCents === 0 ? tr("checkout.free") : money(o.priceCents)}
                    </span>
                  </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="font-display flex min-h-13 items-center justify-center rounded-full border-2 border-[var(--border)] px-5 py-3 font-extrabold"
              >
                {tr("checkout.back")}
              </button>
              <button
                type="button"
                disabled={!step2Valid}
                onClick={() => setReviewFor(2)}
                className="font-display flex min-h-13 flex-1 items-center justify-center rounded-full bg-[var(--orange)] py-3.5 text-lg font-black uppercase text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {tr("checkout.continuePayment")}
              </button>
            </div>
            {!step2Valid && (
              <p className="mt-2 text-center text-sm text-[var(--dim)]">
                {isIntl ? tr("checkout.step2HintIntl") : tr("checkout.step2Hint")}
              </p>
            )}
          </section>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <section className="mt-4 rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={tr("checkout.step3")}>
            <h2 className="font-display flex items-center gap-2 text-lg font-extrabold">
              <Lock size={19} className="text-[var(--accent)]" /> {tr("checkout.payment")}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--dim)]">
              <ShieldCheck size={15} className="text-emerald-600" />
              {tr("checkout.secureNote")} {isIntl ? tr("checkout.intlNote") : tr("checkout.mpNote", { gateway: brGatewayName })}
              {!brGatewayConfigured && !settings.paypalConfigured && ` ${tr("checkout.demoNote")}`}
            </p>
            <div className="mt-4 space-y-2" role="radiogroup" aria-label={tr("checkout.methodsAria")}>
              {availableMethods.map((id) => {
                const meta = {
                  pix: {
                    icon: QrCode,
                    title: tr("checkout.methodPix"),
                    sub: settings.pixDiscountPercent > 0
                      ? tr("checkout.methodPixSubDiscount", { p: settings.pixDiscountPercent })
                      : tr("checkout.methodPixSub"),
                  },
                  cartao: { icon: CreditCard, title: tr("checkout.methodCard"), sub: isIntl ? tr("checkout.methodCardSubIntl") : tr("checkout.methodCardSub", { n: brMaxInstallments }) },
                  boleto: { icon: Barcode, title: tr("checkout.methodBoleto"), sub: tr("checkout.methodBoletoSub") },
                  paypal: { icon: Wallet, title: tr("checkout.methodPaypal"), sub: tr("checkout.methodPaypalSub") },
                  stripe: { icon: CreditCard, title: tr("checkout.methodStripe"), sub: tr("checkout.methodStripeSub") },
                }[id];
                const Icon = meta.icon;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={effMethod === id}
                    onClick={() => setMethod(id)}
                    className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left ${effMethod === id ? "border-[var(--accent)] bg-[var(--accent)]/5" : "border-[var(--border)]"}`}
                  >
                    <Icon size={24} className="shrink-0 text-[var(--accent)]" />
                    <span className="flex-1">
                      <span className="block font-display font-extrabold">{meta.title}</span>
                      <span className="block text-sm text-[var(--dim)]">{meta.sub}</span>
                    </span>
                    {effMethod === id && <Check size={20} className="text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>

            {/* Checkout próprio de cartão: o cliente digita os dados e
                escolhe as parcelas dentro da loja, sem sair para o
                Mercado Pago. Sem Public Key salva, mostra o aviso de
                configuração em vez do formulário. */}
            {cardSingleNeeded &&
              (hasCardTokenization ? (
                <CardFormFields
                  form={cardForm}
                  onChange={setCardForm}
                  chargeCents={total}
                  idPrefix="card"
                  appmaxForm={appmaxActive}
                  pagarmeForm={pagarmeActive}
                  gatewayName={brGatewayName}
                  pagarmeIndex={0}
                  maxInstallments={pagarmeActive ? settings.pagarmeMaxInstallments : appmaxActive ? settings.appmaxMaxInstallments : 12}
                />
              ) : (
                <p
                  role="alert"
                  className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800"
                >
                  {tr("checkout.cardNoPublicKey", { gateway: brGatewayName })}
                </p>
              ))}

            {/* One payment or split in two: só no Brasil (Pix + cartão).
                Fora do Brasil o pagamento é um só, via PayPal. */}
            {!isIntl && !isInternalTestCheckout && (
            <>
            <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label={tr("checkout.howToPayAria")}>
              <button
                type="button"
                aria-pressed={!split}
                onClick={() => setSplit(false)}
                className={`min-h-11 rounded-xl border-2 px-3 font-display text-sm font-extrabold ${!split ? "border-[var(--accent)] bg-[var(--accent)]/5 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}
              >
                {tr("checkout.oneMethod")}
              </button>
              <button
                type="button"
                aria-pressed={split}
                onClick={() => setSplit(true)}
                className={`min-h-11 rounded-xl border-2 px-3 font-display text-sm font-extrabold ${split ? "border-[var(--accent)] bg-[var(--accent)]/5 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}
              >
                {tr("checkout.splitMethod")}
              </button>
            </div>
            <p className="mt-2 text-sm text-[var(--dim)]">
              {split ? tr("checkout.splitExplain") : tr("checkout.splitHint")}
            </p>

            {split && (
              <div className="mt-4 space-y-3">
                {(
                  [
                    {
                      n: 1,
                      m: effPart1Method,
                      setM: setPart1Method,
                      cents: effPart1,
                      charge: part1Charge,
                      onAmount: (v: number) => setPart1Cents(v),
                    },
                    {
                      n: 2,
                      m: effPart2Method,
                      setM: setPart2Method,
                      cents: effPart2,
                      charge: part2Charge,
                      onAmount: (v: number) => setPart1Cents(totalBeforePix - v),
                    },
                  ] as const
                ).map((part) => (
                  <div key={part.n} className="rounded-xl border-2 border-[var(--border)] p-3.5">
                    <p className="font-display text-sm font-extrabold">
                      {tr("checkout.partOf", { n: part.n })}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={tr("checkout.partMethodAria", { n: part.n })}>
                      {splitMethods.map((id) => {
                        const label = {
                          pix: tr("checkout.methodPix"),
                          cartao: tr("checkout.methodCard"),
                          boleto: tr("checkout.methodBoleto"),
                          paypal: tr("checkout.methodPaypal"),
                          stripe: tr("checkout.methodStripe"),
                        }[id];
                        return (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={part.m === id}
                            aria-label={tr("checkout.partMethodBtnAria", { n: part.n, label })}
                            onClick={() => part.setM(id)}
                            className={`min-h-10 rounded-full border-2 px-3.5 text-sm font-bold ${part.m === id ? "border-[var(--accent)] bg-[var(--accent)]/5 text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex items-end gap-3">
                      <div className="flex-1">
                        <label htmlFor={`part-amount-${part.n}`} className={labelCls}>
                          {isIntl
                            ? tr("checkout.partAmountCur", {
                                cur: currency === "EUR" ? "€" : "US$",
                              })
                            : tr("checkout.partAmount")}
                        </label>
                        <input {...FIELDS.createOrder.paymentParts.amountCents}
                          id={`part-amount-${part.n}`}
                          type="number"
                          step="0.01"
                          value={
                            isIntl
                              ? (part.cents / 100 / settings.usdRate) *
                                (currency === "EUR" ? settings.eurPerUsd ?? 0.92 : 1)
                              : part.cents / 100
                          }
                          onChange={(e) => {
                            const typed = Number(e.target.value);
                            const v = Math.round(
                              typed *
                                100 *
                                (isIntl
                                  ? settings.usdRate /
                                    (currency === "EUR" ? settings.eurPerUsd ?? 0.92 : 1)
                                  : 1),
                            );
                            part.onAmount(Number.isFinite(v) ? v : 0);
                          }}
                          className={inputCls}
                        />
                      </div>
                      <p className="pb-2.5 text-sm text-[var(--dim)]">
                        {tr("checkout.chargeLabel")} <strong className="text-[var(--text)]">{money(part.charge)}</strong>
                        {part.m === "pix" && settings.pixDiscountPercent > 0 && (
                          <span className="block text-xs font-semibold text-emerald-600">
                            {tr("checkout.pixOffNote", { p: settings.pixDiscountPercent })}
                          </span>
                        )}
                      </p>
                    </div>
                    {/* Checkout próprio de cartão na parte dividida */}
                    {part.m === "cartao" &&
                      !isIntl &&
                      (hasCardTokenization ? (
                        <CardFormFields
                          form={partCardForms[part.n === 1 ? 0 : 1]}
                          onChange={(f) =>
                            setPartCardForms((prev) => {
                              const next: [CardForm, CardForm] = [prev[0], prev[1]];
                              next[part.n === 1 ? 0 : 1] = f;
                              return next;
                            })
                          }
                          chargeCents={part.charge}
                          idPrefix={`card-part-${part.n}`}
                          appmaxForm={appmaxActive}
                          pagarmeForm={pagarmeActive}
                          gatewayName={brGatewayName}
                          pagarmeIndex={part.n === 1 ? 0 : 1}
                          maxInstallments={pagarmeActive ? settings.pagarmeMaxInstallments : appmaxActive ? settings.appmaxMaxInstallments : 12}
                        />
                      ) : (
                        <p
                          role="alert"
                          className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800"
                        >
                          {tr("checkout.cardNoPublicKey", { gateway: brGatewayName })}
                        </p>
                      ))}
                  </div>
                ))}
                <p
                  role="status"
                  className={`rounded-xl px-4 py-3 text-sm font-semibold ${splitValid ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
                >
                  {splitValid
                    ? tr("checkout.splitOk", { a: money(effPart1), b: money(effPart2), total: money(totalBeforePix) })
                    : tr("checkout.splitBad", { min: money(100), total: money(totalBeforePix) })}
                </p>
              </div>
            )}
            </>
            )}

            {/* Guia da forma escolhida — no cartão do Brasil o formulário
                próprio já explica tudo, então a caixa não aparece. */}
            {!split && !(effMethod === "cartao" && !isIntl) && (
            <div className="mt-4 rounded-xl bg-[var(--space-surface-alt)] p-4 text-sm leading-relaxed">
              {effMethod === "pix" && <p>{tr("checkout.guidePix")}</p>}
              {effMethod === "cartao" && <p>{isIntl ? tr("checkout.guideCardIntl") : tr("checkout.guideCard", { gateway: brGatewayName, n: brMaxInstallments })}</p>}
              {effMethod === "boleto" && <p>{tr("checkout.guideBoleto")}</p>}
              {effMethod === "paypal" && <p>{tr("checkout.guidePaypal")}</p>}
              {effMethod === "stripe" && <p>{tr("checkout.guideStripe")}</p>}
            </div>
            )}

              {relatedBumps.length > 0 && (
                <section className="mt-5 border-t border-[var(--border)] pt-4" aria-label={tr("checkout.bumpCarouselTitle")}>
                  <h3 className="font-display text-sm font-black">{tr("checkout.bumpCarouselTitle")}</h3>
                  <p className="mt-0.5 text-xs leading-snug text-[var(--dim)]">{tr("checkout.bumpCarouselSub")}</p>
                  <div className="-mx-4 mt-2.5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {relatedBumps.map((p) => {
                      const added = selectedBumpSlugs.includes(p.slug);
                      const title = locale !== "pt" && p.titleEn ? p.titleEn : p.title;
                      const price = bumpPriceOf(p);
                      const compare = isIntl && p.compareAtUsdCents > 0 ? Math.round(p.compareAtUsdCents * baseSettings.usdRate) : p.compareAtCents;
                      return (
                        <article key={p.slug} className={`w-[112px] shrink-0 snap-start overflow-hidden rounded-xl border-2 bg-[var(--surface)] ${added ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
                          {p.photo ? <img src={resolveMedia(p.photo)} alt="" loading="lazy" className="h-[64px] w-full object-cover" /> : <div className="h-[64px] w-full bg-[var(--space-surface-alt)]" />}
                          <div className="p-2">
                            <p className="line-clamp-2 min-h-7 text-[11px] font-semibold leading-tight">{title}</p>
                            {compare > price && <p className="mt-1 text-[11px] text-[var(--dim)]"><s>{money(compare)}</s></p>}
                            <p className="font-display text-[13px] font-black">+ {money(price)}</p>
                            <button type="button" onClick={() => toggleBumpSlug(p.slug)} aria-pressed={added}
                              className={`mt-1.5 flex min-h-8 w-full items-center justify-center gap-1 rounded-full px-2 text-[12px] font-black active:scale-[0.98] ${added ? "bg-emerald-600 text-white" : "bg-[var(--accent)] text-white"}`}>
                              {added ? <><Check size={14} /> {tr("checkout.bumpAdded")}</> : <><Plus size={14} /> {tr("checkout.bumpAdd")}</>}
                            </button>
                            {added && (
                              <button type="button" onClick={() => toggleBumpSlug(p.slug)} className="mt-1 min-h-7 w-full text-[11px] font-bold text-[var(--dim)] underline">
                                {tr("checkout.bumpRemove")}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}


            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                {error}
              </p>
            )}

            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="font-display flex min-h-13 items-center justify-center rounded-full border-2 border-[var(--border)] px-5 py-3 font-extrabold"
              >
                {tr("checkout.back")}
              </button>
              <button
                type="button"
                disabled={
                  createOrder.isPending ||
                  cardBusy ||
                  (split && !splitValid) ||
                  cardBlocked ||
                  cardInvalid
                }
                onClick={() => setReviewFor(3)}
                className="font-display flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 py-3.5 text-lg font-black uppercase text-white disabled:opacity-60"
              >
                <Banknote size={20} />
                {createOrder.isPending || cardBusy
                  ? tr("checkout.processing")
                  : split
                    ? tr("checkout.paySplit", { v: money(finalTotal) })
                    : tr("checkout.payNow", { v: money(finalTotal) })}
              </button>
            </div>
          </section>
        )}

        {/* Trust cards */}
        <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label={tr("checkout.trustAria")}>
          {[
            { title: tr("checkout.trust1Title"), text: isIntl ? tr("checkout.trust1TextIntl") : tr("checkout.trust1Text", { gateway: brGatewayName }) },
            { title: tr("checkout.trust2Title"), text: tr("checkout.trust2Text") },
            { title: tr("checkout.trust3Title"), text: tr("checkout.trust3Text") },
            { title: tr("checkout.trust4Title"), text: tr("checkout.trust4Text") },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl bg-[var(--surface)] p-4 shadow-sm">
              <span className="flex gap-0.5" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star key={i} size={14} className="fill-amber-400 text-amber-400" />
                ))}
              </span>
              <p className="font-display mt-1.5 font-extrabold">{c.title}</p>
              <p className="text-sm text-[var(--dim)]">{c.text}</p>
            </div>
          ))}
        </section>

        <button
          type="button"
          onClick={() => requestExit("#/")}
          className="mx-auto mt-6 flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-[var(--accent)]"
        >
          <RotateCcw size={15} /> {tr("common.backToStore")}
        </button>

        {/* Conferência dos dados antes de avançar / confirmar */}
        {reviewFor !== null && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-label={tr("checkout.reviewAria")}
          >
            <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[var(--surface)] p-5 shadow-xl">
              <h2 className="font-display text-lg font-extrabold">{tr("checkout.reviewTitle")}</h2>
              <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                {tr("checkout.reviewQuestion")}
              </p>

              {/* Identificação */}
              <section className="mt-4">
                <h3 className="font-display text-sm font-black uppercase tracking-wide text-[var(--accent)]">
                  {tr("checkout.reviewIdentity")}
                </h3>
                <dl className="mt-2 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.fullName")}</dt>
                    <dd className="text-right font-semibold">{name}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.email")}</dt>
                    <dd className="min-w-0 break-all text-right font-semibold">{email}</dd>
                  </div>
                  {!isIntl && (
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.cpf")}</dt>
                      <dd className="text-right font-semibold">{cpf}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4">
                    <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.phone")}</dt>
                    <dd className="text-right font-semibold">{phone}</dd>
                  </div>
                </dl>
              </section>

              {/* Entrega */}
              {reviewFor >= 2 && (
                <section className="mt-4 border-t border-[var(--border)] pt-4">
                  <h3 className="font-display text-sm font-black uppercase tracking-wide text-[var(--accent)]">
                    {tr("checkout.reviewDelivery")}
                  </h3>
                  <dl className="mt-2 space-y-1.5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.deliveryAddress")}</dt>
                      <dd className="text-right font-semibold">
                        {street}, {number}
                        {complement.trim() ? ` — ${complement.trim()}` : ""}
                        <br />
                        {neighborhood}
                        {neighborhood ? " · " : ""}
                        {city} - {uf}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-[var(--dim)]">
                        {isIntl ? tr("checkout.postalCode") : tr("checkout.cep")}
                      </dt>
                      <dd className="text-right font-semibold">{cep}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.shippingOptions")}</dt>
                      <dd className="text-right font-semibold">
                        {ship?.name} ·{" "}
                        {shipCents === 0 ? tr("checkout.free") : money(shipCents)}
                        {ship ? ` (${tr("checkout.arrivesIn", { eta: ship.eta })})` : ""}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}

              {/* Pagamento + total */}
              {reviewFor === 3 && (
                <section className="mt-4 border-t border-[var(--border)] pt-4">
                  <h3 className="font-display text-sm font-black uppercase tracking-wide text-[var(--accent)]">
                    {tr("checkout.reviewPayment")}
                  </h3>
                  <dl className="mt-2 space-y-1.5 text-sm">
                    {split ? (
                      <>
                        <div className="flex justify-between gap-4">
                          <dt className="shrink-0 text-[var(--dim)]">
                            {tr("checkout.partOf", { n: 1 })}
                          </dt>
                          <dd className="text-right font-semibold">
                            {methodLabel(effPart1Method)} — {money(part1Charge)}
                            {effPart1Method === "cartao" && !isIntl
                              ? ` (${installmentLabel(money, tr, part1Charge, partCardForms[0].installments)})`
                              : ""}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="shrink-0 text-[var(--dim)]">
                            {tr("checkout.partOf", { n: 2 })}
                          </dt>
                          <dd className="text-right font-semibold">
                            {methodLabel(effPart2Method)} — {money(part2Charge)}
                            {effPart2Method === "cartao" && !isIntl
                              ? ` (${installmentLabel(money, tr, part2Charge, partCardForms[1].installments)})`
                              : ""}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between gap-4">
                        <dt className="shrink-0 text-[var(--dim)]">{tr("checkout.methodsAria")}</dt>
                        <dd className="text-right font-semibold">
                          {methodLabel(effMethod)}
                          {effMethod === "cartao" && !isIntl
                            ? ` — ${installmentLabel(money, tr, total, cardForm.installments)}`
                            : ""}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4 border-t border-[var(--border)] pt-2 text-base">
                      <dt className="font-display font-extrabold">{tr("checkout.reviewTotal")}</dt>
                      <dd className="font-display font-black">{money(finalTotal)}</dd>
                    </div>
                  </dl>
                </section>
              )}

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={confirmReview}
                  disabled={reviewFor === 3 && (createOrder.isPending || cardBusy)}
                  className="font-display flex min-h-13 items-center justify-center rounded-full bg-emerald-600 py-3.5 text-lg font-black uppercase text-white disabled:opacity-60"
                >
                  {reviewFor === 3
                    ? createOrder.isPending || cardBusy
                      ? tr("checkout.processing")
                      : tr("checkout.reviewConfirmOrder")
                    : tr("checkout.reviewConfirm")}
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFor(null)}
                  className="font-display flex min-h-13 items-center justify-center rounded-full border-2 border-[var(--border)] px-5 py-3 font-extrabold"
                >
                  {tr("checkout.reviewFix")}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Aviso de saída: tela escurecida, cofrinho, economia real */}
        {exitOpen && (
          <div
            className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/70 px-5 py-8 text-center"
            role="dialog"
            aria-modal="true"
            aria-label={tr("checkout.exitTitle", { v: money(exitSavings) })}
          >
            <p className="font-display max-w-md text-3xl font-black leading-tight text-white">
              {tr("checkout.exitTitle", { v: money(exitSavings) })}
            </p>
            <div className="relative mt-8 flex h-36 w-36 items-center justify-center rounded-full bg-pink-100 shadow-[0_18px_50px_rgba(0,0,0,0.45)]">
              <PiggyBank size={96} strokeWidth={1.4} className="text-pink-400" />
              <span className="absolute -top-2 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 font-display text-base font-black text-amber-900 shadow">
                $
              </span>
            </div>
            <p className="mt-7 rounded-full bg-[#00a650] px-5 py-2 font-display text-lg font-black text-white">
              {tr("checkout.exitSaveBadge", { v: money(exitSavings) })}
            </p>
            {shipCents === 0 && (
              <p className="mt-2.5 text-base font-bold text-white">
                {tr("checkout.exitFreeShipping")}
              </p>
            )}
            <div className="mt-9 flex w-full max-w-md flex-col gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setExitOpen(false)}
                className="font-display min-h-14 w-full rounded-xl bg-[#3483fa] px-5 text-lg font-black text-white shadow-md active:scale-[0.99]"
              >
                {tr("checkout.exitContinue")}
              </button>
              <button
                type="button"
                onClick={confirmExit}
                className="font-display min-h-14 w-full rounded-xl bg-white px-5 text-lg font-extrabold text-[#3483fa] active:scale-[0.99]"
              >
                {tr("checkout.exitLeave")}
              </button>
            </div>
          </div>
        )}
      </main>

      <Footer settings={settings} market={isIntl ? "intl" : "br"} />
      <WhatsAppSupport genericIcon />
    </div>
  );
}
