import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
Check,
ClipboardCopy,
Copy,
Package,
PackageCheck,
PackageOpen,
Search,
Truck,
} from "lucide-react";
import { api } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import {
Footer,
Logo,
galleryOf,
resolveMedia,
type OrderT,
type Settings,
} from "./lib";
import { formatMoney, useLocale, type Currency, type Locale } from "./i18n";
import { EMPTY_PIXELS, trackPurchase } from "./pixels";

const FIELDS = actionFields<typeof Actions>();

function go(hash: string) {
  window.location.hash = hash;
}

const STAGES = [
  { key: "confirmado", labelKey: "track.stage1", descKey: "track.stage1desc", icon: PackageOpen },
  { key: "preparacao", labelKey: "track.stage2", descKey: "track.stage2desc", icon: Package },
  { key: "enviado", labelKey: "track.stage3", descKey: "track.stage3desc", icon: Truck },
  { key: "entregue", labelKey: "track.stage4", descKey: "track.stage4desc", icon: PackageCheck },
] as const;

export function stageLabel(status: string, tr: (k: string) => string): string {
  const st = STAGES.find((x) => x.key === status);
  return st ? tr(st.labelKey) : status;
}

export function stageIndex(status: string): number {
  const i = STAGES.findIndex((s) => s.key === status);
  return i < 0 ? 0 : i;
}

/**
 * O pedido ainda aguarda pagamento: o pagamento não foi aprovado E o
 * atendimento ainda não começou (o pedido está "pendente", ou é um pedido
 * antigo nascido com "confirmado" antes desta regra). Enquanto assim, a
 * página mostra "Seu pedido está pendente" e a linha do tempo não marca
 * "Pedido Confirmado" nem "Em Preparação". Quando o Admin avança o
 * status manualmente (preparação/envio/entrega), o pedido passa a mostrar
 * o acompanhamento normal — a decisão do dono prevalece.
 */
export function isAwaitingPayment(order: OrderT): boolean {
  return (
    order.paymentStatus !== "aprovado" &&
    (order.status === "pendente" || order.status === "confirmado")
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-sm font-bold text-white"
    >
      {copied ? <Check size={16} /> : <Copy size={16} />}
      {copied ? t("common.copied") : t("common.copy")}
    </button>
  );
}

export function OrderTimeline({ order }: { order: OrderT }) {
  const { t, dateTime } = useLocale();
  // Pagamento pendente: nada concluído — só o primeiro passo aparece,
  // como "Pedido registrado — aguardando pagamento" (em âmbar, não
  // verde), e os demais ficam cinzas, sem data ("—").
  const pending = isAwaitingPayment(order);
  const idx = pending ? -1 : stageIndex(order.status);
  const pct = pending ? 0 : (idx / (STAGES.length - 1)) * 100;
  return (
    <div>
      {/* Progress line */}
      <div className="relative mx-6 mt-2" aria-hidden="true">
        <div className="h-1.5 rounded-full bg-gray-200" />
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <ol className="relative -mt-[22px] grid grid-cols-4">
        {STAGES.map((s, i) => {
          const done = !pending && i <= idx;
          const firstPending = pending && i === 0;
          // No pedido pendente, o primeiro passo mostra a data de
          // criação (quando o pedido foi registrado); os demais, "—".
          const ts = pending
            ? i === 0
              ? order.createdAt
              : undefined
            : order.stageTimestamps[s.key];
          return (
            <li key={s.key} className="flex flex-col items-center px-0.5 text-center">
              <span
                className={`z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 ${
                  done
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : firstPending
                      ? "border-amber-400 bg-amber-400 text-white"
                      : "border-gray-300 bg-white text-gray-400"
                }`}
              >
                <s.icon size={19} />
              </span>
              <span
                className={`font-display mt-2 text-[12px] font-extrabold leading-tight sm:text-sm ${
                  done || firstPending ? "" : "text-[var(--dim)]"
                }`}
              >
                {firstPending ? t("track.stage0") : t(s.labelKey)}
              </span>
              <span className="mt-0.5 hidden text-xs leading-tight text-[var(--dim)] sm:block">
                {firstPending ? t("track.stage0desc") : t(s.descKey)}
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-[var(--dim)]">
                {ts ? dateTime(ts) : "—"}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-center text-sm text-[var(--dim)] sm:hidden">
        {pending ? t("track.stage0desc") : STAGES[idx] ? t(STAGES[idx].descKey) : ""}
      </p>

      {order.status === "enviado" || order.status === "entregue" ? (
        order.trackingCode ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">
                {t("track.trackingCode")}
              </p>
              <p className="font-display text-lg font-black tracking-wide">{order.trackingCode}</p>
            </div>
            <CopyButton text={order.trackingCode} label={t("track.copyTracking")} />
          </div>
        ) : null
      ) : null}
    </div>
  );
}

type PaymentPartInfo = {
  note?: string;
  copyPaste?: string;
  payUrl?: string;
  qrCodeBase64?: string;
  // Gateway que gerou a cobrança da parte ("mercadopago" | "paypal" | "demo").
  mode?: string;
  // Método da cobrança da parte ("cartao" | "pix" | "boleto" | "paypal"):
  // em modo demo o gateway está aqui ("paypal" = passou pelo PayPal).
  method?: string;
};
type PaymentPart = {
  method?: string;
  amountCents?: number;
  status?: string;
  info?: PaymentPartInfo;
};

function partMethodLabel(
  method: string | undefined,
  tr: (k: string) => string,
): string {
  return method === "pix"
    ? tr("track.methodPix")
    : method === "boleto"
      ? tr("track.methodBoleto")
      : method === "paypal"
        ? tr("track.methodPaypal")
        : tr("track.methodCard");
}

export function orderMethodLabel(
  method: string,
  tr: (k: string) => string,
): string {
  return method === "dividido"
    ? tr("track.methodSplit")
    : partMethodLabel(method, tr);
}

export function OrderCard({ order, settings }: { order: OrderT; settings: Settings }) {
  const [retryingPaypal, setRetryingPaypal] = useState(false);
  const { t, locale, dateTime } = useLocale();
  // Valores na moeda que o cliente viu ao comprar (guardada no
  // pedido), não na moeda do aparelho de quem abre o rastreio.
  // Pedido antigo sem moeda: PayPal = dólar; o resto, real.
  const orderCurrency: Currency =
    order.currency === "USD" || order.currency === "EUR"
      ? order.currency
      : order.paymentMethod === "paypal" || order.market === "intl"
        ? "USD"
        : "BRL";
  const orderLocale: Locale =
    order.locale === "en" || order.locale === "es" || order.locale === "pt"
      ? order.locale
      : locale;
  const money = (cents: number) =>
    formatMoney(orderLocale, cents, settings.usdRate, orderCurrency, settings.eurPerUsd ?? 0.92);
  const gallery = galleryOf(settings);
  const img = order.productImage ? resolveMedia(order.productImage) : gallery[0];
  let paymentNote = "";
  let paymentCode = "";
  let paymentUrl = "";
  let paymentQr = "";
  // Gateway que gerou a cobrança ("mercadopago" | "paypal" | "demo"):
  // é ele que decide o texto do botão de pagar — um cartão cobrado pelo
  // PayPal (checkout internacional) não pode dizer "Mercado Pago".
  // Em modo demo o `mode` é "demo" e o gateway está no `method`
  // ("paypal" quando a cobrança passou pelo PayPal).
  let paymentMode = "";
  let paymentInfoMethod = "";
  let splitParts: PaymentPart[] = [];
  try {
    const info = JSON.parse(order.paymentInfo) as {
      note?: string;
      copyPaste?: string;
      mode?: string;
      method?: string;
      payUrl?: string;
      qrCodeBase64?: string;
      split?: boolean;
      parts?: PaymentPart[];
    };
    paymentNote = info.note ?? "";
    paymentCode = info.copyPaste ?? "";
    paymentUrl = info.payUrl ?? "";
    paymentQr = info.qrCodeBase64 ?? "";
    paymentMode = info.mode ?? "";
    paymentInfoMethod = info.method ?? "";
    if (Array.isArray(info.parts)) splitParts = info.parts;
  } catch {
    paymentNote = "";
  }
  const savedCents = order.subtotalCents + order.shippingCents - order.totalCents;
  const savedPct =
    order.subtotalCents > 0 ? Math.round((savedCents / order.subtotalCents) * 100) : 0;
  const methodLabel = orderMethodLabel(order.paymentMethod, t);
  // A cobrança passou pelo PayPal quando o gateway é PayPal — no modo
  // real (`mode: "paypal"`) ou no modo demo (`mode: "demo"` com
  // `method: "paypal"`). Cartão por Pix/boleto nunca cai aqui.
  const viaPaypal = paymentMode === "paypal" || paymentInfoMethod === "paypal";
  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("track.timelineAria")}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold">{t("track.followTitle")}</h2>
          <p className="text-sm text-[var(--dim)]">
            {t("track.orderWord")} <strong className="text-[var(--text)]">{order.code}</strong> ·{" "}
            {dateTime(order.createdAt)}
          </p>
        </div>
        <div className="mt-5">
          <OrderTimeline order={order} />
        </div>
      </section>

      {splitParts.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5" aria-label={t("track.splitTitle")}>
          <h3 className="font-display font-extrabold">{t("track.splitTitle")}</h3>
          <p className="mt-1 text-sm leading-relaxed">
            {t("track.splitText")}
          </p>
          <div className="mt-3 space-y-4">
            {splitParts.map((part, i) => {
              const pInfo = part.info ?? {};
              return (
                <div key={i} className="rounded-xl bg-white/70 p-4">
                  <p className="font-display font-extrabold">
                    {t("track.partN", { n: i + 1 })} · {partMethodLabel(part.method, t)} —{" "}
                    {money(part.amountCents ?? 0)}
                  </p>
                  {pInfo.note && (
                    <p className="mt-1 text-sm leading-relaxed">{pInfo.note}</p>
                  )}
                  {pInfo.qrCodeBase64 && (
                    <img
                      src={`data:image/png;base64,${pInfo.qrCodeBase64}`}
                      alt={t("track.qrAltPart", { n: i + 1 })}
                      className="mx-auto mt-3 h-52 w-52 rounded-xl bg-white p-2"
                    />
                  )}
                  {pInfo.copyPaste && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 text-sm font-semibold">
                        {pInfo.copyPaste}
                      </code>
                      <CopyButton
                        text={pInfo.copyPaste}
                        label={t("track.copyPayment")}
                      />
                    </div>
                  )}
                  {pInfo.payUrl && (
                    <a
                      href={pInfo.payUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-display mt-3 flex min-h-12 items-center justify-center rounded-full bg-emerald-600 px-5 text-base font-black text-white"
                    >
                      {pInfo.mode === "paypal" || pInfo.method === "paypal"
                        ? t("track.payPaypalPart", { n: i + 1 })
                        : part.method === "boleto"
                          ? t("track.openBoletoPart", { n: i + 1 })
                          : part.method === "cartao"
                            ? t("track.payCardMpPart", { n: i + 1 })
                            : part.method === "paypal"
                              ? t("track.payPaypalPart", { n: i + 1 })
                              : t("track.openChargePart", { n: i + 1 })}
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(paymentNote || paymentCode || paymentUrl || paymentQr) && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5" aria-label={t("track.paymentAria")}>
          <h3 className="font-display font-extrabold">{t("track.paymentVia", { m: methodLabel })}</h3>
          {paymentNote && <p className="mt-1 text-sm leading-relaxed">{paymentNote}</p>}
          {paymentQr && (
            <img
              src={`data:image/png;base64,${paymentQr}`}
              alt={t("track.qrAlt")}
              className="mx-auto mt-3 h-52 w-52 rounded-xl bg-white p-2"
            />
          )}
          {paymentCode && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 text-sm font-semibold">
                {paymentCode}
              </code>
              <CopyButton text={paymentCode} label={t("track.copyPayment")} />
            </div>
          )}
          {viaPaypal && !paymentUrl && order.paymentStatus !== "aprovado" && (
            <button
              type="button"
              disabled={retryingPaypal}
              onClick={() => {
                setRetryingPaypal(true);
                void api
                  .retryPayPalPayment({ code: order.code })
                  .then((r) => {
                    let url = "";
                    try {
                      url =
                        (JSON.parse(r.order?.paymentInfo ?? "{}") as { payUrl?: string })
                          .payUrl ?? "";
                    } catch {
                      url = "";
                    }
                    if (url) window.location.href = url;
                    else window.location.reload();
                  })
                  .catch(() => setRetryingPaypal(false));
              }}
              className="font-display mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-emerald-600 px-5 text-base font-black text-white disabled:opacity-60"
            >
              {t("track.retryPaypal")}
            </button>
          )}
          {paymentUrl && (
            <a
              href={paymentUrl}
              target="_blank"
              rel="noreferrer"
              className="font-display mt-3 flex min-h-12 items-center justify-center rounded-full bg-emerald-600 px-5 text-base font-black text-white"
            >
              {order.paymentMethod === "boleto"
                ? t("track.openBoleto")
                : viaPaypal
                  ? t("track.payPaypal")
                  : order.paymentMethod === "cartao"
                    ? t("track.payCardMp")
                    : order.paymentMethod === "paypal"
                      ? t("track.payPaypal")
                      : t("track.openCharge")}
            </a>
          )}
        </section>
      )}

      <section className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm" aria-label={t("track.detailsAria")}>
        <div className="flex gap-3">
          <img src={img} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-semibold leading-snug">{order.productTitle}</p>
            {order.variation ? (
              <p className="mt-0.5 text-sm font-semibold text-[var(--accent)]">{order.variation}</p>
            ) : null}
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              {order.quantity} × {money(order.unitPriceCents)}
            </p>
          </div>
          <p className="font-display ml-auto shrink-0 font-black">{money(order.totalCents)}</p>
        </div>
        <dl className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--dim)]">{t("track.subtotal")}</dt>
            <dd className="font-semibold">{money(order.subtotalCents)}</dd>
          </div>
          {savedCents > 0 && (
            <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 font-bold text-emerald-700">
              <dt>
                {t("track.youSaved")}
                {order.couponCode ? (
                  <span className="font-semibold"> {t("track.withCoupon", { code: order.couponCode })}</span>
                ) : null}
              </dt>
              <dd>
                − {money(savedCents)} ({savedPct}%)
              </dd>
            </div>
          )}
          {order.orderBumpCents > 0 && (
            <div className="flex justify-between">
              <dt className="text-[var(--dim)]">
                {t("track.orderBumpLine", { title: order.orderBumpTitle || "Order bump" })}
              </dt>
              <dd className="font-semibold">+ {money(order.orderBumpCents)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-[var(--dim)]">{t("track.shippingLine", { name: order.shippingName })}</dt>
            <dd className="font-semibold">
              {order.shippingCents === 0 ? t("track.free") : money(order.shippingCents)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--dim)]">{t("track.paymentMethodLine")}</dt>
            <dd className="font-semibold">{methodLabel}</dd>
          </div>
        </dl>
        <div className="mt-4 border-t border-[var(--border)] pt-3 text-sm">
          <p className="font-display font-bold">{t("track.delivery")}</p>
          <p className="mt-1 leading-relaxed text-[var(--dim)]">
            {order.customerName}
            <br />
            {order.street}, {order.number}
            {order.complement ? ` — ${order.complement}` : ""}
            {order.neighborhood ? ` · ${order.neighborhood}` : ""}
            <br />
            {order.city}
            {order.uf ? `/${order.uf}` : ""} ·{" "}
            {viaPaypal || order.shippingName === "Envio internacional"
              ? t("checkout.postalCode")
              : "CEP"}{" "}
            {order.cep}
          </p>
        </div>
      </section>
    </div>
  );
}

function PageShell({ children, settings }: { children: ReactNode; settings?: Settings }) {
  const { t } = useLocale();
  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <button type="button" onClick={() => go("#/")} aria-label={t("common.backToStoreAria")}>
            <Logo height={42} />
          </button>
          <div className="flex items-center gap-1.5">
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
      <main className="mx-auto max-w-3xl px-4 pb-10 pt-5">{children}</main>
      <Footer settings={settings} />
    </div>
  );
}

export function LookupPage({ settings }: { settings: Settings }) {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const lookup = useMutation({
    mutationFn: (q: string) => api.lookupOrder({ query: q }),
    onSuccess: () => setSearched(true),
  });
  const orders = lookup.data?.orders ?? [];
  return (
    <PageShell settings={settings}>
      <h1 className="font-display text-2xl font-black">{t("track.title")}</h1>
      <p className="mt-1 text-[15px] text-[var(--dim)]">
        {t("track.subtitle")}
      </p>
      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim().length >= 3) lookup.mutate(query.trim());
        }}
      >
        <label htmlFor="track-query" className="sr-only">
          {t("track.queryLabel")}
        </label>
        <input {...FIELDS.lookupOrder.query}
          id="track-query"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("track.queryPh")}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
        />
        <button
          type="submit"
          disabled={lookup.isPending || query.trim().length < 3}
          className="font-display flex shrink-0 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 font-bold text-white disabled:opacity-50"
        >
          <Search size={18} /> {t("track.search")}
        </button>
      </form>
      {lookup.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {t("track.searchError")}
        </p>
      )}
      {searched && !lookup.isPending && orders.length === 0 && (
        <div className="mt-6 rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
          <ClipboardCopy size={30} className="mx-auto text-[var(--dim)]" />
          <p className="mt-2 font-display font-extrabold">{t("track.noneTitle")}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t("track.noneText")}
          </p>
        </div>
      )}
      <div className="mt-6 space-y-6">
        {orders.map((o) => (
          <OrderCard key={o.id} order={o} settings={settings} />
        ))}
      </div>
    </PageShell>
  );
}

export function OrderPage({ code, settings }: { code: string; settings: Settings }) {
  const { t } = useLocale();
  // Como o cliente voltou do PayPal (?paypal=cancel|return no hash):
  // cancelar nunca cobra e nunca prende o cliente — a página avisa,
  // mantém o pedido pendente e oferece tentar de novo ou voltar.
  const paypalReturn =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("paypal")
      : null;
  const q = useQuery({
    queryKey: ["order", code],
    queryFn: () => api.getOrder({ code }),
    refetchInterval: 30_000,
  });
  // Evento de compra dos pixels (Admin > Anúncios / Pixels): dispara
  // UMA vez por pedido, e só quando o pagamento foi aprovado (ou o Admin
  // avançou o atendimento manualmente) — um pedido ainda pendente não é
  // uma compra, então não dispara Purchase nem mostra a página de
  // "Pedido confirmado". A trava em sessionStorage impede duplicar no
  // refetch de 30s ou ao recarregar a página.
  const order = q.data?.order ?? null;
  const awaitingPayment = order ? isAwaitingPayment(order) : false;
  // Volta do PayPal: criar a ordem não cobra — a captura acontece no
  // servidor quando o cliente volta para esta página (return_url).
  // Chama uma vez por abertura; se ainda não aprovou, o servidor só
  // reconsulta e o pedido continua pendente, sem cobrar nada.
  const paypalCaptureTried = useRef("");
  useEffect(() => {
    if (!order || !awaitingPayment) return;
    if (!order.paymentInfo.includes('"mode":"paypal"')) return;
    if (paypalCaptureTried.current === order.code) return;
    paypalCaptureTried.current = order.code;
    void api
      .capturePayPalOrder({ code: order.code })
      .then(() => q.refetch())
      .catch(() => undefined);
  }, [order?.code, awaitingPayment]);
  // Pixels do afiliado da venda (se o pedido veio do link dele): o
  // Purchase vai também para os pixels dele, não só para os da loja.
  const affPixelsQuery = useQuery({
    queryKey: ["affiliate-pixels", order?.affiliateCode ?? ""],
    queryFn: () =>
      api.getAffiliatePixels({ code: order?.affiliateCode ?? "" }),
    enabled: !!order?.affiliateCode,
    staleTime: 5 * 60_000,
  });
  const affPixelsReady =
    !order?.affiliateCode ||
    affPixelsQuery.isSuccess ||
    affPixelsQuery.isError;
  useEffect(() => {
    if (!order || awaitingPayment || !affPixelsReady) return;
    const key = `vf-purchase-${order.code}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* sem storage, dispara mesmo assim uma vez por montagem */
    }
    trackPurchase(
      [settings.adPixels, affPixelsQuery.data?.pixels ?? EMPTY_PIXELS],
      {
        // Valor/moeda que o cliente pagou (pedido guarda a moeda).
        valueBRL:
          order.currency === "EUR"
            ? (order.totalCents / 100 / (settings.usdRate || 5)) *
              (settings.eurPerUsd ?? 0.92)
            : order.currency === "USD" || order.market === "intl"
              ? order.totalCents / 100 / (settings.usdRate || 5)
              : order.totalCents / 100,
        currency:
          order.currency === "EUR"
            ? "EUR"
            : order.currency === "USD" || order.market === "intl"
              ? "USD"
              : "BRL",
        transactionId: order.code,
      },
    );
  }, [order?.code, awaitingPayment, affPixelsReady]);
  return (
    <PageShell settings={settings}>
      {q.isPending && <p className="py-10 text-center text-[var(--dim)]">{t("track.loading")}</p>}
      {q.isError && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {t("track.loadError")}
        </p>
      )}
      {q.data && q.data.order === null && (
        <div className="rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
          <p className="font-display text-lg font-extrabold">{t("track.notFoundTitle")}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t("track.notFoundText")}
          </p>
          <button
            type="button"
            onClick={() => go("#/rastrear")}
            className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-5 font-bold text-white"
          >
            {t("track.goTracking")}
          </button>
          <button
            type="button"
            onClick={() => go("#/")}
            className="font-display ml-2 mt-4 min-h-11 rounded-full border border-[var(--accent)] px-5 font-bold text-[var(--accent)]"
          >
            {t("common.backToStore")}
          </button>
        </div>
      )}
      {q.data?.order && (
        <>
          {paypalReturn === "cancel" && awaitingPayment && (
            <div role="alert" className="mb-5 rounded-2xl border-2 border-red-300 bg-red-50 px-5 py-4 text-center text-red-900">
              <p className="font-display text-lg font-black">{t("track.paypalCancelTitle")}</p>
              <p className="mt-1 text-sm leading-relaxed">{t("track.paypalCancelText")}</p>
              <button
                type="button"
                onClick={() => go("#/")}
                className="font-display mt-3 min-h-11 rounded-full bg-[var(--accent)] px-5 font-bold text-white"
              >
                {t("common.backToStore")}
              </button>
            </div>
          )}
          {paypalReturn === "return" && awaitingPayment && (
            <p role="status" className="mb-5 rounded-2xl bg-sky-50 px-5 py-3 text-center text-sm font-semibold text-sky-900">
              {t("track.paypalReturnText")}
            </p>
          )}
          {awaitingPayment ? (
            <div className="mb-5 rounded-2xl bg-amber-400 px-5 py-4 text-center text-amber-950">
              <p className="font-display text-xl font-black">{t("track.pendingTitle")}</p>
              <p className="text-sm text-amber-900/90">
                {t("track.pendingText", { code: q.data.order.code })}
              </p>
              <p className="mt-2 text-sm font-semibold text-amber-900">
                {t("track.pendingNext")}
              </p>
            </div>
          ) : (
            <div className="mb-5 rounded-2xl bg-emerald-600 px-5 py-4 text-center text-white">
              <p className="font-display text-xl font-black">{t("track.confirmedTitle")}</p>
              <p className="text-sm text-white/90">
                {t("track.confirmedText", { name: q.data.order.customerName.split(" ")[0] ?? "", code: q.data.order.code })}
              </p>
            </div>
          )}
          <OrderCard order={q.data.order} settings={settings} />
        </>
      )}
    </PageShell>
  );
}
