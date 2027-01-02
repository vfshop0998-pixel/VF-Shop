import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowDown,
ArrowLeft,
ArrowRight,
ArrowUp,
BadgeCheck,
BadgePercent,
Bell,
BellOff,
BellRing,
BarChart3,
CalendarDays,
Check,
ChevronDown,
Copy,
Download,
KeyRound,
LayoutGrid,
Link2,
LogOut,
MessageCircle,
MousePointerClick,
PackageCheck,
PackagePlus,
Pencil,
PiggyBank,
Plus,
Rocket,
Save,
Settings2,
Trash2,
Truck,
Upload,
Users,
Wallet,
X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
/** Detalhe técnico do erro do gateway (só Admin): ex. PAYEE_ACCOUNT_RESTRICTED. */
function paymentErrorOf(paymentInfo: string): string {
  try {
    const info = JSON.parse(paymentInfo) as { errorDetail?: string; parts?: Array<{ info?: { errorDetail?: string } }> };
    if (info.errorDetail) return info.errorDetail;
    for (const part of info.parts ?? [])
      if (part.info?.errorDetail) return part.info.errorDetail;
  } catch { /* sem detalhe */ }
  return "";
}

import { fileToBase64 } from "./sdk-client";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import {
DEFAULT_AFTER,
DEFAULT_BEFORE,
DEFAULT_GALLERY_ASSETS,
InstallAppButton,
Logo,
Stars,
fmtBRL,
fmtDateTime,
photoList,
resolveMedia,
reviewVideoOf,
type OrderT,
} from "./lib";
import { OrderTimeline } from "./Tracking";
import { useLocale } from "./i18n";
import {
  VisualEditor,
  emptyVisualData,
  type VisualCaps,
  type VisualProductData,
} from "./VisualEditor";
import { validateAdPixels } from "./pixels";
import { AssistantBox } from "./AssistantBox";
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

const FIELDS = actionFields<typeof Actions>();

type AdminSettings = ApiResponse<typeof api, "adminLogin">["settings"];
type DescBlock = AdminSettings["descriptionBlocks"][number];

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25";
const labelCls = "mb-1 block text-sm font-semibold";
const sectionCls = "rounded-2xl bg-[var(--surface)] p-5 shadow-sm";
const h2Cls = "font-display text-lg font-extrabold";

function go(hash: string) {
  window.location.hash = hash;
}

/** Editor visual estilo Shopify: o dono edita tudo clicando nos blocos
 * da página montada — estes são os campos que ele alcança. */
const ADMIN_VISUAL_CAPS: VisualCaps = {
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
  settings: true,
  commission: true,
};

type CatalogVisualSource = {
  title: string; subtitle: string; description: string;
  titleEn: string; subtitleEn: string; descriptionEn: string;
  priceCents: number; compareAtCents: number;
  priceUsdCents: number; compareAtUsdCents: number;
  photos: string[]; videoUrl: string; descriptionImage: string;
  beforeAfter: { before: string; after: string } | null;
  specs: VisualProductData["specs"]; specsEn: VisualProductData["specsEn"];
  variations: VisualProductData["variations"];
  variationsEn: VisualProductData["variationsEn"];
  descriptionBlocks: VisualProductData["descriptionBlocks"];
  descriptionBlocksEn: VisualProductData["descriptionBlocksEn"];
  badges: string[]; category: string;
  quantityTiers: VisualProductData["quantityTiers"];
  freeShipping: boolean;
  importedReviews: VisualProductData["importedReviews"];
  market: string; language: string;
};

function visualFromSource(
  src: CatalogVisualSource,
  extra: Partial<VisualProductData> = {},
): VisualProductData {
  return emptyVisualData({
    title: src.title,
    subtitle: src.subtitle,
    description: src.description,
    titleEn: src.titleEn,
    subtitleEn: src.subtitleEn,
    descriptionEn: src.descriptionEn,
    priceCents: src.priceCents,
    compareAtCents: src.compareAtCents,
    priceUsdCents: src.priceUsdCents,
    compareAtUsdCents: src.compareAtUsdCents,
    photos: [...src.photos],
    videoUrl: src.videoUrl,
    descriptionImage: src.descriptionImage,
    beforeAfter: src.beforeAfter,
    specs: structuredClone(src.specs),
    specsEn: structuredClone(src.specsEn),
    variations: structuredClone(src.variations),
    variationsEn: structuredClone(src.variationsEn),
    descriptionBlocks: structuredClone(src.descriptionBlocks),
    descriptionBlocksEn: structuredClone(src.descriptionBlocksEn),
    badges: [...src.badges],
    category: src.category,
    quantityTiers: structuredClone(src.quantityTiers),
    freeShipping: src.freeShipping,
    importedReviews: structuredClone(src.importedReviews),
    market:
      src.market === "intl" || src.market === "both" ? src.market : "br",
    language:
      src.language === "en" || src.language === "es" ? src.language : "auto",
    ...extra,
  });
}

/** Limpa listas vazias antes de salvar (mesma regra do formulário). */
function cleanVisual(d: VisualProductData): VisualProductData {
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

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pedido Registrado — Aguardando Pagamento",
  confirmado: "Pedido Confirmado",
  preparacao: "Em Preparação",
  enviado: "Pedido Enviado",
  entregue: "Pedido Entregue",
};

function OrderAdminCard({
  order,
  pin,
  storeWhatsapp,
}: {
  order: OrderT;
  pin: string;
  storeWhatsapp: string;
}) {
  const queryClient = useQueryClient();
  const [tracking, setTracking] = useState(order.trackingCode);
  const [msg, setMsg] = useState("");
  const update = useMutation({
    mutationFn: (args: { status: "pendente" | "confirmado" | "preparacao" | "enviado" | "entregue"; trackingCode?: string }) =>
      api.updateOrderStatus({
        pin,
        orderId: order.id,
        status: args.status,
        trackingCode: args.trackingCode ?? "",
      }),
    onSuccess: (_r, args) => {
      setMsg(`Status atualizado para ${STATUS_LABEL[args.status]}.`);
      void queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      void queryClient.invalidateQueries({ queryKey: ["order"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao atualizar o pedido."),
  });

  const phoneDigits = order.phone.replace(/\D/g, "");
  const waNumber = phoneDigits.startsWith("55") ? phoneDigits : `55${phoneDigits}`;
  const waText = encodeURIComponent(
    `Olá, ${order.customerName.split(" ")[0]}! Aqui é da VF Shop. Atualização do seu pedido ${order.code}: ${STATUS_LABEL[order.status]}.${order.trackingCode ? ` Código de rastreio: ${order.trackingCode}.` : ""} Qualquer dúvida é só responder por aqui.`,
  );
  void storeWhatsapp;

  return (
    <article className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg font-black">{order.code}</p>
          <p className="text-sm text-[var(--dim)]">
            {fmtDateTime(order.createdAt)} · {order.customerName} · {order.email}
          </p>
          <p className="text-sm text-[var(--dim)]">
            CPF {order.cpf} · WhatsApp {order.phone}
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-lg font-black">{fmtBRL(order.totalCents)}</p>
          <p className="text-sm text-[var(--dim)]">
            {order.quantity} × produto ·{" "}
            {order.paymentMethod === "pix"
              ? "Pix"
              : order.paymentMethod === "boleto"
                ? "Boleto"
                : order.paymentMethod === "paypal"
                  ? "PayPal"
                  : order.paymentMethod === "dividido"
                    ? "Dividido em 2 formas"
                    : "Cartão"}
          </p>
          {order.affiliateCode && (
            <span className="mt-1 inline-block rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-700">
              {order.paymentStatus === "aprovado" ? "Venda paga de afiliado" : "Pedido de afiliado — sem pagamento aprovado"}: {order.affiliateCode}
            </span>
          )}
          <span className="mt-1 inline-block rounded-full bg-[var(--accent)]/10 px-2.5 py-0.5 text-xs font-bold text-[var(--accent)]">
            {order.paymentStatus === "aguardando"
              ? "Aguardando pagamento"
              : order.paymentStatus !== "aprovado"
                ? `${STATUS_LABEL[order.status] ?? order.status} — sem pagamento aprovado (fora da receita)`
                : STATUS_LABEL[order.status] ?? order.status}
          </span>
        </div>
      </div>
      <p className="mt-2 text-sm text-[var(--dim)]">
        Entrega: {order.street}, {order.number}
        {order.complement ? ` — ${order.complement}` : ""} · {order.neighborhood} · {order.city}/{order.uf} · CEP {order.cep} · {order.shippingName}
      </p>

      <div className="mt-4">
        <OrderTimeline order={order} />
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={update.isPending || order.status === "preparacao"}
          onClick={() => update.mutate({ status: "preparacao" })}
          className="flex min-h-11 items-center gap-2 rounded-full bg-amber-500 px-4 font-display text-sm font-extrabold text-white disabled:opacity-40"
        >
          <PackagePlus size={17} /> Marcar como Processando / Em Preparação
        </button>
        <button
          type="button"
          disabled={update.isPending || order.status === "entregue"}
          onClick={() => update.mutate({ status: "entregue" })}
          className="flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-4 font-display text-sm font-extrabold text-white disabled:opacity-40"
        >
          <PackageCheck size={17} /> Marcar como Entregue
        </button>
        <a
          href={`https://wa.me/${waNumber}?text=${waText}`}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-2 rounded-full bg-[#25d366] px-4 font-display text-sm font-extrabold text-white"
        >
          <MessageCircle size={17} /> Avisar no WhatsApp
        </a>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <label htmlFor={`track-${order.id}`} className="sr-only">
          Código de rastreio do pedido {order.code}
        </label>
        <input {...FIELDS.updateOrderStatus.trackingCode}
          id={`track-${order.id}`}
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          placeholder="Cole o código de rastreio (Correios/transportadora)"
          className={`${inputCls} min-w-[220px] flex-1`}
        />
        <button
          type="button"
          disabled={update.isPending || order.status === "enviado"}
          onClick={() => update.mutate({ status: "enviado", trackingCode: tracking })}
          className="flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 font-display text-sm font-extrabold text-white disabled:opacity-40"
        >
          <Truck size={17} /> Despachar Pedido
        </button>
      </div>
      {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
    </article>
  );
}

/**
 * Prepara um arquivo de imagem escolhido da galeria/aparelho para envio:
 * GIFs animados e PNGs vão como estão (para não congelar a animação nem
 * perder a transparência); as demais fotos são reduzidas para no máximo
 * 1600px e convertidas para JPEG, para o envio ficar leve mesmo com fotos
 * grandes de celular.
 */
async function prepareImageFile(
  file: File,
): Promise<{ dataBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" }> {
  // GIF animado e PNG (que pode ter transparência) vão COMO ESTÃO: passar
  // pelo canvas e converter para JPEG congelaria o GIF e apagaria a
  // transparência do PNG. Só fotos JPEG/WebP grandes são reduzidas.
  if (file.type === "image/gif" || file.type === "image/png") {
    const r = await fileToBase64(file);
    return {
      dataBase64: r.dataBase64,
      mimeType: file.type === "image/gif" ? "image/gif" : "image/png",
    };
  }
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("load"));
        el.src = url;
      });
      const maxSide = 1600;
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale < 1 || file.size > 1_500_000) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const cx = canvas.getContext("2d");
        if (cx) {
          cx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", 0.87),
          );
          if (blob) {
            const r = await fileToBase64(blob);
            return { dataBase64: r.dataBase64, mimeType: "image/jpeg" };
          }
        }
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    /* cai para o envio do arquivo original abaixo */
  }
  const r = await fileToBase64(file);
  const mime = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(r.mimeType)
    ? (r.mimeType as "image/jpeg" | "image/png" | "image/webp" | "image/gif")
    : "image/jpeg";
  return { dataBase64: r.dataBase64, mimeType: mime };
}

/**
 * Controles para adicionar imagens de duas formas: enviando arquivos da
 * galeria/aparelho (upload pela mídia do aparelho) ou colando o link (URL)
 * de uma imagem. Usado nas fotos do produto, no Antes/Depois, nos blocos
 * da descrição e nas fotos das avaliações.
 */
function ImagePicker({
  pin,
  onAdd,
  multiple = true,
  idPrefix,
}: {
  pin: string;
  onAdd: (urls: string[]) => void;
  multiple?: boolean;
  idPrefix: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErr("");
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          throw new Error(`“${file.name}” não é uma imagem.`);
        }
        const prepared = await prepareImageFile(file);
        const r = await api.uploadAdminImage({
          pin,
          dataBase64: prepared.dataBase64,
          mimeType: prepared.mimeType,
        });
        urls.push(r.url);
        if (!multiple) break;
      }
      if (urls.length > 0) onAdd(urls);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não foi possível enviar a imagem.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addByLink = () => {
    const v = link.trim();
    if (!v) return;
    onAdd([v]);
    setLink("");
    setErr("");
  };

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={`${idPrefix}-file`}
          className={`font-display flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload size={16} /> {busy ? "Enviando…" : "Enviar da galeria / aparelho"}
        </label>
        <input
          ref={fileRef}
          id={`${idPrefix}-file`}
          type="file"
          accept="image/*"
          multiple={multiple}
          className="sr-only"
          aria-label="Escolher imagem da galeria ou do aparelho"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <span className="text-xs text-[var(--dim)]">JPG, PNG, WebP ou GIF (até 10 MB)</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <label htmlFor={`${idPrefix}-link`} className="sr-only">
          Colar link (URL) da imagem
        </label>
        <input
          id={`${idPrefix}-link`}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addByLink();
            }
          }}
          placeholder="Ou cole o link da imagem: https://…/foto.jpg"
          maxLength={2000}
          className={`${inputCls} min-w-[220px] flex-1`}
        />
        <button
          type="button"
          onClick={addByLink}
          disabled={!link.trim()}
          className="font-display flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)] disabled:opacity-40"
        >
          <Link2 size={15} /> Adicionar por link
        </button>
      </div>
      {err && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {err}
        </p>
      )}
    </div>
  );
}

/**
 * Controles para adicionar um vídeo curto de duas formas: enviando um
 * arquivo da galeria/aparelho (MP4, MOV ou WEBM, até 30 MB) ou colando o
 * link (URL) de um vídeo. Usado no vídeo principal do produto e nos
 * blocos de vídeo da descrição.
 */
function VideoPicker({
  pin,
  value,
  onChange,
  idPrefix,
}: {
  pin: string;
  value: string;
  onChange: (next: string) => void;
  idPrefix: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const handleFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setErr("");
    setBusy(true);
    try {
      if (!file.type.startsWith("video/")) {
        throw new Error(`“${file.name}” não é um vídeo.`);
      }
      const mime = (
        file.type === "video/quicktime" || file.type === "video/webm"
          ? file.type
          : "video/mp4"
      ) as "video/mp4" | "video/quicktime" | "video/webm";
      if (file.size > 30_000_000) {
        throw new Error("Vídeo maior que 30 MB — envie um vídeo mais curto.");
      }
      const r = await fileToBase64(file);
      const res = await api.uploadAdminVideo({
        pin,
        dataBase64: r.dataBase64,
        mimeType: mime,
      });
      onChange(res.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não foi possível enviar o vídeo.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addByLink = () => {
    const v = link.trim();
    if (!v) return;
    onChange(v);
    setLink("");
    setErr("");
  };

  return (
    <div className="mt-2 space-y-2">
      {value ? (
        <div className="relative max-w-[320px] overflow-hidden rounded-xl border border-[var(--border)] bg-black">
          <video
            src={resolveMedia(value)}
            controls
            playsInline
            preload="metadata"
            className="max-h-[240px] w-full"
          />
          <button
            type="button"
            aria-label="Remover vídeo"
            onClick={() => onChange("")}
            className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <p className="text-sm text-[var(--dim)]">Nenhum vídeo ainda — envie da galeria ou cole um link abaixo.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={`${idPrefix}-file`}
          className={`font-display flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload size={16} /> {busy ? "Enviando…" : "Enviar vídeo da galeria / aparelho"}
        </label>
        <input
          ref={fileRef}
          id={`${idPrefix}-file`}
          type="file"
          accept="video/*"
          className="sr-only"
          aria-label="Escolher vídeo da galeria ou do aparelho"
          onChange={(e) => void handleFile(e.target.files)}
        />
        <span className="text-xs text-[var(--dim)]">MP4, MOV ou WEBM, até 30 MB</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <label htmlFor={`${idPrefix}-link`} className="sr-only">
          Colar link (URL) do vídeo
        </label>
        <input
          id={`${idPrefix}-link`}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addByLink();
            }
          }}
          placeholder="Ou cole o link do vídeo: https://…/video.mp4"
          maxLength={2000}
          className={`${inputCls} min-w-[220px] flex-1`}
        />
        <button
          type="button"
          onClick={addByLink}
          disabled={!link.trim()}
          className="font-display flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)] disabled:opacity-40"
        >
          <Link2 size={15} /> Adicionar por link
        </button>
      </div>
      {err && (
        <p role="alert" className="text-sm font-semibold text-red-600">
          {err}
        </p>
      )}
    </div>
  );
}

/**
 * Lista de imagens com pré-visualização, reordenação (setas) e remoção,
 * mais os controles de upload/link para adicionar novas sem apagar as
 * que já existem.
 */
function ImageListEditor({
  pin,
  values,
  onChange,
  idPrefix,
}: {
  pin: string;
  values: string[];
  onChange: (next: string[]) => void;
  idPrefix: string;
}) {
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= values.length) return;
    const arr = [...values];
    const a = arr[i];
    const b = arr[j];
    if (a === undefined || b === undefined) return;
    arr[i] = b;
    arr[j] = a;
    onChange(arr);
  };
  return (
    <div>
      {values.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">Nenhuma imagem ainda — envie da galeria ou cole um link abaixo.</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {values.map((v, i) => (
            <div key={`${v}-${i}`} className="w-[104px]">
              <div className="relative h-[104px] w-[104px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--space-surface-alt)]">
                <img
                  src={resolveMedia(v)}
                  alt={`Imagem ${i + 1}`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <button
                  type="button"
                  aria-label={`Remover imagem ${i + 1}`}
                  onClick={() => onChange(values.filter((_, j) => j !== i))}
                  className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <X size={14} />
                </button>
                <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
                  {i + 1}
                </span>
              </div>
              <div className="mt-1 flex justify-center gap-1">
                <button
                  type="button"
                  aria-label={`Mover imagem ${i + 1} para trás`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30"
                >
                  <ArrowLeft size={14} />
                </button>
                <button
                  type="button"
                  aria-label={`Mover imagem ${i + 1} para frente`}
                  disabled={i === values.length - 1}
                  onClick={() => move(i, 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30"
                >
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <ImagePicker
        pin={pin}
        idPrefix={idPrefix}
        onAdd={(urls) => onChange([...values, ...urls])}
      />
    </div>
  );
}

/**
 * Campo de imagem única (Antes/Depois): pré-visualização da imagem atual
 * (ou da padrão), upload da galeria, colar link ou digitar a URL, e botão
 * para voltar à imagem padrão.
 */
function SingleImageEditor({
  pin,
  value,
  onChange,
  idPrefix,
  label,
  defaultPreview,
  fieldProps,
}: {
  pin: string;
  value: string;
  onChange: (v: string) => void;
  idPrefix: string;
  label: string;
  defaultPreview: string;
  fieldProps?: Record<string, unknown>;
}) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      <div className="flex items-start gap-3">
        <img
          src={value.trim() ? resolveMedia(value.trim()) : defaultPreview}
          alt={`Pré-visualização: ${label}`}
          className="h-24 w-24 shrink-0 rounded-xl border border-[var(--border)] object-cover"
          loading="lazy"
        />
        <div className="min-w-0 flex-1">
          <label htmlFor={idPrefix} className="sr-only">
            {label} — URL da imagem
          </label>
          <input
            {...fieldProps}
            id={idPrefix}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://…/imagem.jpg"
            className={inputCls}
          />
          <p className="mt-1 text-xs text-[var(--dim)]">
            {value.trim() ? "Imagem personalizada em uso." : "Vazio = imagem padrão da loja."}
          </p>
          {value.trim() && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="mt-1 min-h-9 rounded-full border-2 border-[var(--border)] px-3 text-xs font-bold text-[var(--dim)]"
            >
              Voltar à imagem padrão
            </button>
          )}
        </div>
      </div>
      <ImagePicker
        pin={pin}
        idPrefix={`${idPrefix}-picker`}
        multiple={false}
        onAdd={(urls) => {
          const first = urls[0];
          if (first) onChange(first);
        }}
      />
    </div>
  );
}

function SettingsForm({ pin, initial }: { pin: string; initial: AdminSettings }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [s, setS] = useState<AdminSettings>(initial);
  // Fotos do produto: quando a loja ainda usa a galeria padrão (photos
  // vazio), o editor começa com as fotos padrão já existentes, para o
  // dono poder ver, reordenar e manter todas ao adicionar novas imagens
  // por upload ou por link — nada que já existe é removido.
  const [photosList, setPhotosList] = useState<string[]>(
    initial.photos.length > 0 ? [...initial.photos] : [...DEFAULT_GALLERY_ASSETS],
  );
  const [newPin, setNewPin] = useState("");
  const [msg, setMsg] = useState("");
  // Diagnóstico do Mercado Pago (Admin → Configurações → Mercado Pago):
  // testa o Access Token salvo sem expor o valor — só o resultado.
  type MpTest = ApiResponse<typeof api, "testMercadoPagoConnection">;
  const [mpTest, setMpTest] = useState<MpTest | null>(null);
  const mpTestMut = useMutation({
    mutationFn: () => api.testMercadoPagoConnection({ pin }),
    onSuccess: (r) => setMpTest(r),
    onError: (e) =>
      setMpTest({
        status: "error",
        tokenKind: "unknown",
        tokenLength: 0,
        hasSpaces: false,
        mpUserId: null,
        nickname: "",
        message: e instanceof Error ? e.message : "Erro ao testar a conexão.",
      }),
  });
  type PagarmeTest = ApiResponse<typeof api, "testPagarmeConnection">;
  const [pagarmeTest, setPagarmeTest] = useState<PagarmeTest | null>(null);
  const pagarmeTestMut = useMutation({
    mutationFn: () => api.testPagarmeConnection({ pin }),
    onSuccess: (r) => setPagarmeTest(r),
    onError: (e) => setPagarmeTest({ status: "error", message: e instanceof Error ? e.message : "Erro ao testar a Pagar.me." }),
  });
  type PaypalTest = ApiResponse<typeof api, "testPayPalConnection">;
  const [paypalTest, setPaypalTest] = useState<PaypalTest | null>(null);
  const paypalTestMut = useMutation({
    mutationFn: () => api.testPayPalConnection({ pin }),
    onSuccess: (r) => setPaypalTest(r),
    onError: (e) => setPaypalTest({ status: "error", message: e instanceof Error ? e.message : "Erro ao testar o PayPal." }),
  });
  type StripeTest = ApiResponse<typeof api, "testStripeConnection">;
  const [stripeTest, setStripeTest] = useState<StripeTest | null>(null);
  const stripeTestMut = useMutation({
    mutationFn: () => api.testStripeConnection({ pin }),
    onSuccess: (r) => setStripeTest(r),
    onError: (e) => setStripeTest({ status: "error", message: e instanceof Error ? e.message : "Erro ao testar a Stripe." }),
  });
  type AppmaxTest = ApiResponse<typeof api, "testAppmaxConnection">;
  const [appmaxTest, setAppmaxTest] = useState<AppmaxTest | null>(null);
  const appmaxTestMut = useMutation({
    mutationFn: () => api.testAppmaxConnection({ pin }),
    onSuccess: (r) => setAppmaxTest(r),
    onError: (e) => setAppmaxTest({ status: "error", capabilities: [], message: e instanceof Error ? e.message : "Erro ao testar a Appmax." }),
  });
  // Teste do e-mail de pedidos (Admin → Configurações → E-mail de
  // pedidos): envia um e-mail de teste para o próprio remetente.
  type EmailTest = ApiResponse<typeof api, "testOrderEmail">;
  const [emailTest, setEmailTest] = useState<EmailTest | null>(null);
  const emailTestMut = useMutation({
    mutationFn: () => api.testOrderEmail({ pin }),
    onSuccess: (r) => setEmailTest(r),
    onError: (e) =>
      setEmailTest({
        ok: false,
        message: e instanceof Error ? e.message : "Erro ao enviar o e-mail de teste.",
      }),
  });
  // Avaliações reais da CJ pela API oficial (Fornecedores > CJ).
  type CjReviews = ApiResponse<typeof api, "importCjReviews">;
  const [cjReviews, setCjReviews] = useState<CjReviews | null>(null);
  const cjReviewsMut = useMutation({
    mutationFn: () => api.importCjReviews({ pin }),
    onSuccess: (r) => setCjReviews(r),
    onError: (e) => setCjReviews({ status: "error", productsUpdated: 0, reviewsImported: 0, message: e instanceof Error ? e.message : "Erro ao importar avaliações da CJ." }),
  });
  // Validação ao vivo dos pixels: ID com formato errado não deixa salvar.
  const pixelErrors = validateAdPixels(s.adPixels);
  const pixelsValid =
    !pixelErrors.metaPixelId && !pixelErrors.googleAdsId && !pixelErrors.tiktokPixelId;
  // Remarketing por e-mail: relatório, teste por fluxo/idioma e executar.
  type RemarketingReport = ApiResponse<typeof api, "adminRemarketingReport">;
  const [remarketingReport, setRemarketingReport] = useState<RemarketingReport | null>(null);
  const [remarketingMsg, setRemarketingMsg] = useState("");
  const [remarketingFlow, setRemarketingFlow] = useState<"pending" | "welcome" | "couponReminder" | "postPurchase" | "winback">("pending");
  const [remarketingLocale, setRemarketingLocale] = useState<"pt" | "en" | "es">("pt");
  const remarketingReportMut = useMutation({
    mutationFn: () => api.adminRemarketingReport({ pin }),
    onSuccess: (r) => setRemarketingReport(r),
    onError: (e) => setRemarketingMsg(e instanceof Error ? e.message : "Erro no relatório."),
  });
  const remarketingTestMut = useMutation({
    mutationFn: () => api.testRemarketingEmail({ pin, flow: remarketingFlow, locale: remarketingLocale }),
    onSuccess: (r) => setRemarketingMsg(r.message),
    onError: (e) => setRemarketingMsg(e instanceof Error ? e.message : "Erro no teste."),
  });
  const remarketingRunMut = useMutation({
    mutationFn: () => api.runRemarketingNow({ pin }),
    onSuccess: (r) => { setRemarketingMsg(r.message); remarketingReportMut.mutate(); },
    onError: (e) => setRemarketingMsg(e instanceof Error ? e.message : "Erro ao executar."),
  });
  const set = <K extends keyof AdminSettings>(k: K, v: AdminSettings[K]) =>
    setS((prev) => ({ ...prev, [k]: v }));

  const save = useMutation({
    mutationFn: () =>
      api.updateSettings({
        pin,
        settings: {
          ...s,
          photos: photosList.map((x) => x.trim()).filter(Boolean),
          newPin,
        },
      }),
    onSuccess: () => {
      setMsg("Configurações salvas com sucesso.");
      void queryClient.invalidateQueries({ queryKey: ["store"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar."),
  });

  const setBlock = (i: number, block: DescBlock) =>
    set("descriptionBlocks", s.descriptionBlocks.map((b, j) => (j === i ? block : b)));
  const moveBlock = (i: number, dir: -1 | 1) => {
    const arr = [...s.descriptionBlocks];
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    const tmp = arr[i];
    const other = arr[j];
    if (!tmp || !other) return;
    arr[i] = other;
    arr[j] = tmp;
    set("descriptionBlocks", arr);
  };

  return (
    <div className="space-y-4">
      <section className={sectionCls}>
        <h2 className={h2Cls}>Produto e preços</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="s-title" className={labelCls}>Título do produto</label>
            <input {...FIELDS.updateSettings.settings.productTitle} id="s-title" value={s.productTitle} onChange={(e) => set("productTitle", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-subtitle" className={labelCls}>Subtítulo</label>
            <input {...FIELDS.updateSettings.settings.productSubtitle} id="s-subtitle" value={s.productSubtitle} onChange={(e) => set("productSubtitle", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-title-en" className={labelCls}>Título em inglês (visitante de fora)</label>
            <input id="s-title-en" value={s.productTitleEn ?? ""} onChange={(e) => set("productTitleEn", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-subtitle-en" className={labelCls}>Subtítulo em inglês</label>
            <input id="s-subtitle-en" value={s.productSubtitleEn ?? ""} onChange={(e) => set("productSubtitleEn", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-title-es" className={labelCls}>Título em espanhol (visitante de fora)</label>
            <input id="s-title-es" value={s.productTitleEs ?? ""} onChange={(e) => set("productTitleEs", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-subtitle-es" className={labelCls}>Subtítulo em espanhol</label>
            <input id="s-subtitle-es" value={s.productSubtitleEs ?? ""} onChange={(e) => set("productSubtitleEs", e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="s-price" className={labelCls}>Preço (R$)</label>
              <input {...FIELDS.updateSettings.settings.priceCents} id="s-price" type="number" value={s.priceCents / 100} onChange={(e) => set("priceCents", Math.round(Number(e.target.value) * 100))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-compare" className={labelCls}>Preço “de” (R$)</label>
              <input {...FIELDS.updateSettings.settings.compareAtCents} id="s-compare" type="number" value={s.compareAtCents / 100} onChange={(e) => set("compareAtCents", Math.round(Number(e.target.value) * 100))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-pix" className={labelCls}>Desconto Pix (%)</label>
              <input {...FIELDS.updateSettings.settings.pixDiscountPercent} id="s-pix" type="number" value={s.pixDiscountPercent} onChange={(e) => set("pixDiscountPercent", Number(e.target.value))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-stock" className={labelCls}>Estoque exibido</label>
              <input {...FIELDS.updateSettings.settings.stockLeft} id="s-stock" type="number" value={s.stockLeft} onChange={(e) => set("stockLeft", Number(e.target.value))} className={inputCls} />
            </div>
          </div>
          <div>
            <div>
              <label htmlFor="s-whats" className={labelCls}>WhatsApp da loja (opcional)</label>
              <input {...FIELDS.updateSettings.settings.whatsapp} id="s-whats" value={s.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="5511999999999" className={inputCls} />
            </div>
          </div>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Ofertas</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Aqui você edita a oferta da loja. O ledzinho e o cronômetro
          do topo ficam desligados por padrão; ligue só se quiser que
          eles voltem na vitrine, no produto e no checkout. As ofertas
          dentro da página continuam aparecendo normalmente.
        </p>
        <div className="mt-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border)] p-4">
            <div className="min-w-0">
              <p className="font-display text-base font-black">Ledzinho + cronômetro do topo</p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {s.offer.topBarEnabled ? "Ativado: aparece no topo das páginas." : "Desativado: topo limpo, só logomarca, busca e categorias."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!!s.offer.topBarEnabled}
              aria-label="Ativar ou desativar ledzinho e cronômetro do topo"
              onClick={() => {
                const enabled = !s.offer.topBarEnabled;
                set("offer", {
                  ...s.offer,
                  topBarEnabled: enabled,
                  ...(enabled ? { showMarquee: true, showOfferBar: true } : {}),
                });
              }}
              className={`relative h-12 w-24 shrink-0 rounded-full font-display text-sm font-black text-white transition ${s.offer.topBarEnabled ? "bg-emerald-600" : "bg-slate-400"}`}
            >
              <span className={`absolute top-1 h-10 w-10 rounded-full bg-white shadow transition-all ${s.offer.topBarEnabled ? "left-[52px]" : "left-1"}`} />
              <span className={s.offer.topBarEnabled ? "pr-9" : "pl-9"}>{s.offer.topBarEnabled ? "Ligado" : "Desligado"}</span>
            </button>
          </div>
          <p className="-mt-2 text-sm text-[var(--dim)]">Depois de ligar ou desligar, toque em salvar as configurações.</p>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border)] p-4">
            <div className="min-w-0">
              <p className="font-display text-base font-black">Faixa vermelha + cronômetro na página</p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {s.offer.showOfferBar !== false ? "Ativado: faixa abaixo da galeria e cronômetro acima do Antes e Depois." : "Desativado: sem faixa vermelha e sem cronômetro na página do produto."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={s.offer.showOfferBar !== false}
              aria-label="Ativar ou desativar faixa vermelha e cronômetro na página"
              onClick={() => set("offer", { ...s.offer, showOfferBar: s.offer.showOfferBar === false })}
              className={`relative h-12 w-24 shrink-0 rounded-full font-display text-sm font-black text-white transition ${s.offer.showOfferBar !== false ? "bg-emerald-600" : "bg-slate-400"}`}
            >
              <span className={`absolute top-1 h-10 w-10 rounded-full bg-white shadow transition-all ${s.offer.showOfferBar !== false ? "left-[52px]" : "left-1"}`} />
              <span className={s.offer.showOfferBar !== false ? "pr-9" : "pl-9"}>{s.offer.showOfferBar !== false ? "Ligado" : "Desligado"}</span>
            </button>
          </div>
          <p className="-mt-2 text-sm text-[var(--dim)]">Depois de ligar ou desligar, toque em salvar as configurações. Isso não mexe no ledzinho do topo.</p>

          <div>
            <span className={labelCls}>Nome da oferta</span>
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <label htmlFor="offer-name-pt" className={labelCls}>Português</label>
                <input id="offer-name-pt" value={s.offer.namePt} onChange={(e) => set("offer", { ...s.offer, namePt: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label htmlFor="offer-name-en" className={labelCls}>English</label>
                <input id="offer-name-en" value={s.offer.nameEn} onChange={(e) => set("offer", { ...s.offer, nameEn: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label htmlFor="offer-name-es" className={labelCls}>Español</label>
                <input id="offer-name-es" value={s.offer.nameEs} onChange={(e) => set("offer", { ...s.offer, nameEs: e.target.value })} className={inputCls} />
              </div>
            </div>
            <p className="mt-1 text-xs text-[var(--dim)]">
              É esse nome que aparece na faixa vermelha, na barra de cima e
              no banner da página inicial. Ex.: OFERTA DO DIA.
            </p>
          </div>

          <div>
            <span className={labelCls}>Texto abaixo do nome da oferta (banner da página inicial)</span>
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <label htmlFor="offer-sub-pt" className={labelCls}>Português</label>
                <input id="offer-sub-pt" value={s.offer.subtitlePt} onChange={(e) => set("offer", { ...s.offer, subtitlePt: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label htmlFor="offer-sub-en" className={labelCls}>English</label>
                <input id="offer-sub-en" value={s.offer.subtitleEn} onChange={(e) => set("offer", { ...s.offer, subtitleEn: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label htmlFor="offer-sub-es" className={labelCls}>Español</label>
                <input id="offer-sub-es" value={s.offer.subtitleEs} onChange={(e) => set("offer", { ...s.offer, subtitleEs: e.target.value })} className={inputCls} />
              </div>
            </div>
          </div>

          {(
            [
              ["marqueePt", "Textos da faixinha rolante — Português"],
              ["marqueeEn", "Textos da faixinha rolante — English"],
              ["marqueeEs", "Textos da faixinha rolante — Español"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <span className={labelCls}>{label}</span>
              <div className="space-y-2">
                {s.offer[key].map((item, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      aria-label={`${label} — item ${i + 1}`}
                      value={item}
                      onChange={(e) =>
                        set("offer", {
                          ...s.offer,
                          [key]: s.offer[key].map((x, j) => (j === i ? e.target.value : x)),
                        })
                      }
                      className={inputCls}
                    />
                    <button
                      type="button"
                      aria-label={`Remover item ${i + 1} de ${label}`}
                      onClick={() =>
                        set("offer", {
                          ...s.offer,
                          [key]: s.offer[key].filter((_, j) => j !== i),
                        })
                      }
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--space-surface-alt)] font-bold text-[var(--dim)]"
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
              </div>
              {s.offer[key].length < 10 && (
                <button
                  type="button"
                  onClick={() =>
                    set("offer", { ...s.offer, [key]: [...s.offer[key], ""] })
                  }
                  className="mt-2 min-h-11 rounded-full border-2 border-[var(--border)] px-4 text-sm font-bold text-[var(--accent)]"
                >
                  + Adicionar texto
                </button>
              )}
            </div>
          ))}

          <div>
            <label htmlFor="offer-countdown-mode" className={labelCls}>
              Cronômetro da oferta — conta até quando?
            </label>
            <select
              id="offer-countdown-mode"
              value={s.offer.countdownMode}
              onChange={(e) =>
                set("offer", {
                  ...s.offer,
                  countdownMode: e.target.value as typeof s.offer.countdownMode,
                })
              }
              className={inputCls}
            >
              <option value="endOfDay">Fim do dia de hoje (23:59) — oferta do dia, reinicia amanhã</option>
              <option value="fixed">Data e hora fixa que eu escolher</option>
              <option value="minutes">Duração em minutos, em ciclo</option>
            </select>
            {s.offer.countdownMode === "endOfDay" && (
              <p className="mt-1 text-sm text-[var(--dim)]">
                O relógio mostra só horas, minutos e segundos até as 23:59
                de hoje (horário de Brasília) e recomeça sozinho no dia
                seguinte.
              </p>
            )}
            {s.offer.countdownMode === "fixed" && (
              <div className="mt-2">
                <label htmlFor="offer-countdown-ends" className={labelCls}>
                  Data e hora em que a oferta expira (horário de Brasília)
                </label>
                <input
                  id="offer-countdown-ends"
                  type="datetime-local"
                  value={s.offer.countdownEndsAt}
                  onChange={(e) =>
                    set("offer", { ...s.offer, countdownEndsAt: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
            )}
            {s.offer.countdownMode === "minutes" && (
              <div className="mt-2">
                <label htmlFor="s-countdown" className={labelCls}>
                  Duração do cronômetro (minutos)
                </label>
                <input
                  {...FIELDS.updateSettings.settings.countdownMinutes}
                  id="s-countdown"
                  type="number"
                  min={1}
                  max={240}
                  value={s.countdownMinutes}
                  onChange={(e) => set("countdownMinutes", Number(e.target.value))}
                  className={inputCls}
                />
                <p className="mt-1 text-sm text-[var(--dim)]">
                  O relógio conta essa duração e recomeça em ciclo.
                </p>
              </div>
            )}
          </div>
          <p className="text-sm text-[var(--dim)]">
            Depois de mexer, toque em salvar as configurações para valer na loja.
          </p>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Botões de compra</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Texto dos botões Comprar Agora e Adicionar à Sacola em português,
          inglês e espanhol (vale também na barra móvel). Campo vazio usa o
          texto padrão. A cor vale para o botão Comprar Agora.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {([
            ["buyNowPt", "Comprar Agora (PT)", "Comprar Agora"],
            ["buyNowEn", "Buy Now (EN)", "Buy Now"],
            ["buyNowEs", "Comprar ahora (ES)", "Comprar ahora"],
            ["addToBagPt", "Adicionar à Sacola (PT)", "Adicionar à Sacola"],
            ["addToBagEn", "Add to Bag (EN)", "Add to Bag"],
            ["addToBagEs", "Añadir a la bolsa (ES)", "Añadir a la bolsa"],
          ] as const).map(([key, label, ph]) => (
            <div key={key}>
              <label htmlFor={`btn-${key}`} className={labelCls}>{label}</label>
              <input id={`btn-${key}`} value={s.buttons?.[key] ?? ""} placeholder={ph}
                onChange={(e) => set("buttons", { ...s.buttons, [key]: e.target.value })}
                className={inputCls} />
            </div>
          ))}
          <div>
            <label htmlFor="btn-color" className={labelCls}>Cor do Comprar Agora</label>
            <div className="flex items-center gap-2">
              <input id="btn-color" type="color" value={s.buttons?.color || "#3483fa"}
                onChange={(e) => set("buttons", { ...s.buttons, color: e.target.value })}
                className="h-11 w-16 cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1" />
              <button type="button" onClick={() => set("buttons", { ...s.buttons, color: "" })}
                className="min-h-11 rounded-full border border-[var(--border)] px-3 text-sm font-bold">
                Voltar ao azul da loja
              </button>
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-[var(--dim)]">
          Depois de mexer, toque em salvar as configurações para valer na loja.
        </p>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Banners promocionais</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Banner bonito na página inicial que troca de tema todo dia
          sozinho (cupom, aplicativo, cadastro, frete grátis, oferta da
          semana, categorias e destaque). Você pode fixar um tema agora
          ou editar título, subtítulo, botão e link de cada tema em
          português, inglês e espanhol. Campo vazio usa o texto padrão.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={s.banners?.enabled !== false}
              onChange={(e) => set("banners", { ...s.banners, enabled: e.target.checked })} />
            Mostrar banner na loja
          </label>
          <div>
            <label htmlFor="banner-theme" className={labelCls}>Tema do banner</label>
            <select id="banner-theme" value={s.banners?.manualTheme ?? ""}
              onChange={(e) => set("banners", { ...s.banners, manualTheme: e.target.value })}
              className={inputCls}>
              <option value="">Automático — troca todo dia</option>
              <option value="coupon">Cupom primeira compra (VFSHOP10)</option>
              <option value="app">Instalar aplicativo (VFAPP20)</option>
              <option value="signup">Cadastro (VF15)</option>
              <option value="shipping">Frete grátis / entrega internacional</option>
              <option value="week">Oferta da semana</option>
              <option value="category">Categorias em destaque</option>
              <option value="featured">Produto em destaque</option>
            </select>
          </div>
        </div>
        <div className="mt-4 space-y-4">
          {([
            ["coupon", "Cupom primeira compra"], ["app", "Instalar aplicativo"],
            ["signup", "Cadastro"], ["shipping", "Frete grátis"],
            ["week", "Oferta da semana"], ["category", "Categorias"],
            ["featured", "Produto em destaque"],
          ] as const).map(([theme, label]) => {
            const ov = s.banners?.overrides?.[theme] ?? { titlePt: "", titleEn: "", titleEs: "", subtitlePt: "", subtitleEn: "", subtitleEs: "", buttonPt: "", buttonEn: "", buttonEs: "", link: "" };
            const setOv = (key: string, value: string) =>
              set("banners", {
                ...s.banners,
                overrides: { ...s.banners?.overrides, [theme]: { ...ov, [key]: value } },
              });
            return (
              <details key={theme} className="rounded-2xl border border-[var(--border)] px-4 py-3">
                <summary className="min-h-11 cursor-pointer font-bold">Editar banner: {label}</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {([
                    ["titlePt", "Título (PT)"], ["titleEn", "Title (EN)"], ["titleEs", "Título (ES)"],
                    ["subtitlePt", "Subtítulo (PT)"], ["subtitleEn", "Subtitle (EN)"], ["subtitleEs", "Subtítulo (ES)"],
                    ["buttonPt", "Botão (PT)"], ["buttonEn", "Button (EN)"], ["buttonEs", "Botón (ES)"],
                  ] as const).map(([key, lab]) => (
                    <div key={key}>
                      <label className={labelCls} htmlFor={`banner-${theme}-${key}`}>{lab}</label>
                      <input id={`banner-${theme}-${key}`} value={ov[key] ?? ""}
                        onChange={(e) => setOv(key, e.target.value)} className={inputCls} />
                    </div>
                  ))}
                  <div>
                    <label className={labelCls} htmlFor={`banner-${theme}-link`}>Link do botão</label>
                    <input id={`banner-${theme}-link`} value={ov.link ?? ""} placeholder="#ofertas"
                      onChange={(e) => setOv("link", e.target.value)} className={inputCls} />
                  </div>
                </div>
              </details>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-[var(--dim)]">
          Depois de mexer, toque em salvar as configurações para valer na loja.
        </p>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Saque dos afiliados</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Valor mínimo para o afiliado solicitar saque (0 = sem mínimo) e
          texto de regra/prazo que aparece no Financeiro dele.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="withdrawal-min" className={labelCls}>Valor mínimo de saque (R$)</label>
            <input id="withdrawal-min" type="number" min={0} step="0.01"
              value={(s.withdrawalMinCents ?? 0) / 100}
              onChange={(e) => set("withdrawalMinCents", Math.round(Number(e.target.value) * 100))}
              className={inputCls} />
          </div>
          <div>
            <label htmlFor="withdrawal-note" className={labelCls}>Regra/prazo do saque (texto para o afiliado)</label>
            <input id="withdrawal-note" value={s.withdrawalNote ?? ""}
              placeholder="Ex.: Pagamos os saques toda sexta-feira."
              onChange={(e) => set("withdrawalNote", e.target.value)}
              className={inputCls} />
          </div>
        </div>
        <p className="mt-3 text-sm text-[var(--dim)]">Depois de mexer, toque em salvar as configurações.</p>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Clientes do afiliado (remarketing)</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          O afiliado vê só pedidos/leads do link dele. WhatsApp completo
          só de cliente que autorizou contato no checkout/cadastro; sem
          autorização fica mascarado. Nunca CPF, endereço completo ou
          cartão. Acesso registrado na aba Afiliados.
        </p>
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" checked={s.affiliateCustomerAccessEnabled !== false}
            onChange={(e) => set("affiliateCustomerAccessEnabled", e.target.checked)}
            className="h-5 w-5 accent-[#0b7ab8]" />
          Liberar clientes para afiliados (geral)
        </label>
        <div className="mt-3 grid gap-3">
          <div>
            <label htmlFor="aff-cust-msg-pending" className={labelCls}>Mensagem WhatsApp — pagamento pendente</label>
            <textarea id="aff-cust-msg-pending" rows={3} value={s.affiliateCustomerMsgPending ?? ""}
              onChange={(e) => set("affiliateCustomerMsgPending", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="aff-cust-msg-lead" className={labelCls}>Mensagem WhatsApp — cadastro com cupom</label>
            <textarea id="aff-cust-msg-lead" rows={3} value={s.affiliateCustomerMsgLead ?? ""}
              onChange={(e) => set("affiliateCustomerMsgLead", e.target.value)} className={inputCls} />
          </div>
          <p className="text-xs text-[var(--dim)]">Variáveis: {"{nome}"}, {"{codigo}"}, {"{produto}"}, {"{valor}"} e {"{link}"} (link seguro de 72h).</p>
        </div>
        <p className="mt-3 text-sm text-[var(--dim)]">Depois de mexer, toque em salvar as configurações.</p>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Categorias da loja (nichos)</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A loja grande mostra estas categorias na página inicial. Produto
          publicado aparece sozinho na categoria dele; produto clonado tem o
          nicho sugerido automaticamente e você pode trocar no editor visual.
          Desligue uma categoria para escondê-la da loja sem apagar nada.
        </p>
        <div className="mt-4 space-y-3">
          {[...s.storeCategories]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((c) => {
              const update = (patch: Partial<typeof c>) =>
                set(
                  "storeCategories",
                  s.storeCategories.map((x) =>
                    x.slug === c.slug ? { ...x, ...patch } : x,
                  ),
                );
              const move = (dir: -1 | 1) => {
                const sorted = [...s.storeCategories].sort(
                  (a, b) => a.sortOrder - b.sortOrder,
                );
                const i = sorted.findIndex((x) => x.slug === c.slug);
                const j = i + dir;
                if (j < 0 || j >= sorted.length) return;
                const other = sorted[j];
                if (!other) return;
                set(
                  "storeCategories",
                  s.storeCategories.map((x) =>
                    x.slug === c.slug
                      ? { ...x, sortOrder: other.sortOrder }
                      : x.slug === other.slug
                        ? { ...x, sortOrder: c.sortOrder }
                        : x,
                  ),
                );
              };
              return (
                <div
                  key={c.slug}
                  className="rounded-2xl border border-[var(--border)] p-3"
                >
                  <div className="flex items-center gap-2">
                    <strong className="min-w-0 flex-1 truncate text-sm">
                      {c.namePt}
                    </strong>
                    <button type="button" aria-label={`Subir ${c.namePt}`} onClick={() => move(-1)} className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)] font-bold">↑</button>
                    <button type="button" aria-label={`Descer ${c.namePt}`} onClick={() => move(1)} className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)] font-bold">↓</button>
                    <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={c.enabled}
                        onChange={(e) => update({ enabled: e.target.checked })}
                        className="h-5 w-5 accent-[var(--accent)]"
                      />
                      Na loja
                    </label>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`cat-pt-${c.slug}`} className={labelCls}>Nome (PT)</label>
                      <input id={`cat-pt-${c.slug}`} value={c.namePt} onChange={(e) => update({ namePt: e.target.value })} className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor={`cat-en-${c.slug}`} className={labelCls}>Name (EN)</label>
                      <input id={`cat-en-${c.slug}`} value={c.nameEn} onChange={(e) => update({ nameEn: e.target.value })} className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor={`cat-es-${c.slug}`} className={labelCls}>Nombre (ES)</label>
                      <input id={`cat-es-${c.slug}`} value={c.nameEs} onChange={(e) => update({ nameEs: e.target.value })} className={inputCls} />
                    </div>
                  </div>
                  <div className="mt-2">
                    <label htmlFor={`cat-img-${c.slug}`} className={labelCls}>
                      Imagem da categoria (opcional — link; vazio usa o ícone)
                    </label>
                    <input
                      id={`cat-img-${c.slug}`}
                      value={c.imageUrl}
                      onChange={(e) => update({ imageUrl: e.target.value })}
                      placeholder="https://…/imagem.jpg"
                      className={inputCls}
                    />
                  </div>
                </div>
              );
            })}
        </div>
        <p className="mt-3 text-sm text-[var(--dim)]">
          Depois de mexer, toque em salvar as configurações para valer na loja.
        </p>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Fotos e Antes/Depois</h2>
        <div className="mt-4 space-y-5">
          <div>
            <span className={labelCls}>Fotos do produto (na ordem da galeria da página de vendas)</span>
            <p className="mb-2 text-sm text-[var(--dim)]">
              Envie imagens da sua galeria ou do aparelho, ou cole o link de uma imagem.
              Use as setas para mudar a ordem. As fotos que já existem continuam — nada é apagado sozinho.
            </p>
            <ImageListEditor
              pin={pin}
              idPrefix="s-photos"
              values={photosList}
              onChange={setPhotosList}
            />
          </div>
          <div className="grid grid-cols-1 gap-5 border-t border-[var(--border)] pt-4 lg:grid-cols-2">
            <SingleImageEditor
              pin={pin}
              idPrefix="s-before"
              label="Imagem “Antes”"
              value={s.beforeUrl}
              onChange={(v) => set("beforeUrl", v)}
              defaultPreview={DEFAULT_BEFORE}
              fieldProps={FIELDS.updateSettings.settings.beforeUrl}
            />
            <SingleImageEditor
              pin={pin}
              idPrefix="s-after"
              label="Imagem “Depois”"
              value={s.afterUrl}
              onChange={(v) => set("afterUrl", v)}
              defaultPreview={DEFAULT_AFTER}
              fieldProps={FIELDS.updateSettings.settings.afterUrl}
            />
          </div>
          <p className="text-xs text-[var(--dim)]">
            Ao salvar uma imagem personalizada de Antes/Depois, ela passa a ser a comparação exibida
            na página de vendas; voltando à padrão, as comparações atuais (fogão, cerâmica, vidro, piso,
            rodas, banco, motor e sofá) voltam a aparecer.
          </p>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Descrição do produto (textos e mídias)</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Blocos de imagem aceitam URLs .gif, .png, .jpg e .webp — GIFs animados são exibidos animados.
          Em cada bloco de imagem você pode enviar uma foto da galeria/aparelho ou colar o link dela.
          Você também pode usar os atalhos asset:hero, asset:speeds, asset:battery, asset:heads,
          asset:rotation, asset:sizes, asset:uses, asset:specs e asset:vs-clean para as fotos enviadas.
        </p>
        <div className="mt-4 space-y-3">
          {s.descriptionBlocks.map((b, i) => (
            <div key={i} className="rounded-xl border border-[var(--border)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`block-type-${i}`} className="sr-only">Tipo do bloco {i + 1}</label>
                <select
                  id={`block-type-${i}`}
                  value={b.type}
                  onChange={(e) => setBlock(i, { ...b, type: e.target.value as DescBlock["type"] })}
                  className="rounded-lg border border-[var(--border)] px-2.5 py-2 text-sm font-semibold"
                >
                  <option value="heading">Título</option>
                  <option value="text">Texto</option>
                  <option value="image">Imagem / GIF</option>
                  <option value="video">Vídeo</option>
                </select>
                <span className="ml-auto flex gap-1">
                  <button type="button" aria-label={`Mover bloco ${i + 1} para cima`} onClick={() => moveBlock(i, -1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)]">
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" aria-label={`Mover bloco ${i + 1} para baixo`} onClick={() => moveBlock(i, 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)]">
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Excluir bloco ${i + 1}`}
                    onClick={() => set("descriptionBlocks", s.descriptionBlocks.filter((_, j) => j !== i))}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600"
                  >
                    <Trash2 size={16} />
                  </button>
                </span>
              </div>
              <label htmlFor={`block-content-${i}`} className="sr-only">Conteúdo do bloco {i + 1}</label>
              <textarea {...FIELDS.updateSettings.settings.descriptionBlocks.content}
                id={`block-content-${i}`}
                value={b.content}
                onChange={(e) => setBlock(i, { ...b, content: e.target.value })}
                rows={b.type === "text" ? 3 : 1}
                placeholder={b.type === "image" ? "https://…/midia.gif ou asset:hero" : "Texto do bloco"}
                className={`${inputCls} mt-2`}
              />
              {b.type === "image" && (
                <div className="mt-2">
                  {b.content.trim() && (
                    <img
                      src={resolveMedia(b.content.trim())}
                      alt={`Pré-visualização do bloco de imagem ${i + 1}`}
                      className="mb-1 max-h-44 rounded-xl border border-[var(--border)] object-contain"
                      loading="lazy"
                    />
                  )}
                  <ImagePicker
                    pin={pin}
                    idPrefix={`block-${i}`}
                    multiple={false}
                    onAdd={(urls) => {
                      const first = urls[0];
                      if (first) setBlock(i, { ...b, content: first });
                    }}
                  />
                </div>
              )}
              {b.type === "video" && (
                <div className="mt-2">
                  <VideoPicker
                    pin={pin}
                    idPrefix={`block-video-${i}`}
                    value={b.content}
                    onChange={(v) => setBlock(i, { ...b, content: v })}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["heading", "text", "image", "video"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => set("descriptionBlocks", [...s.descriptionBlocks, { type: t, content: "" }])}
              className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
            >
              <Plus size={15} /> {t === "heading" ? "Título" : t === "text" ? "Texto" : t === "video" ? "Vídeo" : "Imagem/GIF"}
            </button>
          ))}
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Cupons, desconto progressivo e frete</h2>
        <div className="mt-4 space-y-3">
          <p className={labelCls}>Desconto progressivo por quantidade (1 / 2 / 3 unidades)</p>
          <p className="text-sm text-[var(--dim)]">
            O maior desconto cuja quantidade mínima o cliente atingiu é aplicado sobre o subtotal,
            antes do cupom. Ex.: 1 un. = 0%, 2 un. = 10%, 3 un. = 20%.
          </p>
          {s.quantityTiers.map((t, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">A partir de</span>
              <label htmlFor={`tier-qty-${i}`} className="sr-only">Quantidade mínima da faixa {i + 1}</label>
              <input {...FIELDS.updateSettings.settings.quantityTiers.minQty}
                id={`tier-qty-${i}`}
                type="number"
                value={t.minQty}
                onChange={(e) => set("quantityTiers", s.quantityTiers.map((x, j) => (j === i ? { ...x, minQty: Number(e.target.value) } : x)))}
                className={`${inputCls} max-w-[80px]`}
              />
              <span className="text-sm font-semibold">{t.minQty === 1 ? "unidade" : "unidades"}:</span>
              <label htmlFor={`tier-pct-${i}`} className="sr-only">Percentual da faixa {i + 1}</label>
              <input {...FIELDS.updateSettings.settings.quantityTiers.percent}
                id={`tier-pct-${i}`}
                type="number"
                value={t.percent}
                onChange={(e) => set("quantityTiers", s.quantityTiers.map((x, j) => (j === i ? { ...x, percent: Number(e.target.value) } : x)))}
                className={`${inputCls} max-w-[100px]`}
              />
              <span className="text-sm font-semibold">% OFF</span>
              <button
                type="button"
                aria-label={`Excluir faixa de ${t.minQty} unidades`}
                onClick={() => set("quantityTiers", s.quantityTiers.filter((_, j) => j !== i))}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-600"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => set("quantityTiers", [...s.quantityTiers, { minQty: s.quantityTiers.length + 1, percent: 0 }])}
            className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
          >
            <Plus size={15} /> Nova faixa de quantidade
          </button>

          <p className={`${labelCls} pt-3`}>Cupons de desconto</p>
          <p className="text-sm text-[var(--dim)]">
            Cada cupom pode ser ativado/desativado e valer para a loja toda ou só para um produto
            (informe o slug, ex.: o endereço #/produto/<strong>slug</strong>). Cupons com nome de
            afiliado foram criados por ele no painel dele e só valem em pedidos com o link dele.
          </p>
          {s.coupons.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] p-3">
              <label htmlFor={`coupon-code-${i}`} className="sr-only">Código do cupom {i + 1}</label>
              <input {...FIELDS.updateSettings.settings.coupons.code}
                id={`coupon-code-${i}`}
                value={c.code}
                onChange={(e) => set("coupons", s.coupons.map((x, j) => (j === i ? { ...x, code: e.target.value.toUpperCase() } : x)))}
                className={`${inputCls} max-w-[200px]`}
                placeholder="CUPOM10"
              />
              <label htmlFor={`coupon-pct-${i}`} className="sr-only">Percentual do cupom {i + 1}</label>
              <input {...FIELDS.updateSettings.settings.coupons.percent}
                id={`coupon-pct-${i}`}
                type="number"
                value={c.percent}
                onChange={(e) => set("coupons", s.coupons.map((x, j) => (j === i ? { ...x, percent: Number(e.target.value) } : x)))}
                className={`${inputCls} max-w-[100px]`}
              />
              <span className="text-sm font-semibold">% OFF</span>
              <label className="flex min-h-10 cursor-pointer items-center gap-1.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={c.active !== false}
                  onChange={(e) => set("coupons", s.coupons.map((x, j) => (j === i ? { ...x, active: e.target.checked } : x)))}
                  className="h-5 w-5 accent-[#0b7ab8]"
                />
                Ativo
              </label>
              {c.code.trim().toUpperCase() === "VFSHOP10" ? (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  {t("admin.couponProtected")}
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`Excluir cupom ${c.code}`}
                  onClick={() => set("coupons", s.coupons.filter((_, j) => j !== i))}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              )}
              <div className="flex w-full flex-wrap items-center gap-2">
                <label htmlFor={`coupon-product-${i}`} className="text-sm font-semibold">Só para o produto (slug):</label>
                <input
                  id={`coupon-product-${i}`}
                  value={c.productSlug ?? ""}
                  onChange={(e) => set("coupons", s.coupons.map((x, j) => (j === i ? { ...x, productSlug: e.target.value.trim() } : x)))}
                  placeholder="Vazio = vale para toda a loja (ex.: escova-9-em-1)"
                  className={`${inputCls} min-w-[220px] flex-1`}
                />
                {c.affiliateCode ? (
                  <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                    Afiliado: {c.affiliateCode}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => set("coupons", [...s.coupons, { code: "", percent: 10, active: true, productSlug: "", affiliateCode: "" }])}
            className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
          >
            <Plus size={15} /> Novo cupom
          </button>
          <p className="text-xs text-[var(--dim)]">{t("admin.couponNote")}</p>

          <p className={`${labelCls} pt-3`}>Opções de frete</p>
          {s.shippingOptions.map((o, i) => (
            <div key={o.id} className="flex flex-wrap items-center gap-2">
              <label htmlFor={`ship-name-${i}`} className="sr-only">Nome do frete {i + 1}</label>
              <input {...FIELDS.updateSettings.settings.shippingOptions.name}
                id={`ship-name-${i}`}
                value={o.name}
                onChange={(e) => set("shippingOptions", s.shippingOptions.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                className={`${inputCls} max-w-[200px]`}
              />
              <label htmlFor={`ship-price-${i}`} className="sr-only">Preço do frete {i + 1} em reais</label>
              <input {...FIELDS.updateSettings.settings.shippingOptions.priceCents}
                id={`ship-price-${i}`}
                type="number"
                value={o.priceCents / 100}
                onChange={(e) => set("shippingOptions", s.shippingOptions.map((x, j) => (j === i ? { ...x, priceCents: Math.round(Number(e.target.value) * 100) } : x)))}
                className={`${inputCls} max-w-[110px]`}
              />
              <label htmlFor={`ship-eta-${i}`} className="sr-only">Prazo do frete {i + 1}</label>
              <input {...FIELDS.updateSettings.settings.shippingOptions.eta}
                id={`ship-eta-${i}`}
                value={o.eta}
                onChange={(e) => set("shippingOptions", s.shippingOptions.map((x, j) => (j === i ? { ...x, eta: e.target.value } : x)))}
                className={`${inputCls} max-w-[180px]`}
                placeholder="3 a 5 dias úteis"
              />
              {s.shippingOptions.length > 1 && (
                <button
                  type="button"
                  aria-label={`Excluir frete ${o.name}`}
                  onClick={() => set("shippingOptions", s.shippingOptions.filter((_, j) => j !== i))}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              set("shippingOptions", [
                ...s.shippingOptions,
                { id: `frete-${Date.now().toString(36)}`, name: "Nova opção", priceCents: 0, eta: "3 a 5 dias úteis" },
              ])
            }
            className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
          >
            <Plus size={15} /> Nova opção de frete
          </button>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.pixelsTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.pixelsSub")}</p>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="s-meta-pixel" className={labelCls}>{t("admin.pixelsMeta")}</label>
            <input {...FIELDS.updateSettings.settings.adPixels.metaPixelId} id="s-meta-pixel" value={s.adPixels.metaPixelId} onChange={(e) => set("adPixels", { ...s.adPixels, metaPixelId: e.target.value.trim() })} placeholder="123456789012345" inputMode="numeric" className={inputCls} />
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.pixelsMetaHelp")}</p>
            {pixelErrors.metaPixelId && (
              <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{pixelErrors.metaPixelId}</p>
            )}
          </div>
          <div>
            <label htmlFor="s-google-ads" className={labelCls}>{t("admin.pixelsGoogle")}</label>
            <input {...FIELDS.updateSettings.settings.adPixels.googleAdsId} id="s-google-ads" value={s.adPixels.googleAdsId} onChange={(e) => set("adPixels", { ...s.adPixels, googleAdsId: e.target.value.trim() })} placeholder="AW-123456789" className={inputCls} />
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.pixelsGoogleHelp")}</p>
            {pixelErrors.googleAdsId && (
              <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{pixelErrors.googleAdsId}</p>
            )}
          </div>
          <div>
            <label htmlFor="s-tiktok-pixel" className={labelCls}>{t("admin.pixelsTiktok")}</label>
            <input {...FIELDS.updateSettings.settings.adPixels.tiktokPixelId} id="s-tiktok-pixel" value={s.adPixels.tiktokPixelId} onChange={(e) => set("adPixels", { ...s.adPixels, tiktokPixelId: e.target.value.trim() })} placeholder="C1234567890123456" className={inputCls} />
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.pixelsTiktokHelp")}</p>
            {pixelErrors.tiktokPixelId && (
              <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{pixelErrors.tiktokPixelId}</p>
            )}
          </div>
          <p className="text-xs text-[var(--dim)]">{t("admin.pixelsNote")}</p>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.bumpTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.bumpSub")}</p>
        <div className="mt-4 space-y-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" checked={s.orderBump.carouselEnabled !== false} onChange={(e) => set("orderBump", { ...s.orderBump, carouselEnabled: e.target.checked })} className="h-5 w-5 accent-[#0b7ab8]" />
            Carrossel de produtos relacionados no checkout
          </label>
          <div>
            <label htmlFor="s-bump-slugs" className={labelCls}>Produtos do carrossel (slugs, um por linha)</label>
            <textarea id="s-bump-slugs" key={(s.orderBump.productSlugs ?? []).join("|")} defaultValue={(s.orderBump.productSlugs ?? []).join("\n")}
              onBlur={(e) => set("orderBump", { ...s.orderBump, productSlugs: e.target.value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean).slice(0, 30) })}
              placeholder={"Vazio = automático por nicho (ex.: limpeza puxa limpeza/casa/cozinha)"} rows={3} className={inputCls} />
            <p className="mt-1 text-xs text-[var(--dim)]">Com slugs preenchidos, só esses produtos aparecem, na ordem da lista. O produto principal nunca se repete no carrossel.</p>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" checked={s.orderBump.enabled} onChange={(e) => set("orderBump", { ...s.orderBump, enabled: e.target.checked })} className="h-5 w-5 accent-[#0b7ab8]" />
            {t("admin.bumpEnabled")}
          </label>
          <div>
            <label htmlFor="s-bump-title" className={labelCls}>{t("admin.bumpProductTitle")}</label>
            <input {...FIELDS.updateSettings.settings.orderBump.title} id="s-bump-title" value={s.orderBump.title} onChange={(e) => set("orderBump", { ...s.orderBump, title: e.target.value })} placeholder="Ex.: Kit de panos de microfibra (3 un.)" className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-bump-desc" className={labelCls}>{t("admin.bumpDesc")}</label>
            <textarea {...FIELDS.updateSettings.settings.orderBump.description} id="s-bump-desc" value={s.orderBump.description} onChange={(e) => set("orderBump", { ...s.orderBump, description: e.target.value })} placeholder="Ex.: Leve junto e deixe a limpeza ainda mais completa." rows={2} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-bump-title-en" className={labelCls}>Título em inglês (gringa)</label>
              <input id="s-bump-title-en" value={s.orderBump.titleEn ?? ""} onChange={(e) => set("orderBump", { ...s.orderBump, titleEn: e.target.value })} placeholder="E.g.: Microfiber cloth kit (3 pcs)" className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-bump-title-es" className={labelCls}>Título em espanhol (gringa)</label>
              <input id="s-bump-title-es" value={s.orderBump.titleEs ?? ""} onChange={(e) => set("orderBump", { ...s.orderBump, titleEs: e.target.value })} placeholder="Ej.: Kit de paños de microfibra (3 uds.)" className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-bump-desc-en" className={labelCls}>Descrição em inglês (gringa)</label>
              <textarea id="s-bump-desc-en" value={s.orderBump.descriptionEn ?? ""} onChange={(e) => set("orderBump", { ...s.orderBump, descriptionEn: e.target.value })} rows={2} className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-bump-desc-es" className={labelCls}>Descrição em espanhol (gringa)</label>
              <textarea id="s-bump-desc-es" value={s.orderBump.descriptionEs ?? ""} onChange={(e) => set("orderBump", { ...s.orderBump, descriptionEs: e.target.value })} rows={2} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-bump-price" className={labelCls}>{t("admin.bumpPrice")}</label>
              <input {...FIELDS.updateSettings.settings.orderBump.priceCents} id="s-bump-price" type="number" step="0.01" min="0" value={s.orderBump.priceCents / 100} onChange={(e) => set("orderBump", { ...s.orderBump, priceCents: Math.max(0, Math.round(Number(e.target.value) * 100)) || 0 })} className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-bump-img" className={labelCls}>{t("admin.bumpImage")}</label>
              <input {...FIELDS.updateSettings.settings.orderBump.imageUrl} id="s-bump-img" value={s.orderBump.imageUrl} onChange={(e) => set("orderBump", { ...s.orderBump, imageUrl: e.target.value })} placeholder="https://…/imagem.jpg ou asset:hero" className={inputCls} />
            </div>
          </div>
          {s.orderBump.imageUrl.trim() && (
            <img src={resolveMedia(s.orderBump.imageUrl.trim())} alt={t("admin.bumpPreviewAlt")} className="h-24 w-24 rounded-xl border border-[var(--border)] object-cover" loading="lazy" />
          )}
          <p className="text-xs text-[var(--dim)]">{t("admin.bumpNote")}</p>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.supTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {t("admin.supSub")}
        </p>
        <div className="mt-4 space-y-5">
          {(
            [
              {
                key: "aliexpress",
                name: "AliExpress",
                scope: "Internacional — Estados Unidos, Europa e mundo",
                keyLabel: "App Key (chave do aplicativo)",
                secretLabel: "App Secret",
                storeLabel: "ID da loja / afiliado (opcional)",
              },
              {
                key: "cj",
                name: "CJ Dropshipping",
                scope: "Nacional e internacional — Estados Unidos, Europa e mundo",
                keyLabel: "Chave de API (API Key)",
                secretLabel: "Senha da API / Secret",
                storeLabel: "E-mail da conta CJ (necessário para avaliações)",
              },
              {
                key: "dropi",
                name: "Dropi",
                scope: "Brasil e internacional",
                keyLabel: "Token de acesso (API Token)",
                secretLabel: "Chave secreta",
                storeLabel: "ID da loja (opcional)",
              },
            ] as const
          ).map((sup) => {
            const cred = s.suppliers[sup.key];
            const setCred = (patch: Partial<typeof cred>) =>
              set("suppliers", {
                ...s.suppliers,
                [sup.key]: { ...cred, ...patch },
              });
            return (
              <div key={sup.key} className="rounded-xl border border-[var(--border)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display font-extrabold">{sup.name}</p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${cred.enabled ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}
                  >
                    {cred.enabled ? t("admin.supOn") : t("admin.supOff")}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-[var(--dim)]">{sup.scope}</p>
                <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={cred.enabled}
                    onChange={(e) => setCred({ enabled: e.target.checked })}
                    className="h-5 w-5 accent-[#0b7ab8]"
                  />
                  {t("admin.supActivate", { name: sup.name })}
                </label>
                <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`sup-${sup.key}-key`} className={labelCls}>{sup.keyLabel}</label>
                    <input id={`sup-${sup.key}-key`} value={cred.apiKey} onChange={(e) => setCred({ apiKey: e.target.value })} className={inputCls} autoComplete="off" />
                  </div>
                  <div>
                    <label htmlFor={`sup-${sup.key}-secret`} className={labelCls}>{sup.secretLabel}</label>
                    <input id={`sup-${sup.key}-secret`} type="password" value={cred.apiSecret} onChange={(e) => setCred({ apiSecret: e.target.value })} placeholder="Deixe vazio para manter o atual" className={inputCls} autoComplete="off" />
                  </div>
                </div>
                <div className="mt-4">
                  <label htmlFor={`sup-${sup.key}-store`} className={labelCls}>{sup.storeLabel}</label>
                  <input id={`sup-${sup.key}-store`} value={cred.storeId} onChange={(e) => setCred({ storeId: e.target.value })} className={inputCls} autoComplete="off" />
                </div>
                {sup.key === "cj" ? (
                  <div className="mt-4">
                    <button type="button" onClick={() => cjReviewsMut.mutate()} disabled={cjReviewsMut.isPending} className="font-display min-h-11 rounded-full bg-[#0b7ab8] px-5 font-bold text-white disabled:opacity-60">
                      {cjReviewsMut.isPending ? "Importando avaliações da CJ…" : "Importar avaliações reais da CJ"}
                    </button>
                    <p className="mt-2 text-xs text-[var(--dim)]">Usa a chave de API e o e-mail da conta CJ salvos acima (salve as configurações antes). Só entra avaliação real da CJ, sem duplicar; sem chave, nada é inventado. Com a chave salva e o fornecedor ligado, a loja importa avaliações novas sozinha 1x por dia — o botão importa na hora.</p>
                    {cjReviews ? <p className="mt-2 text-sm font-semibold">{cjReviews.message}</p> : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="mt-5 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm leading-relaxed">
          <p className="font-display font-extrabold">Comissão e taxa dos afiliados</p>
          <p className="mt-1 text-[var(--dim)]">
            Comissão geral atual: <strong>{s.defaultCommissionPercent}%</strong> ·
            taxa atual: <strong>{s.feePercent}%</strong>. Para mudar, use
            <strong> Admin &gt; Afiliados &gt; Comissão e taxa dos afiliados</strong> —
            é o único lugar editável, para não ter dois valores diferentes.
          </p>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.footerTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.footerSub")}</p>
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-footercnpj" className={labelCls}>{t("admin.footerCnpj")}</label>
              <input {...FIELDS.updateSettings.settings.footerCnpj} id="s-footercnpj" value={s.footerCnpj} onChange={(e) => set("footerCnpj", e.target.value)} placeholder="00.000.000/0000-00" className={inputCls} />
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[var(--dim)]">Rodapé brasileiro fixo: VF Shop — Loja online, CNPJ acima (se preenchido), Rua Hannemann, 415 - Canindé, São Paulo - SP, 03031-040, formas de envio (Correios, SEDEX, PAC e transportadoras parceiras) e atendimento pelo WhatsApp e e-mail. Selos genéricos de terceiros foram removidos por não terem comprovação.</p>
          <div className="space-y-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.showStoryBubble} onChange={(e) => set("showStoryBubble", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.storyToggle")}
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.showWelcomePopup} onChange={(e) => set("showWelcomePopup", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.welcomeToggle")}
            </label>
            <p className="text-xs text-[var(--dim)]">{t("admin.welcomeToggleNote")}</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="s-signupcoupon" className={labelCls}>{t("admin.signupCouponPercent")}</label>
                <input {...FIELDS.updateSettings.settings.signupCouponPercent} id="s-signupcoupon" type="number" min={1} max={90} value={s.signupCouponPercent ?? 15} onChange={(e) => set("signupCouponPercent", Math.min(90, Math.max(1, Math.round(Number(e.target.value) || 15))))} className={`${inputCls} max-w-[160px]`} />
              </div>
              <div>
                <label htmlFor="s-popupdelay" className={labelCls}>Atraso do popup de cadastro (segundos)</label>
                <input {...FIELDS.updateSettings.settings.welcomePopupDelaySeconds} id="s-popupdelay" type="number" min={0} max={120} value={s.welcomePopupDelaySeconds ?? 8} onChange={(e) => set("welcomePopupDelaySeconds", Math.min(120, Math.max(0, Math.round(Number(e.target.value) || 0))))} className={`${inputCls} max-w-[160px]`} />
                <p className="mt-1 text-xs text-[var(--dim)]">Tempo depois que a página carrega até o popup aparecer. Padrão: 8 segundos. Não aparece no checkout nem dentro do aplicativo instalado.</p>
              </div>
              <div>
                <label htmlFor="s-appcoupon" className={labelCls}>{t("admin.appCouponPercent")}</label>
                <input {...FIELDS.updateSettings.settings.appCouponPercent} id="s-appcoupon" type="number" min={1} max={90} value={s.appCouponPercent ?? 20} onChange={(e) => set("appCouponPercent", Math.min(90, Math.max(1, Math.round(Number(e.target.value) || 20))))} className={`${inputCls} max-w-[160px]`} />
              </div>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.appCouponEnabled !== false} onChange={(e) => set("appCouponEnabled", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.appCouponToggle")}
            </label>
            <p className="text-xs text-[var(--dim)]">{t("admin.promoCouponNote")}</p>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.checkoutExitOfferEnabled !== false} onChange={(e) => set("checkoutExitOfferEnabled", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.exitOfferToggle")}
            </label>
          </div>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.intlTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.intlSub")}</p>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="s-intlship" className={labelCls}>{t("admin.intlShipping")}</label>
            <input {...FIELDS.updateSettings.settings.intlShippingCents} id="s-intlship" type="number" step="0.01" value={s.intlShippingCents / 100} onChange={(e) => set("intlShippingCents", Math.round(Number(e.target.value) * 100))} className={`${inputCls} max-w-[220px]`} />
          </div>
          <div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.brushIntlShippingIncluded !== false} onChange={(e) => set("brushIntlShippingIncluded", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.brushIntlShippingIncluded")}
            </label>
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.brushIntlShippingIncludedNote")}</p>
          </div>
          <div>
            <label htmlFor="s-defaultlocale" className={labelCls}>{t("admin.defaultLocale")}</label>
            <select id="s-defaultlocale" value={s.defaultLocale} onChange={(e) => set("defaultLocale", e.target.value as "pt" | "en" | "es")} className={`${inputCls} max-w-[260px]`}>
              <option value="pt">Português · R$</option>
              <option value="en">English · $</option>
              <option value="es">Español · $</option>
            </select>
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.defaultLocaleNote")}</p>
          </div>
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.mpTitle")}</h2>
        {/* Modo de pagamento: resumo de uma vez se cada meio está em
            produção. Venda real só acontece com credencial de produção —
            token de teste e chave de sandbox não cobram de verdade. */}
        <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
          <p className="font-display text-sm font-extrabold uppercase tracking-wide">{t("admin.payModeTitle")}</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{t("admin.payModeSub")}</p>
          <div className="mt-3 space-y-2 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{t("admin.payModeMp")}:</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  s.mpTokenKind === "access"
                    ? "bg-emerald-100 text-emerald-800"
                    : s.mpTokenKind === "none"
                      ? "bg-slate-100 text-slate-700"
                      : "bg-red-100 text-red-800"
                }`}
              >
                {s.mpTokenKind === "access"
                  ? t("admin.payModeMpLive")
                  : s.mpTokenKind === "test"
                    ? t("admin.payModeMpTest")
                    : s.mpTokenKind === "none"
                      ? t("admin.payModeMpNone")
                      : s.mpTokenKind === "public_key"
                        ? t("admin.payModeMpPublicKey")
                        : t("admin.payModeMpUnknown")}
              </span>
            </p>
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{t("admin.payModePp")}:</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  s.paypalEnv === "live" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                }`}
              >
                {s.paypalEnv === "live" ? t("admin.payModePpLive") : t("admin.payModePpSandbox")}
              </span>
              <span className="text-xs text-[var(--dim)]">
                {s.paypalClientId.trim() && s.paypalSecret.trim()
                  ? t("admin.payModePpKeys")
                  : t("admin.payModePpNoKeys")}
              </span>
            </p>
          </div>
        </div>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="s-usdrate" className={labelCls}>{t("admin.usdRate")}</label>
            <input {...FIELDS.updateSettings.settings.usdRate} id="s-usdrate" type="number" step="0.01" value={s.usdRate} onChange={(e) => set("usdRate", Number(e.target.value))} className={`${inputCls} max-w-[220px]`} />
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.usdRateNote")}</p>
          </div>
          <div>
            <label htmlFor="s-eurrate" className={labelCls}>{t("admin.eurRate")}</label>
            <input {...FIELDS.updateSettings.settings.eurPerUsd} id="s-eurrate" type="number" step="0.01" value={s.eurPerUsd ?? 0.92} onChange={(e) => set("eurPerUsd", Number(e.target.value))} className={`${inputCls} max-w-[220px]`} />
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.eurRateNote")}</p>
          </div>
          <div>
            <label htmlFor="s-ppid" className={labelCls}>{t("admin.ppClientId")}</label>
            <input {...FIELDS.updateSettings.settings.paypalClientId} id="s-ppid" value={s.paypalClientId} onChange={(e) => set("paypalClientId", e.target.value)} placeholder="Ex.: Axxxxxxxxxxxxxxxxx" className={inputCls} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-ppsecret" className={labelCls}>{t("admin.ppSecret")}</label>
              <input {...FIELDS.updateSettings.settings.paypalSecret} id="s-ppsecret" type="password" value={s.paypalSecret} onChange={(e) => set("paypalSecret", e.target.value)} placeholder="Deixe vazio para manter o atual" className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-ppenv" className={labelCls}>{t("admin.ppEnv")}</label>
              <select id="s-ppenv" value={s.paypalEnv} onChange={(e) => set("paypalEnv", e.target.value as "sandbox" | "live")} className={inputCls}>
                <option value="sandbox">{t("admin.ppSandbox")}</option>
                <option value="live">{t("admin.ppLive")}</option>
              </select>
              {s.paypalEnv === "sandbox" && (
                <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  {t("admin.ppLiveWarning")}
                </p>
              )}
            </div>
          </div>
          <p className="text-xs text-[var(--dim)]">{t("admin.ppNote")}</p>
          <div>
            <button
              type="button"
              disabled={paypalTestMut.isPending}
              onClick={() => paypalTestMut.mutate()}
              className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60"
            >
              <KeyRound size={16} />
              {paypalTestMut.isPending ? "Testando…" : "Testar conexão com o PayPal"}
            </button>
            {paypalTest && (
              <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-sm font-semibold ${paypalTest.status === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
                {paypalTest.message}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="s-mppub" className={labelCls}>Public Key do Mercado Pago</label>
            <input {...FIELDS.updateSettings.settings.mpPublicKey} id="s-mppub" value={s.mpPublicKey} onChange={(e) => set("mpPublicKey", e.target.value)} placeholder="APP_USR-…" className={inputCls} />
          </div>
          <div>
            <label htmlFor="s-mptoken" className={labelCls}>Access Token do Mercado Pago</label>
            <input {...FIELDS.updateSettings.settings.mpAccessToken} id="s-mptoken" type="password" value={s.mpAccessToken} onChange={(e) => set("mpAccessToken", e.target.value)} placeholder="Deixe vazio para manter o token atual" className={inputCls} />
            {s.mpTokenKind === "test" && (
              <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {t("admin.mpTestTokenWarning")}
              </p>
            )}
            <p className="mt-1 text-xs text-[var(--dim)]">
              Com o Access Token salvo, o serviço de pagamento passa a operar via Mercado Pago (Pix, cartão e boleto) sem mudar nada no checkout.
            </p>
          </div>
          <div>
            <button
              type="button"
              disabled={mpTestMut.isPending}
              onClick={() => mpTestMut.mutate()}
              className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60"
            >
              <KeyRound size={16} />
              {mpTestMut.isPending ? t("admin.mpTestTesting") : t("admin.mpTestButton")}
            </button>
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.mpTestNote")}</p>
            {mpTest && (
              <div
                role="status"
                className={`mt-3 rounded-xl px-4 py-3 text-sm ${
                  mpTest.status === "ok"
                    ? "bg-emerald-50 font-semibold text-emerald-800"
                    : mpTest.status === "test"
                      ? "bg-amber-50 font-semibold text-amber-800"
                      : mpTest.status === "empty"
                        ? "bg-slate-100 font-semibold text-slate-700"
                        : "bg-red-50 font-semibold text-red-800"
                }`}
              >
                <p className="font-display font-extrabold">
                  {t(`admin.mpTestStatus${mpTest.status === "unauthorized_policy" ? "Policy" : mpTest.status === "ok" ? "Ok" : mpTest.status === "test" ? "Test" : mpTest.status === "empty" ? "Empty" : mpTest.status === "invalid" ? "Invalid" : "Error"}`)}
                </p>
                <p className="mt-1 font-normal leading-relaxed">{mpTest.message}</p>
                <p className="mt-2 text-xs font-normal opacity-80">
                  {t("admin.mpTestKind")}:{" "}
                  {t(
                    `admin.mpTestKind${
                      mpTest.tokenKind === "access"
                        ? "Access"
                        : mpTest.tokenKind === "test"
                          ? "Test"
                          : mpTest.tokenKind === "public_key"
                            ? "PublicKey"
                            : mpTest.tokenKind === "none"
                              ? "None"
                              : "Unknown"
                    }`,
                  )}
                  {" · "}
                  {t("admin.mpTestLength")}: {mpTest.tokenLength}
                  {" · "}
                  {t("admin.mpTestSpaces")}:{" "}
                  {mpTest.hasSpaces ? t("admin.mpTestSpacesYes") : t("admin.mpTestSpacesNo")}
                  {mpTest.nickname ? ` · Mercado Pago: ${mpTest.nickname}` : ""}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border-2 border-[var(--border)] p-4">
            <h3 className="font-display text-base font-extrabold">Appmax — gateway principal do Brasil</h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Com a Appmax como principal e as credenciais salvas, Pix, boleto e cartão do Brasil passam por ela (fatura do cartão com o nome da loja). Sem credencial completa, o checkout continua no Mercado Pago, sem erro para o cliente. No Pix, o recebedor tende a aparecer como Appmax — "VF Shop" sozinho no Pix só com CNPJ com nome fantasia. Pagamento dividido continua funcionando (duas cobranças Appmax). Internacional continua PayPal.
            </p>
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="s-brgateway" className={labelCls}>Gateway principal do Brasil</label>
                  <select id="s-brgateway" value={s.brGateway} onChange={(e) => set("brGateway", e.target.value as "mercadopago" | "appmax" | "pagarme")} className={inputCls}>
                    <option value="pagarme">Pagar.me (principal)</option>
                    <option value="appmax">Appmax</option>
                    <option value="mercadopago">Mercado Pago (reserva)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="s-amenv" className={labelCls}>Ambiente da Appmax</label>
                  <select id="s-amenv" value={s.appmaxEnv} onChange={(e) => set("appmaxEnv", e.target.value as "sandbox" | "production")} className={inputCls}>
                    <option value="production">Produção (cobrança real)</option>
                    <option value="sandbox">Sandbox (teste, sem cobrança real)</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-3 text-sm font-semibold">
                <input type="checkbox" checked={s.appmaxEnabled} onChange={(e) => set("appmaxEnabled", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
                Ligar a Appmax
              </label>
              <div>
                <label htmlFor="s-amclient" className={labelCls}>Client ID da Appmax</label>
                <input id="s-amclient" value={s.appmaxClientId} onChange={(e) => set("appmaxClientId", e.target.value)} placeholder="Painel Appmax > API > Credenciais" className={inputCls} />
              </div>
              <div>
                <label htmlFor="s-amsecret" className={labelCls}>Client Secret da Appmax</label>
                <input id="s-amsecret" type="password" value={s.appmaxClientSecret} onChange={(e) => set("appmaxClientSecret", e.target.value)} placeholder="Deixe vazio para manter o atual (ele só aparece uma vez ao gerar)" className={inputCls} />
              </div>
              <div>
                <label htmlFor="s-amext" className={labelCls}>External ID da Appmax (tokenização do cartão no navegador)</label>
                <input id="s-amext" value={s.appmaxExternalId} onChange={(e) => set("appmaxExternalId", e.target.value)} placeholder="External ID do card da loja na tela API" className={inputCls} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="s-amstore" className={labelCls}>Nome da loja na fatura/checkout</label>
                  <input id="s-amstore" value={s.appmaxStoreName} onChange={(e) => set("appmaxStoreName", e.target.value)} placeholder="VF Shop" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="s-ammaxinst" className={labelCls}>Parcelas máximas no cartão</label>
                  <select id="s-ammaxinst" value={s.appmaxMaxInstallments} onChange={(e) => set("appmaxMaxInstallments", Number(e.target.value))} className={inputCls}>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="s-amwebhook" className={labelCls}>URL de webhook (cadastre na Appmax: API &gt; Webhooks, eventos de Pedidos e Pagamentos)</label>
                <input id="s-amwebhook" readOnly value={s.appmaxWebhookToken ? `${window.location.origin}/webhooks/appmax/${s.appmaxWebhookToken}` : "Salve com a Appmax ligada para gerar a URL"} className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">Não compartilhe esta URL. A confirmação de Pix/boleto/cartão chega por ela e a loja reconsulta a Appmax antes de aprovar o pedido.</p>
              </div>
              <div>
                <button type="button" disabled={appmaxTestMut.isPending} onClick={() => appmaxTestMut.mutate()} className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60">
                  <KeyRound size={16} />
                  {appmaxTestMut.isPending ? "Testando…" : "Testar conexão com a Appmax"}
                </button>
                <p className="mt-1 text-xs text-[var(--dim)]">Salve as credenciais antes de testar. O teste não cria cobrança.</p>
                {appmaxTest && (
                  <div role="status" className={`mt-3 rounded-xl px-4 py-3 text-sm ${appmaxTest.status === "ok" ? "bg-emerald-50 font-semibold text-emerald-800" : appmaxTest.status === "empty" ? "bg-slate-100 font-semibold text-slate-700" : "bg-red-50 font-semibold text-red-800"}`}>
                    <p className="leading-relaxed">{appmaxTest.message}</p>
                    {appmaxTest.capabilities.length > 0 && <p className="mt-1 text-xs font-normal opacity-80">{appmaxTest.capabilities.map((c) => `${c.id}: ${c.status}`).join(" · ")}</p>}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="rounded-2xl border-2 border-[var(--border)] p-4">
            <h3 className="font-display text-base font-extrabold">Pagar.me — gateway do Brasil</h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Com a Pagar.me como principal (seletor acima), ligada e com a chave secreta salva, Pix, boleto e cartão do Brasil passam por ela. No cartão, a fatura mostra o nome abaixo (padrão VF SHOP). No Pix, o recebedor segue o cadastro da conta Pagar.me: com CNPJ com nome fantasia aparece o nome da loja; MEI sem nome fantasia pode mostrar o nome do cadastro. Sem credencial completa, o checkout segue no gateway atual, sem erro para o cliente. Pagamento dividido continua funcionando (duas cobranças Pagar.me). Internacional continua PayPal.
            </p>
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="s-pmenv" className={labelCls}>Ambiente da Pagar.me</label>
                  <select id="s-pmenv" value={s.pagarmeEnv} onChange={(e) => set("pagarmeEnv", e.target.value as "sandbox" | "production")} className={inputCls}>
                    <option value="production">Produção (cobrança real, chaves sk_live/pk_live)</option>
                    <option value="sandbox">Sandbox/teste (sem cobrança real, chaves sk_test/pk_test)</option>
                  </select>
                </div>
                <label className="flex items-center gap-3 self-end pb-2 text-sm font-semibold">
                  <input type="checkbox" checked={s.pagarmeEnabled} onChange={(e) => set("pagarmeEnabled", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
                  Ligar a Pagar.me
                </label>
              </div>
              <div>
                <label htmlFor="s-pmsecret" className={labelCls}>Chave secreta da Pagar.me (sk_live_… ou sk_test_…)</label>
                <input id="s-pmsecret" type="password" value={s.pagarmeSecretKey} onChange={(e) => set("pagarmeSecretKey", e.target.value)} placeholder="Deixe vazio para manter a atual — nunca mande no chat" className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">Dashboard da Pagar.me &gt; Configurações &gt; Chaves de API (conta na API v5).</p>
              </div>
              <div>
                <label htmlFor="s-pmpub" className={labelCls}>Chave pública da Pagar.me (pk_live_… ou pk_test_…, tokenização do cartão)</label>
                <input id="s-pmpub" value={s.pagarmePublicKey} onChange={(e) => set("pagarmePublicKey", e.target.value)} placeholder="pk_live_…" className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">Mesmo ambiente da chave secreta. Libere também o domínio da loja nas configurações da conta no dashboard da Pagar.me, senão o cartão não tokeniza.</p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="s-pmdescriptor" className={labelCls}>Nome na fatura do cartão</label>
                  <input id="s-pmdescriptor" value={s.pagarmeStatementDescriptor} onChange={(e) => set("pagarmeStatementDescriptor", e.target.value)} placeholder="VF SHOP" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="s-pmmaxinst" className={labelCls}>Parcelas máximas no cartão</label>
                  <select id="s-pmmaxinst" value={s.pagarmeMaxInstallments} onChange={(e) => set("pagarmeMaxInstallments", Number(e.target.value))} className={inputCls}>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="s-pmwebhook" className={labelCls}>URL de webhook (cadastre no dashboard da Pagar.me, eventos order.paid e charge.paid)</label>
                <input id="s-pmwebhook" readOnly value={s.pagarmeWebhookToken ? `${window.location.origin}/webhooks/pagarme/${s.pagarmeWebhookToken}` : "Salve com a Pagar.me ligada para gerar a URL"} className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">Não compartilhe esta URL. A confirmação de Pix/boleto/cartão chega por ela e a loja reconsulta a Pagar.me antes de aprovar o pedido.</p>
              </div>
              <div>
                <button type="button" disabled={pagarmeTestMut.isPending} onClick={() => pagarmeTestMut.mutate()} className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60">
                  <KeyRound size={16} />
                  {pagarmeTestMut.isPending ? "Testando…" : "Testar conexão com a Pagar.me"}
                </button>
                <p className="mt-1 text-xs text-[var(--dim)]">Salve as chaves antes de testar. O teste não cria cobrança.</p>
                {pagarmeTest && (
                  <div role="status" className={`mt-3 rounded-xl px-4 py-3 text-sm ${pagarmeTest.status === "ok" ? "bg-emerald-50 font-semibold text-emerald-800" : pagarmeTest.status === "empty" ? "bg-slate-100 font-semibold text-slate-700" : "bg-red-50 font-semibold text-red-800"}`}>
                    <p className="leading-relaxed">{pagarmeTest.message}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[var(--border)] p-4">
            <h3 className="font-display text-base font-extrabold">Stripe — checkout internacional (cartão US$/€)</h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Com a Stripe ligada e a chave secreta de produção salva, o checkout internacional mostra cartão via Stripe (página segura da Stripe, US$ ou €) ao lado do PayPal. Brasil não muda: Pix e cartão seguem no gateway brasileiro, sem Pix/boleto fora do Brasil. A conta atual é VF Shop Express — esse nome pode aparecer no checkout/fatura do cliente. Ative cartão em USD/EUR no dashboard da Stripe (Settings &gt; Payment methods), cadastre o webhook abaixo e faça um pedido de teste pequeno antes de anunciar. Chaves só aqui no Admin, nunca no chat.
            </p>
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="s-stenv" className={labelCls}>Ambiente da Stripe</label>
                  <select id="s-stenv" value={s.stripeEnv} onChange={(e) => set("stripeEnv", e.target.value as "sandbox" | "production")} className={inputCls}>
                    <option value="production">Produção (cobrança real, chaves sk_live/pk_live)</option>
                    <option value="sandbox">Teste (sem cobrança real, chaves sk_test/pk_test)</option>
                  </select>
                </div>
                <label className="flex items-center gap-3 self-end pb-2 text-sm font-semibold">
                  <input type="checkbox" checked={s.stripeEnabled} onChange={(e) => set("stripeEnabled", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
                  Ligar a Stripe no internacional
                </label>
              </div>
              <div>
                <label htmlFor="s-stsecret" className={labelCls}>Chave secreta da Stripe (sk_live_…)</label>
                <input id="s-stsecret" type="password" value={s.stripeSecretKey} onChange={(e) => set("stripeSecretKey", e.target.value)} placeholder="Deixe vazio para manter a atual — nunca mande no chat" className={inputCls} />
              </div>
              <div>
                <label htmlFor="s-stpub" className={labelCls}>Chave publicável da Stripe (pk_live_…)</label>
                <input id="s-stpub" value={s.stripePublishableKey} onChange={(e) => set("stripePublishableKey", e.target.value)} placeholder="pk_live_…" className={inputCls} />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="s-stdescriptor" className={labelCls}>Nome na fatura do cartão</label>
                  <input id="s-stdescriptor" value={s.stripeStatementDescriptor} onChange={(e) => set("stripeStatementDescriptor", e.target.value)} placeholder="VF SHOP" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="s-stwebhook" className={labelCls}>URL de webhook (cadastre na Stripe: Developers &gt; Webhooks, evento checkout.session.completed)</label>
                  <input id="s-stwebhook" readOnly value={`${window.location.origin}/webhooks/stripe`} className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="s-stwhsecret" className={labelCls}>Segredo do webhook da Stripe (whsec_…)</label>
                <input id="s-stwhsecret" type="password" value={s.stripeWebhookSecret} onChange={(e) => set("stripeWebhookSecret", e.target.value)} placeholder="Deixe vazio para manter o atual — nunca mande no chat" className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">A loja valida a assinatura e reconsulta a Stripe antes de aprovar o pedido.</p>
              </div>
              <div>
                <button type="button" disabled={stripeTestMut.isPending} onClick={() => stripeTestMut.mutate()} className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60">
                  <KeyRound size={16} />
                  {stripeTestMut.isPending ? "Testando…" : "Testar conexão com a Stripe"}
                </button>
                <p className="mt-1 text-xs text-[var(--dim)]">Salve as chaves antes de testar. O teste não cria cobrança.</p>
                {stripeTest && (
                  <div role="status" className={`mt-3 rounded-xl px-4 py-3 text-sm ${stripeTest.status === "ok" ? "bg-emerald-50 font-semibold text-emerald-800" : stripeTest.status === "empty" ? "bg-slate-100 font-semibold text-slate-700" : "bg-red-50 font-semibold text-red-800"}`}>
                    <p className="leading-relaxed">{stripeTest.message}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div>
            <label htmlFor="s-newpin" className={labelCls}>Novo PIN do Admin (opcional)</label>
            <input {...FIELDS.updateSettings.settings.newPin} id="s-newpin" type="password" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="Deixe vazio para manter o PIN atual" className={inputCls} />
          </div>
        </div>
      </section>

      {/* E-mail de pedidos: quando o cliente finaliza o pedido, a loja
          manda um e-mail do suporte com a cobrança gerada (Pix, boleto
          ou cartão) para ele finalizar o pagamento, como a Shopee e o
          Mercado Livre. Desligado ou sem SMTP, o pedido funciona normal
          e nenhum e-mail é enviado. */}
      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.emailTitle")}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.emailSub")}</p>
        <div className="mt-4 space-y-4">
          <label className="flex items-center gap-3 text-sm font-semibold">
            <input type="checkbox" checked={s.emailEnabled} onChange={(e) => set("emailEnabled", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
            {t("admin.emailEnabled")}
          </label>
          <div>
            <label htmlFor="s-email-from" className={labelCls}>{t("admin.emailFrom")}</label>
            <input {...FIELDS.updateSettings.settings.emailFrom} id="s-email-from" type="email" value={s.emailFrom} onChange={(e) => set("emailFrom", e.target.value)} placeholder="suporte.vfshop@gmail.com" className={inputCls} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="s-email-host" className={labelCls}>{t("admin.emailSmtpHost")}</label>
              <input {...FIELDS.updateSettings.settings.emailSmtpHost} id="s-email-host" value={s.emailSmtpHost} onChange={(e) => set("emailSmtpHost", e.target.value)} placeholder="smtp.gmail.com" className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-email-port" className={labelCls}>{t("admin.emailSmtpPort")}</label>
              <input {...FIELDS.updateSettings.settings.emailSmtpPort} id="s-email-port" type="number" value={s.emailSmtpPort} onChange={(e) => set("emailSmtpPort", Number(e.target.value))} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="s-email-user" className={labelCls}>{t("admin.emailSmtpUser")}</label>
              <input {...FIELDS.updateSettings.settings.emailSmtpUser} id="s-email-user" type="email" value={s.emailSmtpUser} onChange={(e) => set("emailSmtpUser", e.target.value)} placeholder="suporte.vfshop@gmail.com" className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-email-pass" className={labelCls}>{t("admin.emailSmtpPass")}</label>
              <input {...FIELDS.updateSettings.settings.emailSmtpPass} id="s-email-pass" type="password" value={s.emailSmtpPass} onChange={(e) => set("emailSmtpPass", e.target.value)} placeholder={t("admin.emailSmtpPassKeep")} className={inputCls} />
            </div>
          </div>
          <p className="text-xs text-[var(--dim)]">{t("admin.emailGmailNote")}</p>
          <p className="text-xs text-[var(--dim)]">{t("admin.emailNote")}</p>
          <div>
            <button
              type="button"
              disabled={emailTestMut.isPending}
              onClick={() => emailTestMut.mutate()}
              className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60"
            >
              {emailTestMut.isPending ? t("admin.emailTestTesting") : t("admin.emailTestButton")}
            </button>
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.emailTestNote")}</p>
            {emailTest && (
              <div
                role="status"
                className={`mt-3 rounded-xl px-4 py-3 text-sm font-semibold ${
                  emailTest.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"
                }`}
              >
                <p className="font-normal leading-relaxed">{emailTest.message}</p>
              </div>
            )}
          </div>
        </div>
      </section>


      {/* Remarketing por e-mail (Brasil + gringa): fluxos com consentimento,
          descadastro em 1 clique, modelos PT/EN/ES e relatório. */}
      <section className={sectionCls}>
        <h2 className={h2Cls}>Remarketing por e-mail</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Recupera pedido pendente, cadastro com cupom, pós-compra e cliente antigo — no Brasil em português com R$, Pix/boleto/cartão, e na gringa em inglês/espanhol com US$/€. Só sai para quem autorizou contato ou tem pedido relacionado, com descadastro em 1 clique e sem duplicar. Remetente padrão: suporte.vfshop@gmail.com (editável na seção E-mail de pedidos acima). Para ligar: salve o SMTP (Gmail: smtp.gmail.com, porta 587, usuário suporte.vfshop@gmail.com e senha de aplicativo da conta Google — nunca a senha normal, nunca no chat), envie o teste, ligue o interruptor abaixo e salve. Gmail tem limite diário de envio; com volume, o ideal é domínio próprio com SPF/DKIM.
        </p>
        <div className="mt-4 space-y-4">
          <label className="flex items-center gap-3 text-sm font-semibold">
            <input type="checkbox" checked={s.emailRemarketing.enabled} onChange={(e) => set("emailRemarketing", { ...s.emailRemarketing, enabled: e.target.checked })} className="h-5 w-5 accent-[#0b7ab8]" />
            Ligar remarketing por e-mail
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelCls}>Máx. por cliente em 30 dias</label>
              <input type="number" min={1} max={30} value={s.emailRemarketing.maxPerCustomer30Days} onChange={(e) => set("emailRemarketing", { ...s.emailRemarketing, maxPerCustomer30Days: Number(e.target.value) })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Dias mínimos entre e-mails</label>
              <input type="number" min={0} max={90} value={s.emailRemarketing.minDaysBetween} onChange={(e) => set("emailRemarketing", { ...s.emailRemarketing, minDaysBetween: Number(e.target.value) })} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Lote por execução</label>
              <input type="number" min={1} max={200} value={s.emailRemarketing.batchSize} onChange={(e) => set("emailRemarketing", { ...s.emailRemarketing, batchSize: Number(e.target.value) })} className={inputCls} />
            </div>
          </div>
          <p className="text-xs text-[var(--dim)]">Variáveis nos modelos: {"{nome}"} {"{produto}"} {"{valor}"} {"{cupom}"} {"{codigo}"} {"{link}"}. A rotina confere a cada hora; desligado ou sem SMTP, nada é enviado.</p>
          {([
            ["pending", "Carrinho / pedido pendente"],
            ["welcome", "Boas-vindas do cadastro com cupom"],
            ["couponReminder", "Lembrete do cupom sem compra"],
            ["postPurchase", "Pós-compra e pedido de avaliação"],
            ["winback", "Recuperação de cliente antigo"],
          ] as const).map(([flowId, label]) => {
            const f = s.emailRemarketing.flows[flowId];
            const setFlow = (patch: Partial<typeof f>) => set("emailRemarketing", { ...s.emailRemarketing, flows: { ...s.emailRemarketing.flows, [flowId]: { ...f, ...patch } } });
            return (
              <details key={flowId} className="rounded-xl border border-[var(--border)] p-4">
                <summary className="cursor-pointer text-sm font-bold">{label}</summary>
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" checked={f.enabled} onChange={(e) => setFlow({ enabled: e.target.checked })} className="h-5 w-5 accent-[#0b7ab8]" /> Ligado
                    </label>
                    <label className="text-sm font-semibold">Esperar (horas)
                      <input type="number" min={0} max={8760} value={f.delayHours} onChange={(e) => setFlow({ delayHours: Number(e.target.value) })} className={`${inputCls} mt-1 w-32`} />
                    </label>
                  </div>
                  {(["Pt", "En", "Es"] as const).map((lng) => (
                    <div key={lng} className="space-y-2">
                      <label className={labelCls}>Assunto {lng === "Pt" ? "PT-BR" : lng === "En" ? "EN" : "ES"}</label>
                      <input value={f[`subject${lng}`]} onChange={(e) => setFlow({ [`subject${lng}`]: e.target.value } as Partial<typeof f>)} className={inputCls} />
                      <label className={labelCls}>Texto {lng === "Pt" ? "PT-BR" : lng === "En" ? "EN" : "ES"}</label>
                      <textarea rows={5} value={f[`body${lng}`]} onChange={(e) => setFlow({ [`body${lng}`]: e.target.value } as Partial<typeof f>)} className={inputCls} />
                    </div>
                  ))}
                  <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    <p className="font-bold">Prévia PT-BR: {f.subjectPt.replace("{codigo}", "VF123").replace("{cupom}", "VF15").replace("{nome}", "Cliente")}</p>
                    <p className="mt-1 whitespace-pre-line text-[var(--dim)]">{f.bodyPt.replaceAll("{nome}", "Cliente").replaceAll("{produto}", s.productTitle).replaceAll("{valor}", "R$ 129,90").replaceAll("{cupom}", "VF15").replaceAll("{codigo}", "VF123").replaceAll("{link}", "https://vf-shop-zmeb.onrender.com")}</p>
                  </div>
                </div>
              </details>
            );
          })}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Fluxo do e-mail de teste</label>
              <select value={remarketingFlow} onChange={(e) => setRemarketingFlow(e.target.value as typeof remarketingFlow)} className={inputCls}>
                <option value="pending">Pedido pendente</option>
                <option value="welcome">Boas-vindas</option>
                <option value="couponReminder">Lembrete do cupom</option>
                <option value="postPurchase">Pós-compra</option>
                <option value="winback">Cliente antigo</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Idioma do teste</label>
              <select value={remarketingLocale} onChange={(e) => setRemarketingLocale(e.target.value as typeof remarketingLocale)} className={inputCls}>
                <option value="pt">Português (Brasil)</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={remarketingTestMut.isPending} onClick={() => remarketingTestMut.mutate()} className="flex min-h-11 items-center rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60">Enviar teste para mim</button>
            <button type="button" disabled={remarketingRunMut.isPending} onClick={() => remarketingRunMut.mutate()} className="flex min-h-11 items-center rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60">Executar fluxos agora</button>
            <button type="button" disabled={remarketingReportMut.isPending} onClick={() => remarketingReportMut.mutate()} className="flex min-h-11 items-center rounded-full border border-[var(--accent)] px-5 text-sm font-bold text-[var(--accent)] disabled:opacity-60">Ver relatório</button>
          </div>
          <p className="text-xs text-[var(--dim)]">Salve as configurações antes de testar/executar. O teste vai só para o remetente configurado.</p>
          {remarketingMsg && <div role="status" className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700">{remarketingMsg}</div>}
          {remarketingReport && (
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              <p className="font-bold">Enviados: {remarketingReport.sent} · Erros: {remarketingReport.errors} · Descadastros: {remarketingReport.unsubscribes}</p>
              <p className="mt-1">Brasil (PT): {remarketingReport.byLocale.find((x) => x.locale === "pt")?.sent ?? 0} · Gringa EN: {remarketingReport.byLocale.find((x) => x.locale === "en")?.sent ?? 0} · Gringa ES: {remarketingReport.byLocale.find((x) => x.locale === "es")?.sent ?? 0}</p>
              <ul className="mt-2 space-y-1">
                {remarketingReport.byFlow.map((x) => <li key={x.flow}>{x.flow}: {x.sent} enviado(s), {x.errors} erro(s)</li>)}
              </ul>
              {remarketingReport.recent.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-[var(--dim)]">
                  {remarketingReport.recent.map((r, i) => <li key={i}>{new Date(r.createdAt).toLocaleString("pt-BR")} · {r.flow} · {r.locale} · {r.email} · {r.status}{r.error ? ` · ${r.error}` : ""}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      {msg && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>
      )}
      <button
        type="button"
        disabled={save.isPending || !pixelsValid}
        onClick={() => save.mutate()}
        className="font-display flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3.5 text-lg font-black uppercase text-white disabled:opacity-60"
      >
        <Save size={20} /> {save.isPending ? "Salvando…" : "Salvar configurações"}
      </button>
      {!pixelsValid && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {t("admin.pixelsInvalidSave")}
        </p>
      )}
    </div>
  );
}

function ReviewsManager({ pin }: { pin: string }) {
  const queryClient = useQueryClient();
  const store = useQuery({ queryKey: ["store"], queryFn: () => api.getStore({}) });
  const reviews = store.data?.reviews ?? [];
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [titleEs, setTitleEs] = useState("");
  const [bodyEs, setBodyEs] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [verified, setVerified] = useState(true);
  const [createdAt, setCreatedAt] = useState(dayStr(0));
  const [msg, setMsg] = useState("");

  const reset = () => {
    setEditingId(null);
    setName("");
    setRating(5);
    setTitle("");
    setBody("");
    setTitleEn("");
    setBodyEn("");
    setTitleEs("");
    setBodyEs("");
    setPhotoUrl("");
    setVideoUrl("");
    setVerified(true);
    setCreatedAt(dayStr(0));
  };

  const upsert = useMutation({
    mutationFn: async () =>
      editingId
        ? await api.upsertReview({ pin, id: editingId, name, rating, title, body, titleEn, bodyEn, titleEs, bodyEs, photoUrl, videoUrl, verified, createdAt })
        : await api.upsertReview({ pin, name, rating, title, body, titleEn, bodyEn, titleEs, bodyEs, photoUrl, videoUrl, verified, createdAt }),
    onSuccess: () => {
      setMsg("Avaliação salva.");
      reset();
      void queryClient.invalidateQueries({ queryKey: ["store"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar avaliação."),
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteReview({ pin, id }),
    onSuccess: () => {
      setMsg("Avaliação excluída.");
      void queryClient.invalidateQueries({ queryKey: ["store"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao excluir."),
  });

  return (
    <section className={sectionCls}>
      <h2 className={h2Cls}>Avaliações dos clientes</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="r-name" className={labelCls}>Nome do cliente</label>
          <input {...FIELDS.upsertReview.name} id="r-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="r-rating" className={labelCls}>Nota</label>
          <select id="r-rating" value={rating} onChange={(e) => setRating(Number(e.target.value))} className={inputCls}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>{n} estrela{n > 1 ? "s" : ""}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="r-date" className={labelCls}>Data da avaliação</label>
          <input id="r-date" type="date" value={createdAt} onChange={(e) => setCreatedAt(e.target.value)} className={inputCls} />
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor="r-title" className={labelCls}>Título (opcional)</label>
        <input {...FIELDS.upsertReview.title} id="r-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
      </div>
      <div className="mt-4">
        <label htmlFor="r-body" className={labelCls}>Texto da avaliação</label>
        <textarea {...FIELDS.upsertReview.body} id="r-body" value={body} onChange={(e) => setBody(e.target.value)} rows={3} className={inputCls} />
      </div>
      <div className="mt-4">
        <label htmlFor="r-title-en" className={labelCls}>Título em inglês (visitante da gringa vê este; original em português fica guardado)</label>
        <input id="r-title-en" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className={inputCls} />
      </div>
      <div className="mt-4">
        <label htmlFor="r-body-en" className={labelCls}>Texto em inglês (tradução da avaliação)</label>
        <textarea id="r-body-en" value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} rows={3} className={inputCls} />
      </div>
      <div className="mt-4">
        <label htmlFor="r-title-es" className={labelCls}>Título em espanhol (visitante em espanhol vê este; original em português fica guardado)</label>
        <input id="r-title-es" value={titleEs} onChange={(e) => setTitleEs(e.target.value)} className={inputCls} />
      </div>
      <div className="mt-4">
        <label htmlFor="r-body-es" className={labelCls}>Texto em espanhol (tradução da avaliação)</label>
        <textarea id="r-body-es" value={bodyEs} onChange={(e) => setBodyEs(e.target.value)} rows={3} className={inputCls} />
      </div>
      <div className="mt-4">
        <span className={labelCls}>Fotos da avaliação (opcional — envie da galeria ou cole o link; várias fotos do mesmo lugar ficam juntas nesta avaliação)</span>
        <ImageListEditor
          pin={pin}
          idPrefix="r-photos"
          values={photoList(photoUrl)}
          onChange={(next) => setPhotoUrl(next.join("|"))}
        />
        <label htmlFor="r-photo" className={`${labelCls} mt-3`}>Referências das fotos (edição manual, separadas por | )</label>
        <input {...FIELDS.upsertReview.photoUrl} id="r-photo" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="asset:review-10|asset:review-11 ou https://…" className={inputCls} />
      </div>
      <div className="mt-4">
        <label htmlFor="r-video" className={labelCls}>Vídeo da avaliação (opcional — aparece com botão de play e abre em tela cheia)</label>
        <VideoPicker pin={pin} value={videoUrl} onChange={setVideoUrl} idPrefix="r-video" />
        <input {...FIELDS.upsertReview.videoUrl} id="r-video" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="asset:review-video-1 ou https://…/video.mp4" className={`${inputCls} mt-2`} />
      </div>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
        <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
        Compra verificada <BadgeCheck size={16} className="text-emerald-600" />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!name.trim() || !body.trim() || upsert.isPending}
          onClick={() => upsert.mutate()}
          className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
        >
          <Check size={17} /> {editingId ? "Salvar alterações" : "Adicionar avaliação"}
        </button>
        {editingId && (
          <button type="button" onClick={reset} className="flex min-h-11 items-center rounded-full border-2 border-[var(--border)] px-5 font-display font-extrabold">
            Cancelar edição
          </button>
        )}
      </div>
      {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}

      <div className="mt-6 space-y-3 border-t border-[var(--border)] pt-4">
        {reviews.length === 0 && (
          <p className="text-sm text-[var(--dim)]">Nenhuma avaliação cadastrada ainda.</p>
        )}
        {reviews.map((r) => (
          <div key={r.id} className="flex items-start gap-3 rounded-xl border border-[var(--border)] p-3">
            {(photoList(r.photoUrl).length > 0 || reviewVideoOf(r.videoUrl)) && (
              <span className="flex shrink-0 gap-1">
                {(() => {
                  const vid = reviewVideoOf(r.videoUrl);
                  if (!vid) return null;
                  return vid.poster ? (
                    <img
                      src={vid.poster}
                      alt={`Vídeo da avaliação de ${r.name}`}
                      className="h-14 w-14 rounded-lg object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-black text-[10px] font-bold text-white">
                      VÍDEO
                    </span>
                  );
                })()}
                {photoList(r.photoUrl).map((p, pi) => (
                  <img
                    key={pi}
                    src={resolveMedia(p)}
                    alt={`Foto ${pi + 1} da avaliação de ${r.name}`}
                    className="h-14 w-14 rounded-lg object-cover"
                    loading="lazy"
                  />
                ))}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {r.name} <Stars value={r.rating} size={13} />
                {r.verified && <span className="text-xs font-bold text-emerald-600">verificada</span>}
              </p>
              {r.title && <p className="text-sm font-bold">{r.title}</p>}
              <p className="line-clamp-2 text-sm text-[var(--dim)]">{r.body}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingId(r.id);
                setName(r.name);
                setRating(r.rating);
                setTitle(r.title);
                setBody(r.body);
                setTitleEn(r.titleEn ?? "");
                setBodyEn(r.bodyEn ?? "");
                setTitleEs(r.titleEs ?? "");
                setBodyEs(r.bodyEs ?? "");
                setPhotoUrl(r.photoUrl);
                setVideoUrl(r.videoUrl);
                setVerified(r.verified);
                setCreatedAt(r.createdAt.slice(0, 10));
              }}
              className="min-h-10 shrink-0 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
            >
              Editar
            </button>
            <button
              type="button"
              aria-label={`Excluir avaliação de ${r.name}`}
              onClick={() => del.mutate(r.id)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function dayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Notificações push de vendas neste aparelho (aplicativo instalável).
 *  Ligadas por padrão: depois da primeira permissão do Android, a
 *  inscrição é refeita e regravada sozinha a cada abertura do Admin
 *  e a cada atualização da loja, sem ativar de novo. Só desliga se o
 *  Flavio tocar em Desativar — e essa escolha fica salva no aparelho.
 *  O servidor avisa a cada pedido criado e pagamento confirmado. */
function PushNotificationsPanel({ pin }: { pin: string }) {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [thisDevice, setThisDevice] = useState<boolean | null>(null);
  const [deviceEndpoint, setDeviceEndpoint] = useState("");
  const [pref, setPref] = useState(() => pushPreference("admin"));
  const status = useQuery({
    queryKey: ["admin-push-status", pin, deviceEndpoint],
    queryFn: () => api.getPushStatus({ pin, endpoint: deviceEndpoint }),
  });
  // Automático: preferência ligada (padrão) + permissão já concedida
  // = reinscreve e regrava no servidor sem nenhum toque, com novas
  // tentativas se a loja estiver acordando. Também confere de novo ao
  // voltar para a tela ou recuperar a rede — antes, uma falha na
  // abertura fazia o painel dizer "não está recebendo" e o Flavio
  // tinha que reativar toda vez. Erro temporário não marca desligado.
  const repair = async (): Promise<boolean> => {
    if (pushPreference("admin") === "off") {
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
      scope: "admin",
      getPublicKey: async () =>
        (await api.getPushStatus({ pin, endpoint: "" })).publicKey,
      save: async (saved) => {
        await api.subscribePush({
          pin,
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
    queryClient.invalidateQueries({ queryKey: ["admin-push-status", pin] });
    return true;
  };
  useEffect(() => {
    let alive = true;
    void repair().then((ok) => {
      // Só afirma "não recebendo" sem permissão/preferência; falha de
      // rede mantém "conferindo" e as conferências abaixo recuperam.
      if (alive && !ok && notificationPermission() !== "granted") {
        setThisDevice((v) => v ?? false);
      }
    });
    const recheck = () => {
      if (document.visibilityState === "visible") void repair();
    };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    window.addEventListener("online", recheck);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("online", recheck);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);
  useEffect(() => {
    if (status.data && deviceEndpoint) setThisDevice(status.data.registered);
  }, [status.data, deviceEndpoint]);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["admin-push-status", pin] });

  const activate = async () => {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      const { publicKey } = status.data ?? (await api.getPushStatus({ pin, endpoint: deviceEndpoint }));
      const sub = await subscribeToPush(publicKey);
      await api.subscribePush({
        pin,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        userAgent: navigator.userAgent,
      });
      setPushPreference("admin", "on");
      setPref("on");
      setDeviceEndpoint(sub.endpoint);
      setThisDevice(true);
      setMsg("Notificações de vendas ativadas neste aparelho. Daqui para frente ficam automáticas, mesmo quando a loja atualizar. Manda um teste para conferir.");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ativar neste aparelho.");
    } finally {
      setBusy(false);
    }
  };
  const deactivate = async () => {
    setBusy(true);
    setMsg("");
    setError("");
    // A escolha de desligar fica salva antes de tudo: atualização da
    // loja nunca religa sozinha o que ele desativou.
    setPushPreference("admin", "off");
    setPref("off");
    try {
      // Só remove do servidor: cancelar a inscrição do navegador
      // derrubaria também o outro painel (Admin/afiliado) neste
      // aparelho. A preferência "off" impede o auto-reparo de religar.
      const endpoint = (await currentPushSubscription().catch(() => null))?.endpoint;
      if (endpoint) await api.unsubscribePush({ pin, endpoint });
      setDeviceEndpoint("");
      setThisDevice(false);
      setMsg("Notificações desativadas neste aparelho. Elas só voltam se você tocar em ativar de novo.");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível desativar.");
    } finally {
      setBusy(false);
    }
  };
  const hearSound = async () => {
    setError("");
    const heard = await playCashRegisterSound({ force: true });
    setMsg(
      heard
        ? "Som da caixa tocado neste aparelho. Se não ouviu, aumente o volume de mídia e tire o Não perturbar."
        : "O navegador bloqueou o som. Toque de novo neste botão com o aplicativo aberto e o volume de mídia alto.",
    );
  };
  const test = async () => {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      // Toca direto no toque do botão, antes da ida e volta do push:
      // fora do gesto do usuário o Android pode manter o áudio mudo.
      const heard = await playCashRegisterSound({ force: true, suppressPushMs: 10000 });
      await repair().catch(() => false);
      const r = await api.sendTestPush({ pin });
      setMsg(
        r.sent > 0
          ? `Teste enviado para ${r.sent} aparelho(s). ${heard ? "Som da caixa tocado neste aparelho." : "Notificação enviada, mas o som foi bloqueado neste aparelho: toque em Ouvir som da caixa."}`
          : r.failed > 0
            ? "O envio foi recusado para os aparelhos inscritos. A inscrição deste aparelho já foi refeita; mande outro teste."
            : "Nenhum aparelho recebeu. Ative as notificações neste aparelho primeiro.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao enviar o teste.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={sectionCls}>
      <h2 className={`${h2Cls} flex items-center gap-2`}>
        <BellRing size={20} className="text-[var(--accent)]" /> Notificações de vendas
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Receba um aviso no celular a cada pedido criado e a cada pagamento
        confirmado, com valor total. Depois da primeira permissão, fica
        automático: atualização da loja não pede ativar de novo, e só
        desliga se você tocar em Desativar aqui. No pedido pago, com o
        aplicativo aberto e o som liberado por um toque na tela, toca a
        caixa registradora. Com o aplicativo fechado, o Android usa o som
        padrão da notificação. A notificação fica fixa na tela até você
        tocar nela ou dispensar; tocando, abre o Admin.
      </p>
      {isIOS() && !isStandaloneApp() && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          No iPhone, primeiro instale a VF Shop na tela de início (no rodapé da
          loja: Instalar aplicativo, ou Compartilhar &gt; Adicionar à Tela de
          Início) e abra pelo ícone. Só assim o iPhone libera as notificações.
        </p>
      )}
      {!pushSupported() && (
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          Este navegador não suporta notificações. Abra a VF Shop no Chrome
          (Android) ou pelo ícone instalado na tela de início (iPhone).
        </p>
      )}
      <p className="mt-3 text-sm text-[var(--dim)]">
        {thisDevice
          ? "Este aparelho está recebendo os avisos de venda, de forma automática."
          : pref === "off"
            ? "Você desativou os avisos neste aparelho. Eles só voltam se você tocar em ativar."
            : notificationPermission() === "denied"
              ? "A permissão de notificação está negada neste aparelho. Libere as notificações da VF Shop nas configurações do Android e toque em ativar."
              : "Este aparelho ainda não está recebendo os avisos de venda. Toque em ativar uma vez para dar a permissão; depois fica automático."}
        {status.data
          ? ` Aparelhos inscritos: ${status.data.subscriptions}.`
          : ""}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {!thisDevice ? (
          <button
            type="button"
            onClick={activate}
            disabled={busy}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-extrabold text-white disabled:opacity-60"
          >
            <Bell size={17} /> Ativar notificações de vendas neste aparelho
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={test}
              disabled={busy}
              className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-extrabold text-white disabled:opacity-60"
            >
              <BellRing size={17} /> Enviar notificação de teste
            </button>
            <button type="button" onClick={hearSound} disabled={busy}
              className="flex min-h-11 items-center gap-2 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)] disabled:opacity-60">
              <BellRing size={17} /> Ouvir som da caixa
            </button>
            <button
              type="button"
              onClick={deactivate}
              disabled={busy}
              className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--space-surface-alt)] px-5 text-sm font-extrabold text-[var(--dim)] disabled:opacity-60"
            >
              <BellOff size={17} /> Desativar neste aparelho
            </button>
          </>
        )}
      </div>
      {msg && (
        <p className="mt-3 rounded-xl bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-700">
          {msg}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}

type AdminTab = "dashboard" | "cadastros" | "whatsapp" | "assistant" | "pages" | "orders" | "affiliates" | "imports" | "settings" | "reviews";

const STATUS_LABELS: Record<string, string> = {
  pendente: "Pendente — sem pagamento aprovado",
  pendente_sem_pagamento: "Pendente — sem pagamento aprovado (fora da receita)",
  aguardando_pagamento: "Aguardando pagamento",
  confirmado: "Confirmado (pagamento aprovado)",
  confirmado_sem_pagamento: "Confirmado antigo/teste — sem pagamento aprovado (fora da receita)",
  preparacao: "Em preparação (pagamento aprovado)",
  preparacao_sem_pagamento: "Em preparação — sem pagamento aprovado (fora da receita)",
  enviado: "Enviado (pagamento aprovado)",
  enviado_sem_pagamento: "Enviado — sem pagamento aprovado (fora da receita)",
  entregue: "Entregue (pagamento aprovado)",
  entregue_sem_pagamento: "Entregue — sem pagamento aprovado (fora da receita)",
  cancelado: "Cancelado",
};

/** Mesmo critério do servidor/card do topo: pagamento manda no nome.
 * Aguardando é só paymentStatus aguardando; status de atendimento
 * sem pagamento aprovado nunca aparece como venda/receita. */
function orderStatusKey(o: { status: string; paymentStatus: string }): string {
  if (o.paymentStatus === "aguardando") return "aguardando_pagamento";
  if (o.paymentStatus !== "aprovado")
    return o.status === "cancelado" ? "cancelado" : `${o.status || "pendente"}_sem_pagamento`;
  return o.status === "pendente" || !o.status ? "confirmado" : o.status;
}
const PAY_LABELS: Record<string, string> = {
  pix: "Pix",
  cartao: "Cartão de crédito",
  boleto: "Boleto",
  paypal: "PayPal",
};

/** Painel de controle do Admin: todas as métricas reais da loja num
 *  lugar só (pedidos, receita confirmada, status, pagamento, cupons,
 *  produtos, categorias, afiliados, leads, cliques, notificações),
 *  atalhos para cada área e avisos do que falta configurar. Só número
 *  real do banco — sem venda, mostra zero. */

function PendingReviewsPanel({ pin }: { pin: string }) {
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ["pending-reviews", pin], queryFn: () => api.listPendingProductReviews({ pin }) });
  const mod = useMutation({
    mutationFn: (v: { id: string; approve: boolean }) => api.moderateProductReview({ pin, id: v.id, approve: v.approve }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pending-reviews", pin] }),
  });
  const reviews = q.data?.reviews ?? [];
  return (
    <section className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
      <h2 className="font-display text-xl font-black">Avaliações aguardando moderação ({reviews.length})</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">Avaliação de cliente só aparece na página do produto depois que você aprovar aqui.</p>
      {reviews.length === 0 ? <p className="mt-3 text-sm text-[var(--dim)]">Nenhuma avaliação pendente.</p> : (
        <ul className="mt-4 space-y-3">
          {reviews.map(r => (
            <li key={r.id} className="rounded-2xl border border-[var(--border)] p-4">
              <p className="font-bold">{r.name} · {"★".repeat(r.rating)} · {r.date}</p>
              <p className="text-sm text-[var(--dim)]">{r.productTitle}</p>
              <p className="mt-2 whitespace-pre-wrap">{r.body}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={mod.isPending} onClick={() => mod.mutate({ id: r.id, approve: true })} className="min-h-11 flex-1 rounded-full bg-emerald-600 font-bold text-white disabled:opacity-50">Aprovar e publicar</button>
                <button type="button" disabled={mod.isPending} onClick={() => mod.mutate({ id: r.id, approve: false })} className="min-h-11 flex-1 rounded-full border-2 border-red-300 font-bold text-red-700 disabled:opacity-50">Recusar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SignupsPanel({ pin }: { pin: string }) {
  const dash = useQuery({
    queryKey: ["admin-signups", pin],
    queryFn: () => api.getDashboard({ pin, from: "", to: "" }),
    refetchInterval: 30_000,
  });
  const m = dash.data?.metrics;
  return (
    <section className={sectionCls}>
      <h2 className={`${h2Cls} flex items-center gap-2`}>
        <Users size={20} className="text-[var(--accent)]" /> Cadastros de clientes
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Quem se cadastrou e pegou o cupom antes do checkout, mesmo sem comprar. Mostrando todos os cadastros, do mais recente para o mais antigo. Só chame no WhatsApp/e-mail para oferta quem marcou consentimento de contato.
      </p>
      {dash.isPending && <p className="py-6 text-center text-[var(--dim)]">Carregando cadastros…</p>}
      {dash.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          Não foi possível carregar os cadastros agora. Tente de novo em instantes.
        </p>
      )}
      {m && m.signupSessions.length === 0 && (
        <p className="mt-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">
          Nenhum cadastro ainda. Assim que alguém se cadastrar no popup de cupom, nome, contato, cupom, origem e horário aparecem aqui.
        </p>
      )}
      {m && m.signupSessions.length > 0 && (
        <>
          <p className="mt-3 text-sm font-bold">{m.leadsTotal} cadastro(s) no total</p>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {m.signupSessions.map((l) => (
              <li key={l.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-black">{l.name}</span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">Cupom {l.couponCode}</span>
                  <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-bold">{l.hasPaidOrder ? "Já comprou" : l.hasOrder ? "Gerou pedido" : "Ainda não comprou"}</span>
                  <span className="ml-auto text-xs text-[var(--dim)]">{fmtDateTime(l.updatedAt)}</span>
                </div>
                <p className="mt-1 break-all text-sm font-semibold">{l.email}{l.whatsapp ? ` · WhatsApp ${l.whatsapp}` : ""}</p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  Origem: {l.sourceLabel}{l.sourceDetail ? ` · ${l.sourceDetail}` : ""}
                  {l.landingPage ? ` · Entrou em ${l.landingPage}` : ""}
                  {" · "}{l.market === "intl" ? "Fora do Brasil" : "Brasil"}
                  {" · "}{l.contactConsent ? "Consentiu contato" : "Sem consentimento de contato"}
                </p>
              </li>
            ))}
          </ul>
          {m.leadsTotal > m.signupSessions.length && (
            <p className="mt-2 text-xs text-[var(--dim)]">Mostrando os {m.signupSessions.length} cadastros mais recentes de {m.leadsTotal} no total.</p>
          )}
        </>
      )}
    </section>
  );
}

function DashboardPanel({ pin, onNavigate }: { pin: string; onNavigate: (tab: AdminTab) => void }) {
  const { locale } = useLocale();
  const [preset, setPreset] = useState<"hoje" | "ontem" | "7d" | "30d" | "mes" | "tudo" | "custom">("30d");
  const [funnelSource, setFunnelSource] = useState("anuncio");
  const [customFrom, setCustomFrom] = useState(dayStr(6));
  const [customTo, setCustomTo] = useState(dayStr(0));
  const monthStart = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; })();
  const range =
    preset === "hoje" ? { from: dayStr(0), to: dayStr(0) }
    : preset === "ontem" ? { from: dayStr(1), to: dayStr(1) }
    : preset === "7d" ? { from: dayStr(6), to: dayStr(0) }
    : preset === "30d" ? { from: dayStr(29), to: dayStr(0) }
    : preset === "mes" ? { from: monthStart, to: dayStr(0) }
    : preset === "custom" ? { from: customFrom, to: customTo }
    : { from: "", to: "" };
  const dash = useQuery({
    queryKey: ["admin-dashboard", pin, range.from, range.to],
    queryFn: () => api.getDashboard({ pin, from: range.from, to: range.to }),
    refetchInterval: 30_000,
  });
  const m = dash.data?.metrics;
  const presets = [
    { id: "hoje", label: "Hoje" },
    { id: "ontem", label: "Ontem" },
    { id: "7d", label: "7 dias" },
    { id: "30d", label: "30 dias" },
    { id: "mes", label: "Este mês" },
    { id: "tudo", label: "Tudo" },
    { id: "custom", label: "Personalizado" },
  ] as const;
  const maxDay = Math.max(1, ...(dash.data?.days.map((d) => d.revenueCents) ?? [1]));
  const warnings: Array<{ text: string; tab: AdminTab; action: string }> = [];
  if (m) {
    if (!m.config.mpConfigured) warnings.push({ text: "Mercado Pago sem Access Token salvo: o checkout não gera cobrança real no Brasil.", tab: "settings", action: "Configurar pagamentos" });
    else if (m.config.mpTokenKind === "test") warnings.push({ text: "O token do Mercado Pago salvo é de TESTE: troque pelo Access Token de produção para cobrar de verdade.", tab: "settings", action: "Configurar pagamentos" });
    else if (m.config.mpTokenKind === "public_key") warnings.push({ text: "O campo do Mercado Pago parece ter a Public Key no lugar do Access Token: confira em Configurações.", tab: "settings", action: "Configurar pagamentos" });
    if (!m.config.paypalConfigured) warnings.push({ text: "PayPal sem chaves de produção: a venda para fora do Brasil ainda não cobra em dólar.", tab: "settings", action: "Configurar pagamentos" });
    if (!m.config.emailEnabled) warnings.push({ text: "E-mail automático de pedidos desligado: o cliente não recebe as instruções de pagamento por e-mail.", tab: "settings", action: "Configurar e-mail" });
    if (m.pushDevices === 0) warnings.push({ text: "Nenhum aparelho com notificação de vendas ativa: ative na aba Pedidos para ser avisado a cada venda.", tab: "orders", action: "Ativar notificações" });
    if (m.affiliatesPending > 0) warnings.push({ text: `${m.affiliatesPending} afiliado(s) aguardando aprovação.`, tab: "affiliates", action: "Ver afiliados" });
    if (m.pendingOrders > 0) warnings.push({ text: `${m.pendingOrders} pedido(s) aguardando pagamento no período (${fmtBRL(m.pendingRevenueCents)}). Vale chamar no WhatsApp com a mensagem pronta de recuperação.`, tab: "whatsapp", action: "Mensagens prontas" });
  }
  const shortcuts: Array<{ label: string; tab?: AdminTab; hash?: string }> = [
    { label: "Cadastros de clientes", tab: "cadastros" },
    { label: "Páginas editáveis", tab: "pages" },
    { label: "Importar produto", tab: "imports" },
    { label: "Pedidos", tab: "orders" },
    { label: "Afiliados", tab: "affiliates" },
    { label: "WhatsApp / Atendimento", tab: "whatsapp" },
    { label: "Ofertas, cupons e categorias", tab: "settings" },
    { label: "Pagamentos e e-mail", tab: "settings" },
    { label: "Avaliações", tab: "reviews" },
    { label: "Assistente da loja", tab: "assistant" },
    { label: "Abrir a loja", hash: "#/" },
    { label: "Vitrine de afiliados", hash: "#/vitrine" },
  ];
  return (
    <div className="space-y-4">
      <PendingReviewsPanel pin={pin} />
      <section className={sectionCls}>
        <h2 className={`${h2Cls} flex items-center gap-2`}>
          <BarChart3 size={20} className="text-[var(--accent)]" /> Dashboard da VF Shop
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Todas as métricas da loja num lugar só, com número real do banco. Receita confirmada é só pagamento aprovado; pedido aguardando pagamento aparece separado.
        </p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Período das métricas">
          {presets.map((p) => (
            <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => setPreset(p.id)}
              className={`min-h-10 rounded-full border-2 px-3.5 font-display text-sm font-bold ${preset === p.id ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-[var(--dim)]"}`}>
              {p.label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="dash-from" className={labelCls}>De</label>
              <input id="dash-from" type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="dash-to" className={labelCls}>Até</label>
              <input id="dash-to" type="date" value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} className={inputCls} />
            </div>
          </div>
        )}
        {dash.isPending && <p className="py-6 text-center text-[var(--dim)]">Carregando métricas…</p>}
        {dash.isError && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            Não foi possível carregar as métricas.
          </p>
        )}
        {m && (
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { icon: Wallet, label: "Receita confirmada", value: fmtBRL(m.confirmedRevenueCents) },
              { icon: PackageCheck, label: "Vendas confirmadas", value: String(m.confirmedOrders) },
              { icon: PackagePlus, label: "Itens vendidos", value: String(m.confirmedItems) },
              { icon: BarChart3, label: "Ticket médio", value: fmtBRL(m.confirmedTicketCents) },
              { icon: Wallet, label: "Aguardando pagamento", value: `${m.pendingOrders} ${m.pendingOrders === 1 ? "pedido" : "pedidos"}`, subvalue: fmtBRL(m.pendingRevenueCents) },
              { icon: BadgePercent, label: "Desconto em cupons", value: fmtBRL(m.couponDiscountCents) },
              { icon: Users, label: "Leads do cadastro (período / total)", value: `${m.leadsPeriod} / ${m.leadsTotal}` },
              { icon: BellRing, label: "Aparelhos com notificação de vendas", value: String(m.pushDevices) },
              { icon: PiggyBank, label: "Comissão de afiliado a pagar", value: fmtBRL(m.commissionPendingCents) },
              { icon: PiggyBank, label: "Comissão já paga", value: fmtBRL(m.commissionPaidCents) },
              { icon: MousePointerClick, label: "Cliques em links de afiliado", value: String(m.affiliateClicks) },
              { icon: PackageCheck, label: "Produtos publicados / afiliados", value: `${m.productsPublished} / ${m.affiliatesTotal}` },
              { icon: PackagePlus, label: "Pedidos no período (todos)", value: String(m.ordersTotal) },
              { icon: Users, label: "Sessões / visitas na loja", value: String(m.sessions), subvalue: m.sessions ? `Conversão ${String(m.conversionPercent).replace(".", ",")}%` : "Contando a partir de agora" },
            ].map((c) => (
              <div key={c.label} className="rounded-xl bg-[var(--space-surface-alt)] p-4 text-center">
                <c.icon size={22} className="mx-auto text-[var(--accent)]" />
                <p className="font-display mt-1.5 text-lg font-black leading-tight">{c.value}</p>
                {"subvalue" in c && c.subvalue && <p className="font-display mt-1 text-base font-black leading-tight text-[var(--accent)]">{c.subvalue}</p>}
                <p className="mt-1 text-xs font-semibold leading-snug text-[var(--dim)]">{c.label}</p>
              </div>
            ))}
          </div>
        )}
        {m && m.confirmedOrders === 0 && (
          <p className="mt-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">
            Nenhuma venda confirmada neste período ainda. Assim que um pagamento for aprovado, a receita aparece aqui automaticamente.
          </p>
        )}
      </section>

      {m && (
        <section className={sectionCls}>
          <h2 className={h2Cls}>Resumo rápido</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {m.summary.map((x) => (
              <div key={x.label} className="rounded-xl bg-[var(--space-surface-alt)] p-3 text-center">
                <p className="text-xs font-bold text-[var(--dim)]">{x.label}</p>
                <p className="font-display mt-1 text-base font-black leading-tight sm:text-lg">{fmtBRL(x.revenueCents)}</p>
                <p className="mt-1 text-xs text-[var(--dim)]">{x.confirmedCount} venda(s) paga(s) · {x.ordersCount} pedido(s)</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">Receita só de pagamento aprovado. Sessões e conversão começaram a contar nesta versão; pedido antigo sem UTM aparece como sem origem registrada.</p>
        </section>
      )}

      {m && (
        <section className={sectionCls}>
          <h2 className={h2Cls}>Funil / Meta Pixel na loja</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">Separado por origem, no período escolhido acima. <strong>Somente anúncio</strong> é quem veio com UTM ou fbclid. Orgânico/direto, Admin/teste e eventos antigos sem origem ficam fora desse número. <strong>Purchase</strong> é registrado pelo servidor quando o pagamento é aprovado, mesmo se a cliente não voltar para a loja. O checkout pode abrir direto pelo Comprar Agora ou por link, sem passar pela sacola, por isso InitiateCheckout pode ficar maior que AddToCart.</p>
          {(() => {
            const groups = m.funnelSources?.length ? m.funnelSources : [{ sourceType: "anuncio", label: "Somente anúncio", detail: "", funnel: m.funnel, funnelProducts: m.funnelProducts, campaigns: [] }];
            const selected = groups.find((g) => g.sourceType === funnelSource) ?? groups[0]!;
            return (
              <>
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Origem do funil">
                  {groups.map((g) => (
                    <button key={g.sourceType} type="button" aria-pressed={selected.sourceType === g.sourceType} onClick={() => setFunnelSource(g.sourceType)}
                      className={`min-h-11 rounded-full border-2 px-3.5 font-display text-sm font-bold ${selected.sourceType === g.sourceType ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-[var(--dim)]"}`}>
                      {g.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm font-semibold">{selected.detail}</p>
                {selected.campaigns.length > 0 && (
                  <p className="mt-1 text-xs text-[var(--dim)]">Origem registrada: {selected.campaigns.map((c) => `${c.label} (${c.count})`).join(" · ")}</p>
                )}
                <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {selected.funnel.map((x) => (
                    <div key={x.event} className="rounded-xl bg-[var(--space-surface-alt)] p-4 text-center">
                      <p className="font-display text-2xl font-black">{x.count}</p>
                      <p className="mt-1 text-xs font-bold text-[var(--dim)]">{x.label}</p>
                      {x.valueCents > 0 && <p className="mt-1 text-xs font-semibold">{fmtBRL(x.valueCents)}</p>}
                    </div>
                  ))}
                </div>
                <h3 className="font-display mt-5 font-extrabold">Funil por produto — {selected.label}</h3>
                {selected.funnelProducts.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhum produto com evento nesta origem e neste período ainda.</p> : (
                  <ul className="mt-2 divide-y divide-[var(--border)]">
                    {selected.funnelProducts.map((x) => (
                      <li key={x.contentId} className="py-2.5">
                        <p className="font-semibold">{x.contentName}</p>
                        <p className="mt-0.5 text-xs text-[var(--dim)]">Visto {x.viewContent} · Sacola/Comprar {x.addToCart} · Checkout {x.initiateCheckout} · Compra {x.purchase}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            );
          })()}
        </section>
      )}

      {m && (
        <section className={sectionCls}>
          <h2 className={h2Cls}>Cadastros e cupons antes do checkout</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Quem se cadastrou no pré-cadastro e pegou o cupom, mesmo sem comprar. Dados só aqui no Admin, atrás do PIN. Só chame no WhatsApp/e-mail para oferta quem marcou consentimento de contato.
          </p>
          {m.signupSessions.length === 0 ? (
            <p className="mt-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">Nenhum cadastro com cupom neste período ainda. Assim que alguém se cadastrar, nome, contato, cupom, origem e horário aparecem aqui antes do checkout.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {m.signupSessions.map((l) => (
                <li key={l.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display font-black">{l.name}</span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">Cupom {l.couponCode}</span>
                    <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-bold">{l.hasPaidOrder ? "Já comprou" : l.hasOrder ? "Gerou pedido" : "Ainda não comprou"}</span>
                    <span className="ml-auto text-xs text-[var(--dim)]">{fmtDateTime(l.updatedAt)}</span>
                  </div>
                  <p className="mt-1 break-all text-sm font-semibold">{l.email}{l.whatsapp ? ` · WhatsApp ${l.whatsapp}` : ""}</p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    Origem: {l.sourceLabel}{l.sourceDetail ? ` · ${l.sourceDetail}` : ""}
                    {l.landingPage ? ` · Entrou em ${l.landingPage}` : ""}
                    {" · "}{l.market === "intl" ? "Fora do Brasil" : "Brasil"}
                    {" · "}{l.contactConsent ? "Consentiu contato" : "Sem consentimento de contato"}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {m.leadsPeriod > m.signupSessions.length && (
            <p className="mt-2 text-xs text-[var(--dim)]">Mostrando os {m.signupSessions.length} cadastros mais recentes de {m.leadsPeriod} no período.</p>
          )}
        </section>
      )}

      {m && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={sectionCls}>
            <h2 className={h2Cls}>De onde estão saindo os pedidos</h2>
            {m.sources.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhum pedido no período.</p> : (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {m.sources.map((x) => (
                  <li key={`${x.label}-${x.detail}`} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-semibold">{x.label}</span>
                      <span className="shrink-0 font-display font-black">{x.ordersCount} pedido(s)</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--dim)]">{x.detail ? `${x.detail} · ` : ""}{x.confirmedCount} pago(s) · {fmtBRL(x.revenueCents)}</p>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="font-display mt-5 font-extrabold">Sessões por origem</h3>
            {m.visitSources.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma sessão contada ainda nesta versão.</p> : (
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {m.visitSources.map((x) => (
                  <li key={x.label} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0 truncate font-semibold">{x.label}</span>
                    <span className="shrink-0 font-display font-black">{x.sessions}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={sectionCls}>
            <h2 className={h2Cls}>Pedidos por cidade/estado</h2>
            {m.cities.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhum pedido no período.</p> : (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {m.cities.map((x) => (
                  <li key={x.label} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0 truncate font-semibold">{x.label}</span>
                    <span className="shrink-0 text-sm text-[var(--dim)]">{x.confirmedCount} pago(s)</span>
                    <span className="shrink-0 font-display font-black">{x.ordersCount}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {dash.data && dash.data.orders.length > 0 && (
        <section className={sectionCls}>
          <h2 className={h2Cls}>Pedidos recentes</h2>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {dash.data.orders.slice(0, 10).map((o) => (
              <li key={o.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-black">{o.code}</span>
                  <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-bold">{STATUS_LABELS[orderStatusKey(o)] ?? orderStatusKey(o)}</span>
                  <span className="text-xs text-[var(--dim)]">{fmtDateTime(o.createdAt)}</span>
                  <span className="ml-auto font-display font-black">{fmtBRL(o.totalCents)}</span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold">{o.productTitle} × {o.quantity}</p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  {o.city}/{o.uf} · {PAY_LABELS[o.paymentMethod] ?? o.paymentMethod} · {o.paymentStatus === "aprovado" ? "Pago" : o.paymentStatus === "aguardando" ? "Aguardando pagamento" : "Sem pagamento aprovado"}
                  {" · "}{o.affiliateCode ? `Afiliado ${o.affiliateCode}` : o.utmSource || o.utmCampaign ? [o.utmSource, o.utmMedium, o.utmCampaign].filter(Boolean).join(" · ") : o.referrer ? o.referrer : "Sem origem registrada"}
                </p>
                {paymentErrorOf(o.paymentInfo) && (
                  <p className="mt-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-800">
                    Erro do gateway: {paymentErrorOf(o.paymentInfo)}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => onNavigate("orders")} className="mt-3 min-h-11 rounded-full bg-[var(--accent)] px-5 font-display text-sm font-extrabold text-white">Ver todos os pedidos</button>
        </section>
      )}

      {warnings.length > 0 && (
        <section className={sectionCls}>
          <h2 className={h2Cls}>Precisa da sua atenção</h2>
          <ul className="mt-3 space-y-2">
            {warnings.map((w) => (
              <li key={w.text} className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
                <span className="min-w-0 flex-1">{w.text}</span>
                <button type="button" onClick={() => onNavigate(w.tab)} className="min-h-10 shrink-0 rounded-full bg-amber-600 px-4 font-display text-sm font-extrabold text-white">
                  {w.action}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={sectionCls}>
        <h2 className={h2Cls}>Controle rápido</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {shortcuts.map((s) => (
            <button key={s.label} type="button"
              onClick={() => (s.hash ? go(s.hash) : s.tab && onNavigate(s.tab))}
              className="min-h-11 rounded-full bg-[var(--space-surface-alt)] px-4 font-display text-sm font-extrabold text-[var(--accent)]">
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {dash.data && (
        <section className={sectionCls}>
          <h2 className={`${h2Cls} flex items-center gap-2`}>
            <CalendarDays size={20} className="text-[var(--accent)]" /> Receita confirmada por dia
          </h2>
          {dash.data.days.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--dim)]">Sem venda confirmada neste período.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {[...dash.data.days].reverse().map((d) => (
                <li key={d.date} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-sm font-semibold">
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR", { day: "2-digit", month: "2-digit" })}
                  </span>
                  <span className="h-5 min-w-1 rounded bg-[var(--accent)]" style={{ width: `${Math.max(2, Math.round((d.revenueCents / maxDay) * 55))}%` }} />
                  <span className="text-sm text-[var(--dim)]">{d.ordersCount} venda(s)</span>
                  <span className="font-display font-black">{fmtBRL(d.revenueCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {m && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={sectionCls}>
            <h2 className={h2Cls}>Pedidos por status</h2>
            <p className="mt-1 text-xs text-[var(--dim)]">“Aguardando pagamento” aqui é o mesmo total e valor do card do topo. Pedido antigo/teste sem pagamento aprovado fica separado e fora da receita — não é venda.</p>
            {m.statusCounts.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhum pedido no período.</p> : (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {m.statusCounts.map((s) => (
                  <li key={s.status} className="flex items-center justify-between py-2.5">
                    <span className="font-semibold">{STATUS_LABELS[s.status] ?? s.status}</span>
                    <span className="text-sm text-[var(--dim)]">{fmtBRL(s.valueCents)}</span>
                    <span className="font-display font-black">{s.count}</span>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="font-display mt-5 font-extrabold">Receita por forma de pagamento</h3>
            {m.paymentMethods.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Sem pagamento confirmado no período.</p> : (
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {m.paymentMethods.map((p) => (
                  <li key={p.method} className="flex items-center justify-between py-2.5">
                    <span className="font-semibold">{PAY_LABELS[p.method] ?? p.method} <span className="text-sm font-normal text-[var(--dim)]">({p.count})</span></span>
                    <span className="font-display font-black">{fmtBRL(p.revenueCents)}</span>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="font-display mt-5 font-extrabold">Cupons usados</h3>
            {m.coupons.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhum cupom usado no período.</p> : (
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {m.coupons.map((c) => (
                  <li key={c.code} className="flex items-center justify-between py-2.5">
                    <span translate="no" className="notranslate font-semibold">{c.code} <span className="text-sm font-normal text-[var(--dim)]">({c.count}x)</span></span>
                    <span className="font-display font-black">−{fmtBRL(c.discountCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={sectionCls}>
            <h2 className={h2Cls}>Produtos mais vendidos</h2>
            {m.topProducts.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Sem venda confirmada no período.</p> : (
              <ol className="mt-3 divide-y divide-[var(--border)]">
                {m.topProducts.map((p, i) => (
                  <li key={p.slug} className="flex items-center gap-2 py-2.5">
                    <span className="font-display w-6 shrink-0 font-black text-[var(--accent)]">{i + 1}º</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{p.title}</span>
                    <span className="shrink-0 text-sm text-[var(--dim)]">{p.quantity} un.</span>
                    <span className="shrink-0 font-display font-black">{fmtBRL(p.revenueCents)}</span>
                  </li>
                ))}
              </ol>
            )}
            <h3 className="font-display mt-5 font-extrabold">Produtos mais clicados</h3>
            <p className="mt-1 text-xs text-[var(--dim)]">Contagem simples de aberturas da página do produto, uma por visita. Começou agora, então cresce daqui para frente.</p>
            {m.topClicked.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Nenhum clique contado ainda.</p> : (
              <ol className="mt-2 divide-y divide-[var(--border)]">
                {m.topClicked.map((p, i) => (
                  <li key={p.slug} className="flex items-center gap-2 py-2.5">
                    <span className="font-display w-6 shrink-0 font-black text-[var(--accent)]">{i + 1}º</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{p.title || p.slug}</span>
                    <span className="shrink-0 font-display font-black">{p.clicks} clique(s)</span>
                  </li>
                ))}
              </ol>
            )}
            <h3 className="font-display mt-5 font-extrabold">Vendas por categoria</h3>
            {m.categories.length === 0 ? <p className="mt-2 text-sm text-[var(--dim)]">Sem venda confirmada no período.</p> : (
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {m.categories.map((c) => (
                  <li key={c.slug} className="flex items-center justify-between py-2.5">
                    <span className="font-semibold">{c.name} <span className="text-sm font-normal text-[var(--dim)]">({c.quantity} un.)</span></span>
                    <span className="font-display font-black">{fmtBRL(c.revenueCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {dash.data && dash.data.affiliates.length > 0 && (
        <section className={sectionCls}>
          <h2 className={`${h2Cls} flex items-center gap-2`}>
            <Users size={20} className="text-[var(--accent)]" /> Vendas por afiliado no período
          </h2>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {dash.data.affiliates.map((a) => (
              <li key={a.code} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 font-semibold">
                  {a.name} <span className="text-xs font-bold text-[var(--dim)]">({a.code})</span>
                </span>
                <span className="text-sm text-[var(--dim)]">{a.salesCount} venda(s) paga(s) · {fmtBRL(a.revenueCents)}{a.pendingCount > 0 ? ` · ${a.pendingCount} pedido(s) gerado(s) aguardando pagamento` : ""}</span>
                <span className="rounded-full bg-violet-100 px-2.5 py-1 text-sm font-bold text-violet-700">Comissão {fmtBRL(a.commissionCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** WhatsApp / Atendimento: mensagens prontas e editáveis para o dono
 *  copiar e colar quando o cliente chamar no WhatsApp. A loja NÃO lê
 *  nem responde o WhatsApp dele sozinha — aqui é só o material pronto,
 *  com variáveis preenchidas (nome, produto, preço, cupom, links,
 *  código do pedido) e a mensagem de boas-vindas do botão de suporte. */
function WhatsAppPanel({ pin, settings }: { pin: string; settings: AdminSettings }) {
  const queryClient = useQueryClient();
  const [templates, setTemplates] = useState(settings.whatsappTemplates ?? []);
  const [welcome, setWelcome] = useState(settings.whatsappWelcomeMessage ?? "");
  const [editing, setEditing] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState("");
  const [msg, setMsg] = useState("");
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const storeLink = `${origin}/`;
  const trackingLink = `${origin}/#/rastrear`;
  const ordersQuery = useQuery({
    queryKey: ["admin-orders", pin],
    queryFn: () => api.listOrders({ pin }),
  });
  const catalogQuery = useQuery({
    queryKey: ["admin-catalog", pin],
    queryFn: () => api.listCatalogAdmin({ pin }),
  });
  const supportQuery = useQuery({
    queryKey: ["admin-support-messages", pin],
    queryFn: () => api.listSupportMessages({ pin }),
  });
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [selectedProductSlug, setSelectedProductSlug] = useState("escova");
  const affiliateLink = `${origin}/#/afiliado/cadastro`;
  const supportDigits = (settings.whatsapp ?? "").replace(/\D/g, "");
  const supportUrl = supportDigits.length >= 12
    ? `https://wa.me/${supportDigits}`
    : "https://wa.me/message/54QPUFUTYUZAE1";
  const [vars, setVars] = useState({
    nome: "",
    produto: settings.productTitle.split("—")[0]?.trim() || settings.productTitle,
    preco: fmtBRL(settings.priceCents),
    cupom: "VFSHOP10",
    codigo_pedido: "",
  });
  const productLink = selectedProductSlug === "escova"
    ? `${origin}/#/escova`
    : selectedProductSlug
      ? `${origin}/#/produto/${encodeURIComponent(selectedProductSlug)}`
      : storeLink;
  const orderLink = vars.codigo_pedido.trim()
    ? `${origin}/#/pedido/${encodeURIComponent(vars.codigo_pedido.trim().toUpperCase())}`
    : trackingLink;
  const productLinkTemplates = new Set([
    "preco-oferta",
    "como-comprar",
    "pagamento",
    "prazo-frete",
    "carrinho",
    "pos-venda",
  ]);
  const fill = (body: string, templateId = "") =>
    body
      .replaceAll("Pix, cartão em até 12x ou boleto", "Pix com desconto ou cartão em até 12x")
      .replaceAll("cartão de crédito em até 12x ou boleto", "cartão de crédito em até 12x")
      .replaceAll("{nome}", vars.nome.trim())
      .replaceAll("{produto}", vars.produto.trim())
      .replaceAll("{preco}", vars.preco.trim())
      .replaceAll("{cupom}", vars.cupom.trim())
      .replaceAll("{codigo_pedido}", vars.codigo_pedido.trim())
      .replaceAll("{link_produto}", productLink)
      .replaceAll("{link_pedido}", orderLink)
      .replaceAll(
        "{link_loja}",
        productLinkTemplates.has(templateId) ? productLink : storeLink,
      )
      .replaceAll(
        "{link_rastreio}",
        templateId === "rastreio" ? orderLink : trackingLink,
      );
  const selectOrder = (value: string) => {
    setSelectedOrderId(value);
    const order = (ordersQuery.data?.orders ?? []).find(
      (o) => String(o.id) === value,
    );
    if (!order) return;
    setSelectedProductSlug(order.productSlug || "escova");
    setVars((v) => ({
      ...v,
      nome: order.customerName.split(" ")[0] ?? order.customerName,
      produto: order.productTitle || v.produto,
      preco: fmtBRL(order.totalCents),
      cupom: order.couponCode || v.cupom,
      codigo_pedido: order.code,
    }));
  };
  const selectProduct = (slug: string) => {
    setSelectedProductSlug(slug);
    if (slug === "escova") {
      setVars((v) => ({
        ...v,
        produto: settings.productTitle.split("—")[0]?.trim() || settings.productTitle,
        preco: fmtBRL(settings.priceCents),
      }));
      return;
    }
    const product = (catalogQuery.data?.products ?? []).find((p) => p.slug === slug);
    if (product) {
      setVars((v) => ({
        ...v,
        produto: product.title,
        preco: fmtBRL(product.priceCents),
      }));
    }
  };
  const missingVars = (body: string) =>
    (["nome", "produto", "preco", "cupom", "codigo_pedido"] as const).filter(
      (k) => body.includes(`{${k}}`) && !vars[k].trim(),
    );
  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(""), 2000);
  };
  const save = useMutation({
    mutationFn: () => api.updateWhatsAppTemplates({ pin, templates, welcomeMessage: welcome.trim() }),
    onSuccess: () => {
      setMsg("Mensagens salvas. A de boas-vindas já vale para o botão de suporte da loja.");
      void queryClient.invalidateQueries({ queryKey: ["store"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar."),
  });
  const varFields: Array<{ key: keyof typeof vars; label: string; placeholder: string }> = [
    { key: "nome", label: "Nome do cliente {nome}", placeholder: "Ex.: Maria" },
    { key: "produto", label: "Produto {produto}", placeholder: "Nome do produto" },
    { key: "preco", label: "Preço {preco}", placeholder: "R$ 129,90" },
    { key: "cupom", label: "Cupom {cupom}", placeholder: "VFSHOP10" },
    { key: "codigo_pedido", label: "Código do pedido {codigo_pedido}", placeholder: "Ex.: VF123456" },
  ];
  return (
    <div className="space-y-4">
      <section className={sectionCls}>
        <h2 className={`${h2Cls} flex items-center gap-2`}>
          <MessageCircle size={20} className="text-[var(--accent)]" /> WhatsApp / Atendimento
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Mensagens prontas para quando o cliente chamar no WhatsApp: preencha os dados abaixo, toque em copiar e cole na conversa. Sendo honesto: a loja não lê nem responde o seu WhatsApp sozinha — as mensagens são para você copiar e colar, ou abrir já preenchidas.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="wa-order" className={labelCls}>Pedido/cliente abandonado ou aguardando pagamento</label>
            <select id="wa-order" value={selectedOrderId} onChange={(e) => selectOrder(e.target.value)} className={inputCls}>
              <option value="">Selecionar pedido (preenche nome, produto e código)</option>
              {(ordersQuery.data?.orders ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.paymentStatus !== "aprovado" ? "Aguardando pagamento · " : ""}{o.code} · {o.customerName} · {o.productTitle}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="wa-product" className={labelCls}>Produto do link da mensagem</label>
            <select id="wa-product" value={selectedProductSlug} onChange={(e) => selectProduct(e.target.value)} className={inputCls}>
              <option value="escova">{settings.productTitle.split("—")[0]?.trim() || settings.productTitle}</option>
              {(catalogQuery.data?.products ?? [])
                .filter((p) => p.active && p.slug !== "escova")
                .map((p) => (
                  <option key={p.slug} value={p.slug}>{p.title}</option>
                ))}
            </select>
          </div>
        </div>
        <p className="mt-2 break-all text-xs font-semibold text-[var(--accent)]">
          Link que entra nas mensagens de recuperação, pagamento e prazo: {productLink}
          {vars.codigo_pedido.trim() ? <> · Link do pedido/rastreio: {orderLink}</> : null}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {varFields.map((f) => (
            <div key={f.key}>
              <label htmlFor={`wa-var-${f.key}`} className={labelCls}>{f.label}</label>
              <input id={`wa-var-${f.key}`} value={vars[f.key]} placeholder={f.placeholder}
                onChange={(e) => setVars((v) => ({ ...v, [f.key]: e.target.value }))} className={inputCls} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--dim)]">
          Os links {"{link_produto}"} e {"{link_pedido}"} já entram preenchidos pelo produto/pedido selecionado acima; {"{link_loja}"} continua sendo a vitrine geral. Modelo que usa variável vazia avisa o que falta antes de copiar.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={supportUrl} target="_blank" rel="noreferrer"
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[#128c4a] px-5 text-sm font-extrabold text-white">
            <MessageCircle size={17} /> Abrir meu WhatsApp de suporte
          </a>
          <button type="button" onClick={() => void copyText("loja", storeLink)}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--space-surface-alt)] px-5 text-sm font-extrabold text-[var(--accent)]">
            {copiedId === "loja" ? <Check size={16} /> : <Copy size={16} />} Copiar link da loja
          </button>
          <button type="button" onClick={() => void copyText("afiliado", affiliateLink)}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--space-surface-alt)] px-5 text-sm font-extrabold text-[var(--accent)]">
            {copiedId === "afiliado" ? <Check size={16} /> : <Copy size={16} />} Copiar link de cadastro de afiliado
          </button>
        </div>
      </section>


      <section className={sectionCls}>
        <h2 className={h2Cls}>Chat internacional — mensagens deixadas na loja</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Fora do Brasil o cliente não vê WhatsApp: fala com o robozinho dentro da loja e, quando ele não resolve, deixa nome, e-mail e mensagem aqui para você responder depois por e-mail. Não é atendimento humano ao vivo.
        </p>
        {(supportQuery.data?.messages ?? []).length === 0 ? (
          <p className="mt-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm text-[var(--dim)]">
            Nenhuma mensagem internacional ainda.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {(supportQuery.data?.messages ?? []).map((m) => (
              <article key={m.id} className="rounded-xl bg-[var(--space-surface-alt)] px-4 py-3">
                <p className="text-sm font-extrabold">
                  {m.name} · {m.email}
                  {m.orderCode ? ` · Pedido ${m.orderCode}` : ""} · {m.locale.toUpperCase()}/{m.currency}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{m.message}</p>
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  {new Date(m.createdAt).toLocaleString("pt-BR")}
                </p>
                <a href={`mailto:${m.email}?subject=${encodeURIComponent("VF Shop support")}`}
                  className="font-display mt-2 inline-flex min-h-10 items-center rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white">
                  Responder por e-mail
                </a>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Mensagem de boas-vindas do botão de suporte</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          É o texto que já abre preenchido no WhatsApp do cliente quando ele toca no botão verde de suporte da loja.
        </p>
        <textarea value={welcome} onChange={(e) => setWelcome(e.target.value)} rows={2} maxLength={500}
          className={`${inputCls} mt-3`} aria-label="Mensagem de boas-vindas do botão de suporte" />
      </section>

      {templates.map((tpl) => {
        const missing = missingVars(tpl.body);
        const filled = fill(tpl.body, tpl.id);
        const isEditing = editing === tpl.id;
        return (
          <section key={tpl.id} className={sectionCls}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display min-w-0 flex-1 font-extrabold">{tpl.title}</h3>
              <button type="button" disabled={missing.length > 0}
                onClick={() => void copyText(tpl.id, filled)}
                className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[#128c4a] px-5 text-sm font-extrabold text-white disabled:opacity-50">
                {copiedId === tpl.id ? <Check size={16} /> : <Copy size={16} />}
                {copiedId === tpl.id ? "Copiada!" : "Copiar mensagem"}
              </button>
              <a href={missing.length > 0 ? undefined : `${supportUrl}?text=${encodeURIComponent(filled)}`}
                target="_blank" rel="noreferrer" aria-disabled={missing.length > 0}
                className={`font-display flex min-h-11 items-center rounded-full bg-[var(--space-surface-alt)] px-4 text-sm font-extrabold text-[var(--accent)] ${missing.length > 0 ? "pointer-events-none opacity-50" : ""}`}>
                Abrir no WhatsApp
              </a>
              <button type="button" onClick={() => setEditing(isEditing ? null : tpl.id)}
                className="font-display flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--space-surface-alt)] px-4 text-sm font-extrabold text-[var(--dim)]">
                <Pencil size={15} /> {isEditing ? "Fechar edição" : "Editar"}
              </button>
            </div>
            {missing.length > 0 && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                Preencha antes de copiar: {missing.map((k) => `{${k}}`).join(", ")} (nos campos lá em cima).
              </p>
            )}
            {isEditing ? (
              <div className="mt-3 space-y-3">
                <div>
                  <label htmlFor={`wa-title-${tpl.id}`} className={labelCls}>Nome do modelo</label>
                  <input id={`wa-title-${tpl.id}`} value={tpl.title} maxLength={80}
                    onChange={(e) => setTemplates((ts) => ts.map((x) => x.id === tpl.id ? { ...x, title: e.target.value } : x))}
                    className={inputCls} />
                </div>
                <div>
                  <label htmlFor={`wa-body-${tpl.id}`} className={labelCls}>Texto da mensagem</label>
                  <textarea id={`wa-body-${tpl.id}`} value={tpl.body} rows={5} maxLength={2000}
                    onChange={(e) => setTemplates((ts) => ts.map((x) => x.id === tpl.id ? { ...x, body: e.target.value } : x))}
                    className={inputCls} />
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    Variáveis que preenchem sozinhas: {"{nome}"} {"{produto}"} {"{preco}"} {"{cupom}"} {"{link_produto}"} {"{link_pedido}"} {"{link_loja}"} {"{link_rastreio}"} {"{codigo_pedido}"}
                  </p>
                </div>
                <button type="button"
                  onClick={() => { setTemplates((ts) => ts.filter((x) => x.id !== tpl.id)); setEditing(null); }}
                  className="font-display flex min-h-11 items-center gap-1.5 rounded-full bg-red-50 px-4 text-sm font-extrabold text-red-700">
                  <Trash2 size={15} /> Apagar este modelo
                </button>
              </div>
            ) : (
              <p className="mt-3 whitespace-pre-wrap rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm leading-relaxed">{filled}</p>
            )}
          </section>
        );
      })}

      <section className={sectionCls}>
        <div className="flex flex-wrap gap-2">
          <button type="button"
            onClick={() => {
              const id = `modelo-${Date.now()}`;
              setTemplates((ts) => [...ts, { id, title: "Nova mensagem", body: "Olá, {nome}! " }]);
              setEditing(id);
            }}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--space-surface-alt)] px-5 text-sm font-extrabold text-[var(--accent)]">
            <Plus size={16} /> Adicionar mensagem
          </button>
          <button type="button" disabled={save.isPending || templates.length === 0 || !welcome.trim()}
            onClick={() => save.mutate()}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-6 text-sm font-extrabold text-white disabled:opacity-60">
            <Save size={16} /> {save.isPending ? "Salvando…" : "Salvar mensagens"}
          </button>
        </div>
        {msg && <p className="mt-3 rounded-xl bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-700">{msg}</p>}
      </section>
    </div>
  );
}

function CopyTextButton({ text, label }: { text: string; label: string }) {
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
      {copied ? <Check size={15} /> : <Copy size={15} />}
      {copied ? t("admin.copied") : t("admin.copyLink")}
    </button>
  );
}

type AffiliateAdmin = ApiResponse<typeof api, "listAffiliates">["affiliates"][number];

/**
 * Vendas e comissões de UM afiliado no Admin: o dono vê cada venda
 * (produto, total, comissão, pagamento) e marca a comissão como paga —
 * o afiliado vê a mudança no painel dele na hora (a receber × já paga).
 */
function AffiliateSalesAdmin({
  pin,
  affiliate,
}: {
  pin: string;
  affiliate: AffiliateAdmin;
}) {
  const { t, dateTime } = useLocale();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const sales = useQuery({
    queryKey: ["admin-affiliate-sales", pin, affiliate.code],
    queryFn: () => api.listAffiliateSales({ pin, code: affiliate.code }),
    enabled: open,
  });
  const markPaid = useMutation({
    mutationFn: (v: { orderCode: string; paid: boolean }) =>
      api.setAffiliateCommissionPaid({ pin, ...v }),
    onSuccess: (_r, v) => {
      setMsg(
        v.paid ? t("admin.affPaidMarked") : t("admin.affPaidUnmarked"),
      );
      void queryClient.invalidateQueries({
        queryKey: ["admin-affiliate-sales"],
      });
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
    onError: (e) =>
      setMsg(e instanceof Error ? e.message : t("admin.affPaidError")),
  });

  return (
    <div className="mt-3 rounded-xl border border-[var(--border)]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold"
      >
        <span>
          {t("admin.affSalesTitle")} · {t("admin.affPendingLabel")}{" "}
          {fmtBRL(affiliate.commissionPendingCents)} ·{" "}
          {t("admin.affPaidLabel")} {fmtBRL(affiliate.commissionPaidCents)}
          {affiliate.generatedPendingCount > 0
            ? ` · ${affiliate.generatedPendingCount} pedido(s) gerado(s) aguardando pagamento (comissão prevista ${fmtBRL(affiliate.generatedPendingCommissionCents)}, ainda não confirmada)`
            : ""}
        </span>
        <span className="text-[var(--accent)]">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="border-t border-[var(--border)] px-4 py-3">
          {sales.isPending && (
            <p className="py-2 text-sm text-[var(--dim)]">{t("admin.affLoading")}</p>
          )}
          {sales.isError && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
              {t("admin.affError")}
            </p>
          )}
          {sales.data && sales.data.sales.length === 0 && (
            <p className="py-2 text-sm text-[var(--dim)]">
              {t("admin.affSalesEmpty")}
            </p>
          )}
          <ul className="divide-y divide-[var(--border)]">
            {sales.data?.sales.map((s) => (
              <li key={s.code} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-display font-extrabold">{s.code}</p>
                  <p className="truncate text-sm">{s.productTitle}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {dateTime(s.createdAt)} ·{" "}
                    {s.paymentStatus === "aprovado"
                      ? t("admin.affPaymentApproved")
                      : s.paymentStatus === "aguardando"
                        ? t("admin.affPaymentWaiting")
                        : s.paymentStatus}
                  </p>
                </div>
                <p className="text-sm font-semibold">{fmtBRL(s.totalCents)}</p>
                <p className={`rounded-full px-2.5 py-1 text-sm font-bold ${s.paymentStatus === "aprovado" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                  {s.paymentStatus === "aprovado"
                    ? `+ ${fmtBRL(s.commissionCents)}`
                    : `Comissão prevista ${fmtBRL(s.commissionCents)} — ainda não confirmada`}
                </p>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    s.paymentStatus !== "aprovado"
                      ? "bg-amber-50 text-amber-800"
                      : s.commissionPaid
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {s.paymentStatus !== "aprovado"
                    ? s.paymentStatus === "aguardando"
                      ? "Pedido gerado — aguardando pagamento"
                      : "Pedido sem pagamento aprovado"
                    : s.commissionPaid
                      ? t("admin.affPaidTag")
                      : t("admin.affPendingTag2")}
                </span>
                {s.paymentStatus === "aprovado" && (
                  <button
                    type="button"
                    disabled={markPaid.isPending}
                    onClick={() =>
                      markPaid.mutate({
                        orderCode: s.code,
                        paid: !s.commissionPaid,
                      })
                    }
                    className="min-h-9 rounded-full border-2 border-[var(--accent)] px-3 text-xs font-bold text-[var(--accent)] disabled:opacity-50"
                  >
                    {s.commissionPaid
                      ? t("admin.affUnmarkPaid")
                      : t("admin.affMarkPaid")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {msg && (
            <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>
          )}
        </div>
      )}
    </div>
  );
}


/** Saques solicitados pelos afiliados: pagar ou recusar. */
function WithdrawalsAdminPanel({ pin }: { pin: string }) {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState("");
  const list = useQuery({
    queryKey: ["admin-withdrawals", pin],
    queryFn: () => api.listWithdrawalsAdmin({ pin }),
  });
  const decide = async (id: number, decision: "pago" | "recusado") => {
    const reason = decision === "recusado"
      ? window.prompt("Motivo da recusa (o afiliado vai ver):") ?? ""
      : "";
    if (decision === "pago" && !window.confirm("Você já pagou este saque para o afiliado? Marcar como pago baixa o saldo dele.")) return;
    try {
      await api.decideWithdrawalAdmin({ pin, id, decision, reason });
      setMsg(decision === "pago" ? "Saque marcado como pago e saldo baixado." : "Saque recusado; o saldo voltou para o afiliado.");
      void queryClient.invalidateQueries({ queryKey: ["admin-withdrawals"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro ao decidir saque.");
    }
  };
  const rows = list.data?.withdrawals ?? [];
  const pending = rows.filter((w) => w.status === "pendente");
  return (
    <section className={sectionCls}>
      <h2 className={h2Cls}>Saques dos afiliados {pending.length > 0 ? `(${pending.length} pendente${pending.length > 1 ? "s" : ""})` : ""}</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Quando um afiliado solicitar saque, pague pela chave Pix/conta
        mostrada e toque em Marcar como pago — o saldo dele baixa uma
        vez só. Recusar devolve o saldo para ele.
      </p>
      {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Nenhum saque solicitado ainda.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {rows.map((w) => (
            <li key={w.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <strong>{w.affiliateName}</strong>
                <span className="font-display font-black">{fmtBRL(w.amountCents)}</span>
                <span className="text-sm text-[var(--dim)]">via {w.method === "pix" ? "Pix" : "banco"} · {new Date(w.createdAt).toLocaleDateString("pt-BR")}</span>
                <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-extrabold ${w.status === "pago" ? "bg-emerald-100 text-emerald-800" : w.status === "recusado" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>{w.status}</span>
              </div>
              <p className="mt-1 break-all text-sm text-[var(--dim)]">{w.destination}</p>
              {w.reason && <p className="mt-1 text-sm text-[var(--dim)]">Motivo: {w.reason}</p>}
              {w.status === "pendente" && (
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void decide(w.id, "pago")}
                    className="min-h-11 rounded-full bg-emerald-600 px-4 text-sm font-extrabold text-white">
                    Marcar como pago
                  </button>
                  <button type="button" onClick={() => void decide(w.id, "recusado")}
                    className="min-h-11 rounded-full border border-red-200 px-4 text-sm font-extrabold text-red-600">
                    Recusar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AffiliatesPanel({ pin }: { pin: string }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["admin-affiliates", pin],
    queryFn: () => api.listAffiliates({ pin }),
  });
  const [editing, setEditing] = useState<AffiliateAdmin | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [commission, setCommission] = useState(30);
  const [active, setActive] = useState(true);
  const [msg, setMsg] = useState("");
  const [generalCommission, setGeneralCommission] = useState<number | null>(null);
  const [generalFee, setGeneralFee] = useState<number | null>(null);
  const [generalMsg, setGeneralMsg] = useState("");
  const [accessLinks, setAccessLinks] = useState<Record<string, string>>({});
  const saveGeneral = useMutation({
    mutationFn: async (percent: number) =>
      api.setAffiliateCommission({
        pin,
        percent,
        feePercent: Math.min(90, Math.max(0, generalFee ?? list.data?.feePercent ?? 5)),
        applyToAll: true,
      }),
    onSuccess: (r) => {
      setGeneralMsg(
        `Comissão de ${r.percent}% e taxa de ${r.feePercent}% salvas. Comissão aplicada a ${r.updatedAffiliates} afiliado(s) e aos próximos cadastros.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
    onError: (e) =>
      setGeneralMsg(e instanceof Error ? e.message : "Erro ao salvar a comissão."),
  });

  const reset = () => {
    setEditing(null);
    setName("");
    setEmail("");
    setWhatsapp("");
    setCommission(list.data?.defaultCommissionPercent ?? 30);
    setActive(true);
  };
  const save = useMutation({
    mutationFn: async () =>
      editing
        ? await api.upsertAffiliate({ pin, id: editing.id, name, email, whatsapp, commissionPercent: commission, active })
        : await api.upsertAffiliate({ pin, name, email, whatsapp, commissionPercent: commission, active }),
    onSuccess: (r) => {
      setMsg(
        editing
          ? "Afiliado atualizado."
          : `Afiliado criado! Link dele: endereço da loja + #/?ref=${r.code} (código ${r.code}).`,
      );
      reset();
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar afiliado."),
  });
  const makeAccessLink = useMutation({
    mutationFn: (a: AffiliateAdmin) => api.createAffiliateAccessLink({ pin, code: a.code }),
    onSuccess: (r) => {
      const link = `${window.location.origin}${window.location.pathname}#/afiliado/${r.code}?acesso=${r.token}`;
      setAccessLinks((cur) => ({ ...cur, [r.code]: link }));
      setMsg("Link privado gerado. Copie e envie só para ela, pelo canal privado que você já usa. Ele vale uma vez e expira em 72 horas.");
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao gerar link privado."),
  });
  const toggleCustomers = useMutation({
    mutationFn: (a: AffiliateAdmin) =>
      api.setAffiliateCustomerAccess({ pin, id: a.id, enabled: !a.customerAccess }),
    onSuccess: () => {
      setMsg("Acesso a clientes atualizado para o afiliado.");
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao atualizar acesso."),
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteAffiliate({ pin, id }),
    onSuccess: () => {
      setMsg("Afiliado excluído.");
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao excluir."),
  });
  // Aprovar um cadastro pendente em um clique: usa o upsert que já
  // existe (active = true também marca approved = 1 no servidor).
  const approve = useMutation({
    mutationFn: (a: AffiliateAdmin) =>
      api.upsertAffiliate({
        pin,
        id: a.id,
        name: a.name,
        email: a.email,
        whatsapp: a.whatsapp,
        commissionPercent: a.commissionPercent,
        active: true,
      }),
    onSuccess: (r) => {
      setMsg(
        `Afiliado aprovado! Link dele: endereço da loja + #/?ref=${r.code} (código ${r.code}).`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-affiliates"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao aprovar afiliado."),
  });

  return (
    <div className="space-y-4">
      <WithdrawalsAdminPanel pin={pin} />
      <section className={sectionCls}>
        <h2 className={h2Cls}>Comissão e taxa dos afiliados</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Este é o único lugar para mudar comissão e taxa. A comissão
          vale para todos os afiliados já cadastrados e para os próximos.
          Comissão e taxa são calculadas sobre o valor já com cupom/desconto;
          o ganho líquido do afiliado é adicional de preço + comissão − taxa.
          Exemplo na escova de R$ 129,90 com cupom de 10%: comissão de 30%
          sobre R$ 116,91 = R$ 35,07; com taxa de 5% (−R$ 5,85), o ganho
          líquido é R$ 29,22 por venda. Se um produto tiver comissão própria
          definida nele, aquela vence a geral só naquele produto. Para uma
          comissão diferente para um afiliado só, use o botão Editar abaixo.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="af-general-commission" className={labelCls}>
              Comissão geral (%)
            </label>
            <input
              id="af-general-commission"
              type="number"
              min={0}
              max={90}
              inputMode="numeric"
              value={generalCommission ?? list.data?.defaultCommissionPercent ?? 30}
              onChange={(e) => setGeneralCommission(Number(e.target.value))}
              className={`${inputCls} max-w-[140px]`}
            />
          </div>
          <div>
            <label htmlFor="af-general-fee" className={labelCls}>
              Taxa descontada do ganho (%)
            </label>
            <input
              id="af-general-fee"
              type="number"
              min={0}
              max={90}
              step="0.1"
              inputMode="decimal"
              value={generalFee ?? list.data?.feePercent ?? 5}
              onChange={(e) => setGeneralFee(Number(e.target.value))}
              className={`${inputCls} max-w-[140px]`}
            />
          </div>
          <button
            type="button"
            disabled={saveGeneral.isPending}
            onClick={() =>
              saveGeneral.mutate(
                Math.min(90, Math.max(0, Math.round(generalCommission ?? list.data?.defaultCommissionPercent ?? 30))),
              )
            }
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
          >
            <Check size={17} /> Salvar comissão e taxa para todos
          </button>
        </div>
        {generalMsg && (
          <p className="mt-2 text-sm font-semibold text-emerald-700">{generalMsg}</p>
        )}
      </section>

      <section className={sectionCls}>
        <h2 className={`${h2Cls} flex items-center gap-2`}>
          <Users size={20} className="text-[var(--accent)]" /> {t("admin.affFormTitle")}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {t("admin.affFormSub")}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="af-name" className={labelCls}>{t("admin.affName")}</label>
            <input {...FIELDS.upsertAffiliate.name} id="af-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("admin.affNamePh")} className={inputCls} />
          </div>
          <div>
            <label htmlFor="af-commission" className={labelCls}>{t("admin.affCommission")}</label>
            <input {...FIELDS.upsertAffiliate.commissionPercent} id="af-commission" type="number" value={commission} onChange={(e) => setCommission(Number(e.target.value))} className={inputCls} />
          </div>
          <div>
            <label htmlFor="af-email" className={labelCls}>{t("admin.affEmail")}</label>
            <input {...FIELDS.upsertAffiliate.email} id="af-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="af-whats" className={labelCls}>{t("admin.affWhatsapp")}</label>
            <input {...FIELDS.upsertAffiliate.whatsapp} id="af-whats" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+55 (11) 99999-9999" className={inputCls} />
          </div>
        </div>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
          {t("admin.affActive")}
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={name.trim().length < 2 || save.isPending}
            onClick={() => save.mutate()}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 font-extrabold text-white disabled:opacity-50"
          >
            <Check size={17} /> {editing ? t("admin.affSaveEdit") : t("admin.affCreate")}
          </button>
          {editing && (
            <button type="button" onClick={reset} className="flex min-h-11 items-center rounded-full border-2 border-[var(--border)] px-5 font-display font-extrabold">
              {t("admin.cancelEdit")}
            </button>
          )}
        </div>
        {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.affListTitle")}</h2>
        {list.isPending && <p className="py-4 text-[var(--dim)]">{t("admin.affLoading")}</p>}
        {list.isError && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {t("admin.affError")}
          </p>
        )}
        {list.data && list.data.affiliates.length === 0 && (
          <p className="mt-2 text-sm text-[var(--dim)]">
            {t("admin.affEmpty")}
          </p>
        )}
        <div className="mt-4 space-y-3">
          {list.data?.affiliates.map((a) => (
            <article key={a.id} className="rounded-xl border border-[var(--border)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-extrabold">
                    {a.name}{" "}
                    {a.pending ? (
                      <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                        {t("admin.affPendingTag")}
                      </span>
                    ) : (
                      <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-bold ${a.active ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                        {a.active ? t("admin.affActiveTag") : t("admin.affPausedTag")}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-[var(--dim)]">
                    Comissão {a.commissionPercent}%{a.email ? ` · ${a.email}` : ""}{a.whatsapp ? ` · ${a.whatsapp}` : ""}
                  </p>
                  {(a.trafficSources.length > 0 || a.trafficProfile) && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">Tráfego:</span>{" "}
                      {a.trafficSources
                        .map(
                          (id) =>
                            ({
                              instagram: "Instagram",
                              tiktok: "TikTok",
                              youtube: "YouTube",
                              whatsapp: "WhatsApp",
                              facebook: "Facebook",
                              kwai: "Kwai",
                              pinterest: "Pinterest",
                              telegram: "Telegram",
                              blog_site: "Blog ou site",
                              google: "Google (busca)",
                              paid_traffic: "Tráfego pago (anúncios)",
                              groups: "Grupos e comunidades",
                              referral: "Indicação boca a boca",
                              other: a.trafficOther
                                ? `Outra: ${a.trafficOther}`
                                : "Outra forma",
                            })[id] ?? id,
                        )
                        .join(", ")}
                      {a.trafficProfile ? (
                        <>
                          {" "}· <span className="font-semibold">@/link principal:</span>{" "}
                          {a.trafficProfile}
                        </>
                      ) : null}
                    </p>
                  )}
                </div>
                <div className="flex gap-3 text-center">
                  <span>
                    <span className="font-display block font-black">{a.clicks}</span>
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--dim)]">
                      <MousePointerClick size={11} /> {t("admin.affClicks")}
                    </span>
                  </span>
                  <span>
                    <span className="font-display block font-black">{a.salesCount}</span>
                    <span className="text-[11px] font-semibold text-[var(--dim)]">{t("admin.affSales")}</span>
                  </span>
                  <span>
                    <span className="font-display block font-black text-emerald-600">{fmtBRL(a.commissionCents)}</span>
                    <span className="text-[11px] font-semibold text-[var(--dim)]">{t("admin.affCommissionLabel")}</span>
                  </span>
                </div>
              </div>
              {a.generatedPendingCount > 0 && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                  {a.generatedPendingCount} pedido(s) gerado(s) aguardando pagamento · comissão prevista {fmtBRL(a.generatedPendingCommissionCents)} — ainda não confirmada, fora do a receber. Venda e comissão acima contam só pagamento aprovado.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {a.pending ? (
                  <span className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                    {t("admin.affPendingNote")}
                  </span>
                ) : (
                  <>
                    <span className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-[var(--space-surface-alt)] px-3 py-2">
                      <Link2 size={15} className="shrink-0 text-[var(--accent)]" />
                      <code className="truncate text-sm font-bold">#/?ref={a.code}</code>
                    </span>
                    <CopyTextButton text={`#/?ref=${a.code}`} label={`Copiar link do afiliado ${a.name}`} />
                  </>
                )}
                {a.pending && (
                  <button
                    type="button"
                    disabled={approve.isPending}
                    onClick={() => approve.mutate(a)}
                    className="min-h-10 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {t("admin.affApprove")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(a);
                    setName(a.name);
                    setEmail(a.email);
                    setWhatsapp(a.whatsapp);
                    setCommission(a.commissionPercent);
                    setActive(a.active);
                  }}
                  className="min-h-10 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
                >
                  {t("admin.edit")}
                </button>
                <button
                  type="button"
                  aria-label={t("admin.deleteAffiliateAria", { name: a.name })}
                  onClick={() => del.mutate(a.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {!a.pending && (
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Link público de venda: o endereço da loja VF Shop +{" "}
                  <strong>#/?ref={a.code}</strong> — funciona em posts, stories, anúncios e
                  tráfego pago. O painel é privado: <strong>#/afiliado/{a.code}</strong> só abre
                  com a senha dela. Acesso privado: {a.hasPrivateAccess ? "senha já criada" : "ainda não ativado — gere o link privado abaixo e envie só para ela"}.
                </p>
              )}
              {!a.pending && (
                <button
                  type="button"
                  disabled={toggleCustomers.isPending}
                  onClick={() => toggleCustomers.mutate(a)}
                  className="mt-2 min-h-10 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)] disabled:opacity-50"
                >
                  Clientes do afiliado: {a.customerAccess ? "ligado (toque para desligar)" : "desligado (toque para ligar)"}
                </button>
              )}
              {!a.pending && (
                <div className="mt-2">
                  <button
                    type="button"
                    disabled={makeAccessLink.isPending}
                    onClick={() => makeAccessLink.mutate(a)}
                    className="min-h-10 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)] disabled:opacity-50"
                  >
                    {a.hasPrivateAccess ? "Gerar link privado para recuperar a senha" : "Gerar link privado de ativação do painel"}
                  </button>
                  {accessLinks[a.code] && (
                    <div className="mt-2 flex min-w-0 items-center gap-2 rounded-lg bg-amber-50 px-3 py-2">
                      <code className="min-w-0 flex-1 truncate text-sm font-bold">{accessLinks[a.code]}</code>
                      <CopyTextButton text={accessLinks[a.code] ?? ""} label={`Copiar link privado de ${a.name}`} />
                    </div>
                  )}
                  {accessLinks[a.code] && (
                    <p className="mt-1 text-xs font-semibold text-amber-800">
                      Envie este link só para ela, em conversa privada. Não poste: quem abrir cria a senha do painel dela. Vale uma vez e expira em 72 horas.
                    </p>
                  )}
                </div>
              )}
              {!a.pending && (a.salesCount > 0 || a.generatedPendingCount > 0) && (
                <AffiliateSalesAdmin pin={pin} affiliate={a} />
              )}
            </article>
          ))}
        </div>
        {(list.data?.customerAccessLog?.length ?? 0) > 0 && (
          <div className="mt-5">
            <h3 className="font-display font-extrabold">Acessos recentes a clientes</h3>
            <ul className="mt-2 space-y-1 text-sm text-[var(--dim)]">
              {list.data?.customerAccessLog.map((l, i) => (
                <li key={i}>{new Date(l.createdAt).toLocaleString("pt-BR")} · afiliado {l.affiliateCode} · {l.action === "assisted_link" ? `gerou link assistido (${l.customerRef})` : "viu lista de clientes"}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * Criar produto manualmente (mesmos campos da importação automática):
 * usado quando o fornecedor bloqueia a leitura por link (AliExpress,
 * Shopee etc.). Nada é inventado — só o que o dono digita. O produto
 * nasce como rascunho editável e depois é publicado na vitrine.
 */
function ManualProductForm({ pin }: { pin: string }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [supplier, setSupplier] = useState("");
  const [price, setPrice] = useState("");
  const [compareAt, setCompareAt] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [descriptionImage, setDescriptionImage] = useState("");
  const [beforeUrl, setBeforeUrl] = useState("");
  const [afterUrl, setAfterUrl] = useState("");
  const [market, setMarket] = useState<"br" | "intl" | "both">("both");
  const [language, setLanguage] = useState<"auto" | "en" | "es">("auto");
  const [msg, setMsg] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api.createImportedManual({
        pin,
        title: title.trim(),
        supplier: supplier.trim() || "manual",
        priceCents: Math.round(Number(price.replace(",", ".")) * 100) || 0,
        compareAtCents: Math.round(Number(compareAt.replace(",", ".")) * 100) || 0,
        description: description.trim(),
        photos: photos.filter((u) => u.trim().length > 0),
        market,
        language,
        descriptionImage: descriptionImage.trim(),
        beforeAfter:
          beforeUrl.trim() || afterUrl.trim()
            ? { before: beforeUrl.trim(), after: afterUrl.trim() }
            : null,
      }),
    onSuccess: () => {
      setMsg("Produto criado como rascunho — revise na lista abaixo e publique na vitrine.");
      setTitle("");
      setSupplier("");
      setPrice("");
      setCompareAt("");
      setDescription("");
      setPhotos([]);
      setDescriptionImage("");
      setBeforeUrl("");
      setAfterUrl("");
      void queryClient.invalidateQueries({ queryKey: ["admin-imported"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao criar o produto."),
  });
  return (
    <section className={sectionCls}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--border)] px-4 text-sm font-extrabold text-[var(--accent)]"
      >
        <ChevronDown size={16} className={open ? "rotate-180" : ""} />
        Criar produto manualmente (quando o fornecedor bloqueia a leitura por link)
      </button>
      {open && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-[var(--dim)]">
            Preencha os mesmos campos da importação automática. Se o preço ficar 0, a página mostra “Preço em definição” e o checkout fica bloqueado até você definir o preço.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-title" className={labelCls}>Título do produto *</label>
              <input id="manual-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="manual-supplier" className={labelCls}>Fornecedor</label>
              <input id="manual-supplier" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Ex.: AliExpress, Shopee, CJ" className={inputCls} />
            </div>
            <div>
              <label htmlFor="manual-price" className={labelCls}>Preço (R$)</label>
              <input id="manual-price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className={inputCls} />
            </div>
            <div>
              <label htmlFor="manual-compare" className={labelCls}>Preço “de” (R$)</label>
              <input id="manual-compare" value={compareAt} onChange={(e) => setCompareAt(e.target.value)} inputMode="decimal" className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="manual-desc" className={labelCls}>Descrição</label>
            <textarea id="manual-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls} />
          </div>
          <div>
            <span className={labelCls}>Fotos do produto ({photos.length})</span>
            <ImageListEditor pin={pin} values={photos} onChange={setPhotos} idPrefix="manual-photos" />
          </div>
          <div>
            <label htmlFor="manual-descimg" className={labelCls}>Imagem da descrição</label>
            <input id="manual-descimg" value={descriptionImage} onChange={(e) => setDescriptionImage(e.target.value)} placeholder="https://…" className={inputCls} />
            <ImagePicker pin={pin} multiple={false} idPrefix="manual-descimg-pick" onAdd={(urls) => { if (urls[0]) setDescriptionImage(urls[0]); }} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className={labelCls}>Antes</span>
              <input value={beforeUrl} onChange={(e) => setBeforeUrl(e.target.value)} placeholder="https://…" className={`${inputCls} mt-1`} />
              <ImagePicker pin={pin} multiple={false} idPrefix="manual-before-pick" onAdd={(urls) => { if (urls[0]) setBeforeUrl(urls[0]); }} />
            </div>
            <div>
              <span className={labelCls}>Depois</span>
              <input value={afterUrl} onChange={(e) => setAfterUrl(e.target.value)} placeholder="https://…" className={`${inputCls} mt-1`} />
              <ImagePicker pin={pin} multiple={false} idPrefix="manual-after-pick" onAdd={(urls) => { if (urls[0]) setAfterUrl(urls[0]); }} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-market" className={labelCls}>{t("admin.impMarket")}</label>
              <select id="manual-market" value={market} onChange={(e) => setMarket(e.target.value as "br" | "intl" | "both")} className={inputCls}>
                <option value="br">{t("admin.impMarketBR")}</option>
                <option value="intl">{t("admin.impMarketIntl")}</option>
                <option value="both">{t("admin.impMarketBoth")}</option>
              </select>
            </div>
            <div>
              <label htmlFor="manual-lang" className={labelCls}>{t("admin.impLanguage")}</label>
              <select id="manual-lang" value={language} onChange={(e) => setLanguage(e.target.value as "auto" | "en" | "es")} className={inputCls}>
                <option value="auto">{t("admin.impLanguageAuto")}</option>
                <option value="en">{t("admin.impLanguageEN")}</option>
                <option value="es">{t("admin.impLanguageES")}</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            disabled={!title.trim() || create.isPending}
            onClick={() => create.mutate()}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            <Plus size={15} /> {create.isPending ? "Criando…" : "Criar rascunho"}
          </button>
          {msg && <p className="text-sm font-semibold text-emerald-700">{msg}</p>}
        </div>
      )}
    </section>
  );
}

/**
 * Edição do rascunho importado (antes de publicar): título, preço,
 * descrição, fotos, mercado e idioma. Produto já publicado é editado na
 * Vitrine, não aqui — o servidor recusa editar rascunho publicado.
 */
function ImportedDraftEditor({ pin, product }: { pin: string; product: ImportedAdmin }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(product.title);
  const [price, setPrice] = useState(String(product.priceCents / 100));
  const [description, setDescription] = useState(product.description);
  // Página em inglês do rascunho (gerada na importação, editável aqui).
  const [titleEn, setTitleEn] = useState(product.titleEn ?? "");
  const [descriptionEn, setDescriptionEn] = useState(product.descriptionEn ?? "");
  const [priceUsd, setPriceUsd] = useState(
    product.priceUsdCents > 0 ? String(product.priceUsdCents / 100) : "",
  );
  const [photos, setPhotos] = useState<string[]>(product.photos);
  const [market, setMarket] = useState<"br" | "intl" | "both">(
    product.market === "intl" || product.market === "both" ? product.market : "br",
  );
  const [language, setLanguage] = useState<"auto" | "en" | "es">(
    product.language === "en" || product.language === "es" ? product.language : "auto",
  );
  const [msg, setMsg] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.updateImported({
        pin,
        id: product.id,
        title: title.trim(),
        priceCents: Math.round(Number(price.replace(",", ".")) * 100) || 0,
        description: description.trim(),
        photos: photos.filter((u) => u.trim().length > 0),
        market,
        language,
        titleEn: titleEn.trim(),
        descriptionEn: descriptionEn.trim(),
        priceUsdCents:
          Math.round(Number(priceUsd.replace(",", ".")) * 100) || 0,
      }),
    onSuccess: () => {
      setMsg("Rascunho atualizado.");
      void queryClient.invalidateQueries({ queryKey: ["admin-imported"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar o rascunho."),
  });
  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--border)] px-4 text-sm font-extrabold text-[var(--accent)]"
      >
        <ChevronDown size={16} className={open ? "rotate-180" : ""} />
        Editar rascunho
      </button>
      {open && (
        <div className="mt-3 space-y-3 rounded-xl bg-[var(--space-surface-alt)] p-4">
          <div>
            <label htmlFor={`draft-title-${product.id}`} className={labelCls}>Título</label>
            <input id={`draft-title-${product.id}`} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={`draft-price-${product.id}`} className={labelCls}>Preço (R$)</label>
              <input id={`draft-price-${product.id}`} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className={inputCls} />
            </div>
            <div>
              <label htmlFor={`draft-market-${product.id}`} className={labelCls}>Mercado</label>
              <select id={`draft-market-${product.id}`} value={market} onChange={(e) => setMarket(e.target.value as "br" | "intl" | "both")} className={inputCls}>
                <option value="br">Brasil</option>
                <option value="intl">Internacional</option>
                <option value="both">Ambos</option>
              </select>
            </div>
            <div>
              <label htmlFor={`draft-lang-${product.id}`} className={labelCls}>Idioma</label>
              <select id={`draft-lang-${product.id}`} value={language} onChange={(e) => setLanguage(e.target.value as "auto" | "en" | "es")} className={inputCls}>
                <option value="auto">Automático</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor={`draft-desc-${product.id}`} className={labelCls}>Descrição</label>
            <textarea id={`draft-desc-${product.id}`} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputCls} />
          </div>
          <div className="rounded-xl border border-[var(--border)] p-3">
            <p className="text-sm font-extrabold">Página em inglês (vender na gringa)</p>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              Gerada na importação. Revise a tradução e o preço em dólar —
              visitante de fora do Brasil vê esta versão, com PayPal.
            </p>
            <div className="mt-2 space-y-3">
              <div>
                <label htmlFor={`draft-title-en-${product.id}`} className={labelCls}>Título em inglês</label>
                <input id={`draft-title-en-${product.id}`} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor={`draft-desc-en-${product.id}`} className={labelCls}>Descrição em inglês</label>
                <textarea id={`draft-desc-en-${product.id}`} value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} rows={3} className={inputCls} />
              </div>
              <div>
                <label htmlFor={`draft-price-usd-${product.id}`} className={labelCls}>Preço em dólar (US$)</label>
                <input id={`draft-price-usd-${product.id}`} value={priceUsd} onChange={(e) => setPriceUsd(e.target.value)} inputMode="decimal" placeholder="Ex.: 25.98" className={`${inputCls} max-w-[160px]`} />
                <p className="mt-1 text-xs text-[var(--dim)]">Vazio/zero = converter do preço em R$ pela taxa do dólar do Admin.</p>
              </div>
            </div>
          </div>
          <div>
            <span className={labelCls}>Fotos ({photos.length})</span>
            <ImageListEditor pin={pin} values={photos} onChange={setPhotos} idPrefix={`draft-photos-${product.id}`} />
          </div>
          <button
            type="button"
            disabled={!title.trim() || save.isPending}
            onClick={() => save.mutate()}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            <Save size={15} /> Salvar rascunho
          </button>
          {msg && <p className="text-sm font-semibold text-emerald-700">{msg}</p>}
        </div>
      )}
    </div>
  );
}

type ImportedAdmin = ApiResponse<typeof api, "listImported">["products"][number];

function ImportsPanel({ pin, onNavigate }: { pin: string; onNavigate?: (tab: AdminTab) => void }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  // Mercado e idioma da importação: decidem em qual vitrine o produto
  // aparece e em que idioma sai a página de vendas dele.
  const [impMarket, setImpMarket] = useState<"br" | "intl" | "both">("both");
  // Editor visual: importar já abre a página clonada montada e editável
  // bloco a bloco; clicar num produto da lista abre a mesma página.
  const [openVisualId, setOpenVisualId] = useState<number | null>(null);
  const [impLanguage, setImpLanguage] = useState<"auto" | "en" | "es">("auto");
  const list = useQuery({
    queryKey: ["admin-imported", pin],
    queryFn: () => api.listImported({ pin }),
  });
  const imp = useMutation({
    mutationFn: (u: string) =>
      api.importProduct({ pin, url: u, market: impMarket, language: impLanguage }),
    onSuccess: (r) => {
      setMsg(
        `Produto importado de ${r.product.supplier === "aliexpress" ? "AliExpress" : r.product.supplier === "cj" ? "CJ Dropshipping" : r.product.supplier === "dropi" ? "Dropi" : "link"}: “${r.product.title}”. ${r.product.note}`,
      );
      setUrl("");
      void queryClient.invalidateQueries({ queryKey: ["admin-imported"] });
      // Clonou: abre direto a página de vendas montada, editável
      // clicando nos blocos (formato Shopify).
      if (r.product.status !== "publicado") setOpenVisualId(r.product.id);
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao importar o produto."),
  });
  const publish = useMutation({
    mutationFn: (id: number) => api.publishImported({ pin, id }),
    onSuccess: (r) => {
      setMsg(
        `Produto publicado na vitrine com página própria: endereço da loja + #/produto/${r.slug}. A página da escova não foi alterada.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-imported"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["store"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao publicar."),
  });
  const del = useMutation({
    mutationFn: (id: number) => api.deleteImported({ pin, id }),
    onSuccess: () => {
      setMsg("Produto importado excluído.");
      void queryClient.invalidateQueries({ queryKey: ["admin-imported"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao excluir."),
  });
  const supplierLabel = (p: ImportedAdmin) =>
    p.supplier === "aliexpress"
      ? "AliExpress"
      : p.supplier === "cj"
        ? "CJ Dropshipping"
        : p.supplier === "dropi"
          ? "Dropi"
          : "Link externo";

  return (
    <div className="space-y-4">
      <section className={sectionCls}>
        <h2 className={`${h2Cls} flex items-center gap-2`}>
          <Download size={20} className="text-[var(--accent)]" /> {t("admin.impTitle")}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {t("admin.impSub")}
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="imp-url" className="sr-only">{t("admin.impUrlLabel")}</label>
          <input {...FIELDS.importProduct.url}
            id="imp-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={t("admin.impUrlPh")}
            className={`${inputCls} flex-1`}
          />
          <button
            type="button"
            disabled={!url.trim() || imp.isPending}
            onClick={() => imp.mutate(url.trim())}
            className="font-display flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 font-extrabold text-white disabled:opacity-50"
          >
            <Download size={18} /> {imp.isPending ? t("admin.impImporting") : t("admin.impImport")}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="imp-market" className={labelCls}>{t("admin.impMarket")}</label>
            <select
              id="imp-market"
              value={impMarket}
              onChange={(e) => setImpMarket(e.target.value as "br" | "intl" | "both")}
              className={inputCls}
            >
              <option value="br">{t("admin.impMarketBR")}</option>
              <option value="intl">{t("admin.impMarketIntl")}</option>
              <option value="both">{t("admin.impMarketBoth")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="imp-lang" className={labelCls}>{t("admin.impLanguage")}</label>
            <select
              id="imp-lang"
              value={impLanguage}
              onChange={(e) => setImpLanguage(e.target.value as "auto" | "en" | "es")}
              className={inputCls}
            >
              <option value="auto">{t("admin.impLanguageAuto")}</option>
              <option value="en">{t("admin.impLanguageEN")}</option>
              <option value="es">{t("admin.impLanguageES")}</option>
            </select>
            <p className="mt-1 text-xs text-[var(--dim)]">{t("admin.impLanguageNote")}</p>
          </div>
        </div>
        {msg && (
          <p className="mt-3 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm font-semibold">
            {msg}
          </p>
        )}
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          {t("admin.impNote")}
        </p>
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
          Mídia enviada pelo Admin fica guardada no banco de dados (Neon) e persiste após recarregar, redeploy e restart — fotos, GIFs animados e vídeos curtos. O limite do plano gratuito do Neon é 1 GB por projeto: vídeos muito grandes ou em grande quantidade podem encher o banco.
        </p>
      </section>

      <ManualProductForm pin={pin} />

      <section className={sectionCls}>
        <h2 className={h2Cls}>{t("admin.impListTitle")}</h2>
        {list.isPending && <p className="py-4 text-[var(--dim)]">{t("admin.impLoading")}</p>}
        {list.isError && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {t("admin.impError")}
          </p>
        )}
        {list.data && list.data.products.length === 0 && (
          <p className="mt-2 text-sm text-[var(--dim)]">
            {t("admin.impEmpty")}
          </p>
        )}
        <div className="mt-4 space-y-3">
          {list.data?.products.map((p) => (
            <article key={p.id} className="rounded-xl border border-[var(--border)] p-4">
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (p.status !== "publicado") setOpenVisualId(p.id);
                  }}
                  aria-label={`Abrir página editável de ${p.title}`}
                  className="shrink-0"
                >
                  {p.photos[0] ? (
                    <img src={p.photos[0]} alt="" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-lg bg-[var(--space-surface-alt)] text-[var(--dim)]">
                      <Download size={22} />
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (p.status !== "publicado") setOpenVisualId(p.id);
                    }}
                    className="text-left"
                  >
                    <span className="line-clamp-2 font-display font-extrabold leading-snug">{p.title}</span>
                  </button>
                  <p className="mt-0.5 text-sm text-[var(--dim)]">
                    {supplierLabel(p)} ·{" "}
                    {p.priceCents > 0 ? fmtBRL(p.priceCents) : t("admin.impPriceMissing")} ·{" "}
                    {t("admin.impPhotos", { n: p.photos.length })}
                    {p.specs.length > 0 ? ` · ${t("admin.impSpecs", { n: p.specs.length })}` : ""}
                    {p.importedReviews.length > 0 ? ` · ${t("admin.impImportedReviews", { n: p.importedReviews.length })}` : ""}
                    {p.reviewsCount > 0 ? ` · ${t("admin.impReviews", { n: p.reviewsCount, r: p.rating || "—" })}` : ""}
                    {" "}·{" "}
                    <span className={p.status === "publicado" ? "font-bold text-emerald-600" : ""}>
                      {p.status === "publicado" ? t("admin.impPublishedTag") : t("admin.impWaitingTag")}
                    </span>
                    {" "}·{" "}
                    <span className="font-semibold">
                      {p.market === "intl"
                        ? t("common.marketIntl")
                        : p.market === "both"
                          ? t("common.marketBoth")
                          : t("common.marketBR")}
                    </span>
                    {" "}·{" "}
                    {p.language === "en"
                      ? "English"
                      : p.language === "es"
                        ? "Español"
                        : t("admin.langAuto")}
                  </p>
                  {p.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{p.description}</p>
                  )}
                  {p.note && <p className="mt-1 text-xs text-[var(--dim)]">{p.note}</p>}
                  <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 block truncate text-xs font-semibold text-[var(--accent)]">
                    {p.sourceUrl}
                  </a>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {p.status !== "publicado" && (
                  <button
                    type="button"
                    onClick={() => setOpenVisualId(p.id)}
                    className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white"
                  >
                    <Pencil size={16} /> Abrir página editável
                  </button>
                )}
                <button
                  type="button"
                  disabled={publish.isPending}
                  onClick={() => publish.mutate(p.id)}
                  className="font-display flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-extrabold text-white disabled:opacity-50"
                >
                  <Rocket size={16} /> {t("admin.impPublish")}
                </button>
                <button
                  type="button"
                  aria-label={t("admin.impDeleteAria", { title: p.title })}
                  onClick={() => del.mutate(p.id)}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-red-200 text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--dim)]">
                {t("admin.impPublishNote")}
              </p>
              {p.status !== "publicado" && <ImportedDraftEditor pin={pin} product={p} />}
            </article>
          ))}
        </div>
      </section>

      <section className={sectionCls}>
        <h2 className={h2Cls}>Editar páginas dos produtos</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A edição bloco a bloco estilo Shopify agora fica na aba própria
          “Páginas editáveis”, com busca por nome, sem precisar rolar esta
          tela até o fim.
        </p>
        <button
          type="button"
          onClick={() => onNavigate?.("pages")}
          className="font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-base font-extrabold text-white sm:w-auto"
        >
          <Pencil size={18} /> Abrir Páginas editáveis
        </button>
      </section>

      {openVisualId != null &&
        (() => {
          const draft = list.data?.products.find(
            (x) => x.id === openVisualId && x.status !== "publicado",
          );
          if (!draft) return null;
          const saveDraft = async (raw: VisualProductData) => {
            const d = cleanVisual(raw);
            await api.updateImported({
              pin,
              id: draft.id,
              title: d.title || draft.title,
              priceCents: d.priceCents,
              compareAtCents: d.compareAtCents,
              description: d.description,
              photos: d.photos,
              market: d.market,
              language: d.language,
              specs: d.specs,
              descriptionImage: d.descriptionImage,
              beforeAfter: d.beforeAfter,
              importedReviews: d.importedReviews,
              subtitle: d.subtitle,
              category: d.category,
              videoUrl: d.videoUrl,
              variations: d.variations,
              descriptionBlocks: d.descriptionBlocks,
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
            void queryClient.invalidateQueries({
              queryKey: ["admin-imported"],
            });
          };
          return (
            <VisualEditor
              key={draft.id}
              heading="Página editável do produto clonado"
              note="Confira preço e título, troque fotos com logomarca de outra loja e publique quando estiver pronto."
              initial={visualFromSource(draft)}
              caps={ADMIN_VISUAL_CAPS}
              upload={{ kind: "admin", pin }}
              onSave={saveDraft}
              publishLabel="Salvar e publicar na vitrine"
              onPublish={async (d) => {
                await saveDraft(d);
                const r = await api.publishImported({ pin, id: draft.id });
                void queryClient.invalidateQueries({
                  queryKey: ["admin-imported"],
                });
                void queryClient.invalidateQueries({
                  queryKey: ["admin-catalog"],
                });
                void queryClient.invalidateQueries({ queryKey: ["store"] });
                setOpenVisualId(null);
                setMsg(
                  `Produto publicado na vitrine com página própria: endereço da loja + #/produto/${r.slug}.`,
                );
                return `Publicado ✓ Página no ar em #/produto/${r.slug}`;
              }}
              onClose={() => setOpenVisualId(null)}
            />
          );
        })()}
    </div>
  );
}

type CatalogAdmin = ApiResponse<typeof api, "listCatalogAdmin">["products"][number];

function CatalogRowEditor({ pin, product, index, total }: { pin: string; product: CatalogAdmin; index: number; total: number }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(product.title);
  const [price, setPrice] = useState(String(product.priceCents / 100));
  const [compareAt, setCompareAt] = useState(String(product.compareAtCents / 100));
  const [active, setActive] = useState(product.active);
  const [market, setMarket] = useState<"br" | "intl" | "both">(
    product.market === "intl" || product.market === "both" ? product.market : "br",
  );
  const [language, setLanguage] = useState<"auto" | "en" | "es">(
    product.language === "en" || product.language === "es" ? product.language : "auto",
  );
  const [msg, setMsg] = useState("");
  // Edição da página do produto (seção expansível): descrição, fotos,
  // imagem de descrição, Antes/Depois e características — tudo só deste
  // produto, sem tocar na escova nem em outros produtos.
  const [editing, setEditing] = useState(false);
  // Editor visual: clicar no produto abre a página montada editável.
  const [visualOpen, setVisualOpen] = useState(false);
  const [subtitle, setSubtitle] = useState(product.subtitle);
  const [description, setDescription] = useState(product.description);
  // Página em inglês (gerada na importação, editável aqui) + preço em dólar.
  const [titleEn, setTitleEn] = useState(product.titleEn ?? "");
  const [subtitleEn, setSubtitleEn] = useState(product.subtitleEn ?? "");
  const [descriptionEn, setDescriptionEn] = useState(product.descriptionEn ?? "");
  const [priceUsd, setPriceUsd] = useState(
    product.priceUsdCents > 0 ? String(product.priceUsdCents / 100) : "",
  );
  const [compareAtUsd, setCompareAtUsd] = useState(
    product.compareAtUsdCents > 0 ? String(product.compareAtUsdCents / 100) : "",
  );
  const [photos, setPhotos] = useState<string[]>(product.photos);
  const [descriptionImage, setDescriptionImage] = useState(product.descriptionImage);
  const [beforeUrl, setBeforeUrl] = useState(product.beforeAfter?.before ?? "");
  const [afterUrl, setAfterUrl] = useState(product.beforeAfter?.after ?? "");
  const [specs, setSpecs] = useState<{ label: string; value: string }[]>(product.specs);
  const [newSpecLabel, setNewSpecLabel] = useState("");
  const [newSpecValue, setNewSpecValue] = useState("");
  // Edição manual completa: selos/badges, categoria, vídeo, frete grátis,
  // desconto por quantidade próprio, variações, descrição em blocos,
  // comissão por produto e avaliações do fornecedor — tudo só deste
  // produto, sem tocar na escova nem em outros produtos.
  const [badges, setBadges] = useState<string[]>(product.badges ?? []);
  const [newBadge, setNewBadge] = useState("");
  const [category, setCategory] = useState(product.category ?? "");
  const [videoUrl, setVideoUrl] = useState(product.videoUrl ?? "");
  const [freeShipping, setFreeShipping] = useState(product.freeShipping ?? false);
  const [tiers, setTiers] = useState<{ minQty: number; percent: number }[]>(
    (product.quantityTiers ?? []).length > 0
      ? product.quantityTiers
      : [
          { minQty: 1, percent: 0 },
          { minQty: 2, percent: 10 },
          { minQty: 3, percent: 20 },
        ],
  );
  const [variations, setVariations] = useState<
    { name: string; options: { label: string; priceDeltaCents: number; photo: string }[] }[]
  >(product.variations ?? []);
  const [blocks, setBlocks] = useState<{ type: "heading" | "text" | "image" | "video"; content: string }[]>(
    (product.descriptionBlocks ?? []) as { type: "heading" | "text" | "image" | "video"; content: string }[],
  );
  const [commissionType, setCommissionType] = useState<"percent" | "fixed">(
    product.commissionType === "fixed" ? "fixed" : "percent",
  );
  const [commissionValue, setCommissionValue] = useState(
    product.commissionType === "fixed"
      ? String((product.commissionValue ?? 0) / 100)
      : String(product.commissionValue ?? 0),
  );
  const [importedReviews, setImportedReviews] = useState<
    { name: string; rating: number; title?: string; body: string; titleEn?: string; bodyEn?: string; titleEs?: string; bodyEs?: string; photoUrl: string; videoUrl: string; date: string }[]
  >(product.importedReviews ?? []);
  // O mesmo produto pode aparecer nas duas seções da vitrine (mercado
  // "both"): quando a lista recarrega depois de um salvamento, o
  // formulário acompanha os valores novos em vez de ficar com os antigos.
  useEffect(() => {
    setTitle(product.title);
    setPrice(String(product.priceCents / 100));
    setCompareAt(String(product.compareAtCents / 100));
    setActive(product.active);
    setMarket(product.market === "intl" || product.market === "both" ? product.market : "br");
    setLanguage(product.language === "en" || product.language === "es" ? product.language : "auto");
    setSubtitle(product.subtitle);
    setDescription(product.description);
    setTitleEn(product.titleEn ?? "");
    setSubtitleEn(product.subtitleEn ?? "");
    setDescriptionEn(product.descriptionEn ?? "");
    setPriceUsd(product.priceUsdCents > 0 ? String(product.priceUsdCents / 100) : "");
    setCompareAtUsd(
      product.compareAtUsdCents > 0 ? String(product.compareAtUsdCents / 100) : "",
    );
    setPhotos(product.photos);
    setDescriptionImage(product.descriptionImage);
    setBeforeUrl(product.beforeAfter?.before ?? "");
    setAfterUrl(product.beforeAfter?.after ?? "");
    setSpecs(product.specs);
    setBadges(product.badges ?? []);
    setCategory(product.category ?? "");
    setVideoUrl(product.videoUrl ?? "");
    setFreeShipping(product.freeShipping ?? false);
    setTiers(
      (product.quantityTiers ?? []).length > 0
        ? product.quantityTiers
        : [
            { minQty: 1, percent: 0 },
            { minQty: 2, percent: 10 },
            { minQty: 3, percent: 20 },
          ],
    );
    setVariations(product.variations ?? []);
    setBlocks(
      (product.descriptionBlocks ?? []) as { type: "heading" | "text" | "image" | "video"; content: string }[],
    );
    setCommissionType(product.commissionType === "fixed" ? "fixed" : "percent");
    setCommissionValue(
      product.commissionType === "fixed"
        ? String((product.commissionValue ?? 0) / 100)
        : String(product.commissionValue ?? 0),
    );
    setImportedReviews(product.importedReviews ?? []);
  }, [product]);
  const move = useMutation({
    mutationFn: (direction: "up" | "down") =>
      api.moveCatalogProduct({ pin, id: product.id, direction }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao mudar a ordem."),
  });
  const save = useMutation({
    mutationFn: () =>
      api.updateCatalogProduct({
        pin,
        id: product.id,
        title: title.trim(),
        priceCents: Math.round(Number(price.replace(",", ".")) * 100) || 0,
        compareAtCents: Math.round(Number(compareAt.replace(",", ".")) * 100) || 0,
        active,
        market,
        language,
        subtitle: subtitle.trim(),
        description: description.trim(),
        titleEn: titleEn.trim(),
        subtitleEn: subtitleEn.trim(),
        descriptionEn: descriptionEn.trim(),
        priceUsdCents:
          Math.round(Number(priceUsd.replace(",", ".")) * 100) || 0,
        compareAtUsdCents:
          Math.round(Number(compareAtUsd.replace(",", ".")) * 100) || 0,
        photos: photos.filter((u) => u.trim().length > 0),
        descriptionImage: descriptionImage.trim(),
        beforeAfter:
          beforeUrl.trim() || afterUrl.trim()
            ? { before: beforeUrl.trim(), after: afterUrl.trim() }
            : { before: "", after: "" },
        specs: specs.filter((s) => s.label.trim() && s.value.trim()),
        badges: badges.map((b) => b.trim()).filter(Boolean).slice(0, 10),
        category: category.trim(),
        videoUrl: videoUrl.trim(),
        freeShipping,
        // Desconto por quantidade próprio: faixas com % maior que 0 e
        // quantidade mínima maior que 1; vazio = usa o desconto global
        // da loja (1/2/3 unidades). A faixa de 1 unidade fica 0%.
        quantityTiers: tiers
          .filter((tr) => tr.minQty >= 1 && tr.percent >= 0)
          .map((tr) => ({ minQty: Math.round(tr.minQty), percent: Math.round(tr.percent) }))
          .slice(0, 10),
        variations: variations
          .filter((v) => v.name.trim() && v.options.length > 0)
          .map((v) => ({
            name: v.name.trim(),
            options: v.options
              .filter((o) => o.label.trim())
              .map((o) => ({
                label: o.label.trim(),
                priceDeltaCents: Math.round(Number(o.priceDeltaCents) || 0),
                photo: o.photo.trim(),
              })),
          }))
          .slice(0, 10),
        descriptionBlocks: blocks
          .filter((b) => b.content.trim())
          .map((b) => ({ type: b.type, content: b.content.trim() }))
          .slice(0, 60),
        commissionType,
        // Comissão fixa é digitada em R$ e guardada em centavos; % é o
        // número direto. 0 = sem comissão por produto (vale a % do afiliado).
        commissionValue:
          commissionType === "fixed"
            ? Math.round(Number(String(commissionValue).replace(",", ".")) * 100) || 0
            : Math.round(Number(commissionValue) || 0),
        importedReviews: importedReviews
          .filter((r) => r.name.trim() && r.body.trim())
          .map((r) => ({
            name: r.name.trim(),
            rating: Math.min(5, Math.max(1, Math.round(r.rating) || 5)),
            body: r.body.trim(),
            photoUrl: r.photoUrl.trim(),
            videoUrl: r.videoUrl.trim(),
            date: r.date.trim(),
          }))
          .slice(0, 50),
      }),
    onSuccess: () => {
      setMsg("Produto da vitrine atualizado.");
      void queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao salvar."),
  });
  const del = useMutation({
    mutationFn: () => api.deleteCatalogProduct({ pin, id: product.id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Erro ao excluir."),
  });
  return (
    <article className="rounded-xl border border-[var(--border)] p-4">
      <div className="flex gap-3">
        {product.photos[0] ? (
          <button
            type="button"
            onClick={() => setVisualOpen(true)}
            aria-label={`Abrir página editável de ${product.title}`}
            className="shrink-0"
          >
            <img src={product.photos[0]} alt="" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <label htmlFor={`cat-title-${product.id}`} className="sr-only">Título do produto {product.title}</label>
          <input {...FIELDS.updateCatalogProduct.title} id={`cat-title-${product.id}`} value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputCls} font-display font-extrabold`} />
          <p className="mt-1 text-xs text-[var(--dim)]">
            Página própria: <strong>#/produto/{product.slug}</strong>
            {product.supplier ? ` · ${product.supplier}` : ""}
            {product.reviewsCount > 0 ? ` · ${product.reviewsCount} avaliações no fornecedor (nota ${product.rating || "—"})` : ""}
            {" "}· {product.photos.length} foto(s)
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={`cat-price-${product.id}`} className={labelCls}>Preço base (R$)</label>
          <input id={`cat-price-${product.id}`} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" className={`${inputCls} max-w-[130px]`} />
        </div>
        <div>
          <label htmlFor={`cat-compare-${product.id}`} className={labelCls}>Preço “de” (R$)</label>
          <input id={`cat-compare-${product.id}`} value={compareAt} onChange={(e) => setCompareAt(e.target.value)} inputMode="decimal" className={`${inputCls} max-w-[130px]`} />
        </div>
        <div>
          <label htmlFor={`cat-market-${product.id}`} className={labelCls}>{t("admin.marketLabel")}</label>
          <select
            id={`cat-market-${product.id}`}
            value={market}
            onChange={(e) => setMarket(e.target.value as "br" | "intl" | "both")}
            className={`${inputCls} max-w-[210px]`}
          >
            <option value="br">{t("admin.impMarketBR")}</option>
            <option value="intl">{t("admin.impMarketIntl")}</option>
            <option value="both">{t("admin.impMarketBoth")}</option>
          </select>
        </div>
        <div>
          <label htmlFor={`cat-lang-${product.id}`} className={labelCls}>{t("admin.langLabel")}</label>
          <select
            id={`cat-lang-${product.id}`}
            value={language}
            onChange={(e) => setLanguage(e.target.value as "auto" | "en" | "es")}
            className={`${inputCls} max-w-[190px]`}
          >
            <option value="auto">{t("admin.impLanguageAuto")}</option>
            <option value="en">{t("admin.impLanguageEN")}</option>
            <option value="es">{t("admin.impLanguageES")}</option>
          </select>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
          Ativo na vitrine
        </label>
        <span className="flex items-center gap-1" role="group" aria-label="Ordem na vitrine">
          <button
            type="button"
            disabled={index === 0 || move.isPending}
            onClick={() => move.mutate("up")}
            aria-label={`Subir ${product.title} na vitrine`}
            title="Subir na vitrine"
            className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[var(--border)] text-[var(--dim)] disabled:opacity-40"
          >
            <ArrowUp size={18} />
          </button>
          <button
            type="button"
            disabled={index >= total - 1 || move.isPending}
            onClick={() => move.mutate("down")}
            aria-label={`Descer ${product.title} na vitrine`}
            title="Descer na vitrine"
            className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[var(--border)] text-[var(--dim)] disabled:opacity-40"
          >
            <ArrowDown size={18} />
          </button>
        </span>
        <button
          type="button"
          disabled={!title.trim() || save.isPending}
          onClick={() => save.mutate()}
          className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
        >
          <Save size={15} /> Salvar
        </button>
        <button
          type="button"
          onClick={() => setVisualOpen(true)}
          className="font-display flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-base font-extrabold text-white sm:w-auto"
        >
          <Pencil size={18} /> Abrir página editável
        </button>
        <button
          type="button"
          onClick={() => go(`#/produto/${product.slug}`)}
          className="flex min-h-11 items-center rounded-full border-2 border-[var(--accent)] px-4 font-display text-sm font-extrabold text-[var(--accent)]"
        >
          Ver página
        </button>
        <button
          type="button"
          aria-label={`Excluir ${product.title} da vitrine`}
          onClick={() => del.mutate()}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-red-200 text-red-600"
        >
          <Trash2 size={16} />
        </button>
      </div>
      <div className="mt-3">
        <button
          type="button"
          aria-expanded={editing}
          onClick={() => setEditing((v) => !v)}
          className="flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--border)] px-4 text-sm font-extrabold text-[var(--accent)]"
        >
          <ChevronDown size={16} className={editing ? "rotate-180" : ""} />
          {t("admin.catEditPage")}
        </button>
      </div>
      {editing && (
        <div className="mt-4 space-y-4 rounded-xl bg-[var(--space-surface-alt)] p-4">
          <div>
            <label htmlFor={`cat-sub-${product.id}`} className={labelCls}>{t("admin.catSubtitle")}</label>
            <input id={`cat-sub-${product.id}`} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor={`cat-desc-${product.id}`} className={labelCls}>{t("admin.catDescription")}</label>
            <textarea id={`cat-desc-${product.id}`} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls} />
          </div>
          <div className="rounded-xl border border-[var(--border)] p-3">
            <p className="text-sm font-extrabold">Página em inglês (vender na gringa)</p>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              Visitante de fora do Brasil vê esta versão, com preço em dólar
              e PayPal. Características, variações e blocos em inglês foram
              gerados na importação junto com estes textos.
            </p>
            <div className="mt-2 space-y-3">
              <div>
                <label htmlFor={`cat-title-en-${product.id}`} className={labelCls}>Título em inglês</label>
                <input id={`cat-title-en-${product.id}`} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor={`cat-sub-en-${product.id}`} className={labelCls}>Subtítulo em inglês</label>
                <input id={`cat-sub-en-${product.id}`} value={subtitleEn} onChange={(e) => setSubtitleEn(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor={`cat-desc-en-${product.id}`} className={labelCls}>Descrição em inglês</label>
                <textarea id={`cat-desc-en-${product.id}`} value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} rows={4} className={inputCls} />
              </div>
              <div className="flex flex-wrap gap-3">
                <div>
                  <label htmlFor={`cat-price-usd-${product.id}`} className={labelCls}>Preço em dólar (US$)</label>
                  <input id={`cat-price-usd-${product.id}`} value={priceUsd} onChange={(e) => setPriceUsd(e.target.value)} inputMode="decimal" placeholder="Ex.: 25.98" className={`${inputCls} max-w-[150px]`} />
                </div>
                <div>
                  <label htmlFor={`cat-compare-usd-${product.id}`} className={labelCls}>Preço “de” em dólar (US$)</label>
                  <input id={`cat-compare-usd-${product.id}`} value={compareAtUsd} onChange={(e) => setCompareAtUsd(e.target.value)} inputMode="decimal" placeholder="Ex.: 49.98" className={`${inputCls} max-w-[170px]`} />
                </div>
              </div>
              <p className="text-xs text-[var(--dim)]">Preço em dólar vazio/zero = converter do preço em R$ pela taxa do dólar do Admin.</p>
            </div>
          </div>
          <div>
            <span className={labelCls}>{t("admin.catPhotos")} ({photos.length})</span>
            <ImageListEditor pin={pin} values={photos} onChange={setPhotos} idPrefix={`cat-photos-${product.id}`} />
          </div>
          <div>
            <label htmlFor={`cat-descimg-${product.id}`} className={labelCls}>{t("admin.catDescImage")}</label>
            <div className="mt-1 flex flex-wrap gap-2">
              {descriptionImage ? (
                <span className="relative">
                  <img src={resolveMedia(descriptionImage)} alt="Imagem da descrição" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />
                  <button
                    type="button"
                    aria-label="Remover imagem da descrição"
                    onClick={() => setDescriptionImage("")}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white"
                  >
                    <X size={13} />
                  </button>
                </span>
              ) : null}
            </div>
            <input id={`cat-descimg-${product.id}`} value={descriptionImage} onChange={(e) => setDescriptionImage(e.target.value)} placeholder={t("admin.catDescImagePh")} className={inputCls} />
            <ImagePicker pin={pin} multiple={false} idPrefix={`cat-descimg-pick-${product.id}`} onAdd={(urls) => { if (urls[0]) setDescriptionImage(urls[0]); }} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className={labelCls}>{t("admin.catBefore")}</span>
              {beforeUrl ? (
                <img src={resolveMedia(beforeUrl)} alt="Antes" className="mt-1 h-24 w-24 rounded-lg object-cover" loading="lazy" />
              ) : null}
              <input value={beforeUrl} onChange={(e) => setBeforeUrl(e.target.value)} placeholder="https://…" className={`${inputCls} mt-1`} />
              <ImagePicker pin={pin} multiple={false} idPrefix={`cat-before-pick-${product.id}`} onAdd={(urls) => { if (urls[0]) setBeforeUrl(urls[0]); }} />
            </div>
            <div>
              <span className={labelCls}>{t("admin.catAfter")}</span>
              {afterUrl ? (
                <img src={resolveMedia(afterUrl)} alt="Depois" className="mt-1 h-24 w-24 rounded-lg object-cover" loading="lazy" />
              ) : null}
              <input value={afterUrl} onChange={(e) => setAfterUrl(e.target.value)} placeholder="https://…" className={`${inputCls} mt-1`} />
              <ImagePicker pin={pin} multiple={false} idPrefix={`cat-after-pick-${product.id}`} onAdd={(urls) => { if (urls[0]) setAfterUrl(urls[0]); }} />
            </div>
          </div>
          <div>
            <span className={labelCls}>{t("admin.catSpecs")} ({specs.length})</span>
            <ul className="mt-1 space-y-2">
              {specs.map((s, i) => (
                <li key={i} className="flex items-center gap-2">
                  <input
                    aria-label={t("admin.catSpecLabel")}
                    value={s.label}
                    onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    className={`${inputCls} max-w-[180px]`}
                  />
                  <input
                    aria-label={t("admin.catSpecValue")}
                    value={s.value}
                    onChange={(e) => setSpecs(specs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                    className={`${inputCls} flex-1`}
                  />
                  <button
                    type="button"
                    aria-label={`Remover característica ${s.label}`}
                    onClick={() => setSpecs(specs.filter((_, j) => j !== i))}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <input
                value={newSpecLabel}
                onChange={(e) => setNewSpecLabel(e.target.value)}
                placeholder={t("admin.catSpecLabel")}
                className={`${inputCls} max-w-[180px]`}
              />
              <input
                value={newSpecValue}
                onChange={(e) => setNewSpecValue(e.target.value)}
                placeholder={t("admin.catSpecValue")}
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                disabled={!newSpecLabel.trim() || !newSpecValue.trim()}
                onClick={() => {
                  setSpecs([...specs, { label: newSpecLabel.trim(), value: newSpecValue.trim() }]);
                  setNewSpecLabel("");
                  setNewSpecValue("");
                }}
                className="font-display flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
              >
                <Plus size={15} /> {t("admin.catAddSpec")}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`cat-category-${product.id}`} className={labelCls}>Categoria</label>
              <input id={`cat-category-${product.id}`} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Ex.: Limpeza, Casa, Carro" className={inputCls} />
            </div>
            <div>
              <span className={labelCls}>Selos / badges</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {badges.map((b, i) => (
                  <span key={`${b}-${i}`} className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs font-extrabold text-white">
                    {b}
                    <button type="button" aria-label={`Remover selo ${b}`} onClick={() => setBadges(badges.filter((_, j) => j !== i))} className="flex h-4 w-4 items-center justify-center rounded-full bg-white/25">
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input value={newBadge} onChange={(e) => setNewBadge(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (newBadge.trim()) { setBadges([...badges, newBadge.trim()]); setNewBadge(""); } } }} placeholder="Ex.: Mais vendido" className={`${inputCls} flex-1`} />
                <button type="button" disabled={!newBadge.trim()} onClick={() => { setBadges([...badges, newBadge.trim()]); setNewBadge(""); }} className="font-display flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50">
                  <Plus size={15} /> Adicionar
                </button>
              </div>
            </div>
          </div>
          <div>
            <span className={labelCls}>Vídeo principal do produto</span>
            <VideoPicker pin={pin} value={videoUrl} onChange={setVideoUrl} idPrefix={`cat-video-${product.id}`} />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" checked={freeShipping} onChange={(e) => setFreeShipping(e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
            Frete grátis neste produto
          </label>
          <div>
            <span className={labelCls}>Desconto por quantidade (só este produto)</span>
            <p className="mt-0.5 text-xs text-[var(--dim)]">Deixe 0% nas três para usar o desconto global da loja (10% em 2 unidades, 20% em 3).</p>
            <div className="mt-2 space-y-2">
              {tiers.map((tr, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-[110px] text-sm font-semibold">{tr.minQty === 1 ? "1 unidade" : `${tr.minQty} unidades`}</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tr.minQty}
                    aria-label={`Quantidade mínima da faixa ${i + 1}`}
                    onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, minQty: Math.max(1, Number(e.target.value) || 1) } : x)))}
                    className={`${inputCls} max-w-[90px]`}
                  />
                  <span className="text-sm">un. ou mais →</span>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={tr.percent}
                    aria-label={`Desconto da faixa ${i + 1}`}
                    onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, percent: Math.max(0, Math.min(90, Number(e.target.value) || 0)) } : x)))}
                    className={`${inputCls} max-w-[90px]`}
                  />
                  <span className="text-sm font-semibold">% OFF</span>
                  <button type="button" aria-label={`Remover faixa ${i + 1}`} onClick={() => setTiers(tiers.filter((_, j) => j !== i))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600">
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setTiers([...tiers, { minQty: (tiers[tiers.length - 1]?.minQty ?? 1) + 1, percent: 0 }])} className="font-display mt-2 flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)]">
              <Plus size={15} /> Adicionar faixa
            </button>
          </div>
          <div>
            <span className={labelCls}>Variações (cor, voltagem, modelo, kit…)</span>
            <p className="mt-0.5 text-xs text-[var(--dim)]">Cada opção pode mudar o preço (acréscimo em R$; 0 = mesmo preço) e ter foto própria.</p>
            <div className="mt-2 space-y-3">
              {variations.map((v, vi) => (
                <div key={vi} className="rounded-xl border border-[var(--border)] bg-white/60 p-3">
                  <div className="flex items-center gap-2">
                    <input value={v.name} onChange={(e) => setVariations(variations.map((x, j) => (j === vi ? { ...x, name: e.target.value } : x)))} placeholder="Nome da variação (ex.: Cor)" className={`${inputCls} flex-1 font-semibold`} />
                    <button type="button" aria-label={`Remover variação ${v.name || vi + 1}`} onClick={() => setVariations(variations.filter((_, j) => j !== vi))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600">
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="mt-2 space-y-2">
                    {v.options.map((o, oi) => (
                      <div key={oi} className="flex flex-wrap items-center gap-2">
                        <input value={o.label} onChange={(e) => setVariations(variations.map((x, j) => (j === vi ? { ...x, options: x.options.map((y, k) => (k === oi ? { ...y, label: e.target.value } : y)) } : x)))} placeholder="Opção (ex.: Preto)" className={`${inputCls} min-w-[140px] flex-1`} />
                        <label className="flex items-center gap-1 text-sm font-semibold">
                          + R$
                          <input type="number" step="0.01" value={String((o.priceDeltaCents || 0) / 100)} onChange={(e) => setVariations(variations.map((x, j) => (j === vi ? { ...x, options: x.options.map((y, k) => (k === oi ? { ...y, priceDeltaCents: Math.round(Number(e.target.value.replace(",", ".")) * 100) || 0 } : y)) } : x)))} inputMode="decimal" className={`${inputCls} max-w-[100px]`} />
                        </label>
                        <button type="button" aria-label={`Remover opção ${o.label || oi + 1}`} onClick={() => setVariations(variations.map((x, j) => (j === vi ? { ...x, options: x.options.filter((_, k) => k !== oi) } : x)))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600">
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                    <button type="button" onClick={() => setVariations(variations.map((x, j) => (j === vi ? { ...x, options: [...x.options, { label: "", priceDeltaCents: 0, photo: "" }] } : x)))} className="font-display flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-extrabold text-[var(--accent)]">
                      <Plus size={14} /> Adicionar opção
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setVariations([...variations, { name: "", options: [{ label: "", priceDeltaCents: 0, photo: "" }] }])} className="font-display mt-2 flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)]">
              <Plus size={15} /> Adicionar variação
            </button>
          </div>
          <div>
            <span className={labelCls}>Descrição em blocos (textos, tópicos e mídias intercalados)</span>
            <div className="mt-2 space-y-3">
              {blocks.map((b, i) => (
                <div key={i} className="rounded-xl border border-[var(--border)] bg-white/60 p-3">
                  <div className="flex items-center gap-2">
                    <select value={b.type} onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, type: e.target.value as "heading" | "text" | "image" | "video" } : x)))} className={`${inputCls} max-w-[160px]`}>
                      <option value="heading">Título</option>
                      <option value="text">Texto / tópico</option>
                      <option value="image">Imagem / GIF</option>
                      <option value="video">Vídeo</option>
                    </select>
                    <span className="flex gap-1">
                      <button type="button" disabled={i === 0} aria-label={`Subir bloco ${i + 1}`} onClick={() => { const next = [...blocks]; const tmp = next[i - 1]; next[i - 1] = next[i]!; next[i] = tmp!; setBlocks(next); }} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30">
                        <ArrowUp size={14} />
                      </button>
                      <button type="button" disabled={i >= blocks.length - 1} aria-label={`Descer bloco ${i + 1}`} onClick={() => { const next = [...blocks]; const tmp = next[i + 1]; next[i + 1] = next[i]!; next[i] = tmp!; setBlocks(next); }} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30">
                        <ArrowDown size={14} />
                      </button>
                    </span>
                    <button type="button" aria-label={`Remover bloco ${i + 1}`} onClick={() => setBlocks(blocks.filter((_, j) => j !== i))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {b.type === "text" || b.type === "heading" ? (
                    <textarea value={b.content} onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))} rows={b.type === "heading" ? 1 : 3} placeholder={b.type === "heading" ? "Título do bloco" : "Texto do bloco — um tópico por linha"} className={`${inputCls} mt-2`} />
                  ) : b.type === "image" ? (
                    <div className="mt-2">
                      {b.content ? <img src={resolveMedia(b.content)} alt="Bloco" className="mb-2 max-h-[180px] rounded-lg object-contain" loading="lazy" /> : null}
                      <input value={b.content} onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, content: e.target.value } : x)))} placeholder="Link da imagem ou GIF: https://…" className={inputCls} />
                      <ImagePicker pin={pin} multiple={false} idPrefix={`cat-block-img-${product.id}-${i}`} onAdd={(urls) => { if (urls[0]) setBlocks(blocks.map((x, j) => (j === i ? { ...x, content: urls[0]! } : x))); }} />
                    </div>
                  ) : (
                    <div className="mt-2">
                      <VideoPicker pin={pin} value={b.content} onChange={(v) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, content: v } : x)))} idPrefix={`cat-block-video-${product.id}-${i}`} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setBlocks([...blocks, { type: "text", content: "" }])} className="font-display mt-2 flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)]">
              <Plus size={15} /> Adicionar bloco
            </button>
          </div>
          <div>
            <span className={labelCls}>Comissão do afiliado neste produto</span>
            <p className="mt-0.5 text-xs text-[var(--dim)]">Vale mais que a % geral do afiliado. 0 = sem comissão por produto (vale a % dele). O lucro do dono é calculado sozinho: total − taxa − ganho do afiliado.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select value={commissionType} onChange={(e) => setCommissionType(e.target.value as "percent" | "fixed")} className={`${inputCls} max-w-[180px]`}>
                <option value="percent">% da venda</option>
                <option value="fixed">Valor fixo (R$)</option>
              </select>
              <input type="number" min={0} step={commissionType === "fixed" ? "0.01" : "1"} value={commissionValue} onChange={(e) => setCommissionValue(e.target.value)} inputMode="decimal" aria-label={commissionType === "fixed" ? "Comissão fixa em reais" : "Comissão em porcentagem"} className={`${inputCls} max-w-[130px]`} />
              <span className="text-sm font-semibold">{commissionType === "fixed" ? "R$ por unidade vendida" : "% por venda"}</span>
            </div>
          </div>
          <div>
            <span className={labelCls}>Avaliações do produto ({importedReviews.length})</span>
            <div className="mt-2 space-y-3">
              {importedReviews.map((r, i) => (
                <div key={i} className="rounded-xl border border-[var(--border)] bg-white/60 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input value={r.name} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Nome do cliente" className={`${inputCls} min-w-[140px] flex-1`} />
                    <label className="flex items-center gap-1 text-sm font-semibold">
                      Nota
                      <select value={r.rating} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, rating: Number(e.target.value) } : x)))} className={inputCls}>
                        {[5, 4, 3, 2, 1].map((n) => (<option key={n} value={n}>{n} ★</option>))}
                      </select>
                    </label>
                    <input type="date" value={r.date} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} aria-label="Data da avaliação" className={inputCls} />
                    <button type="button" aria-label={`Remover avaliação de ${r.name || i + 1}`} onClick={() => setImportedReviews(importedReviews.filter((_, j) => j !== i))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600">
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <textarea value={r.body} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} rows={2} placeholder="Comentário do cliente" className={`${inputCls} mt-2`} />
                  <input value={r.title ?? ""} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} placeholder="Título da avaliação (opcional)" className={`${inputCls} mt-2`} />
                  <input value={r.titleEn ?? ""} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, titleEn: e.target.value } : x)))} placeholder="Título em inglês (tradução)" className={`${inputCls} mt-2`} />
                  <textarea value={r.bodyEn ?? ""} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, bodyEn: e.target.value } : x)))} rows={2} placeholder="Comentário em inglês (tradução da avaliação real)" className={`${inputCls} mt-2`} />
                  <input value={r.titleEs ?? ""} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, titleEs: e.target.value } : x)))} placeholder="Título em espanhol (tradução)" className={`${inputCls} mt-2`} />
                  <textarea value={r.bodyEs ?? ""} onChange={(e) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, bodyEs: e.target.value } : x)))} rows={2} placeholder="Comentário em espanhol (tradução da avaliação real)" className={`${inputCls} mt-2`} />
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-xs font-bold text-[var(--dim)]">Foto</span>
                      <ImagePicker pin={pin} multiple={false} idPrefix={`cat-rev-photo-${product.id}-${i}`} onAdd={(urls) => { if (urls[0]) setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, photoUrl: urls[0]! } : x))); }} />
                      {r.photoUrl ? <img src={resolveMedia(r.photoUrl)} alt="" className="mt-1 h-16 w-16 rounded-lg object-cover" loading="lazy" /> : null}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-[var(--dim)]">Vídeo</span>
                      <VideoPicker pin={pin} value={r.videoUrl} onChange={(v) => setImportedReviews(importedReviews.map((x, j) => (j === i ? { ...x, videoUrl: v } : x)))} idPrefix={`cat-rev-video-${product.id}-${i}`} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setImportedReviews([...importedReviews, { name: "", rating: 5, body: "", photoUrl: "", videoUrl: "", date: new Date().toISOString().slice(0, 10) }])} className="font-display mt-2 flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)]">
              <Plus size={15} /> Adicionar avaliação
            </button>
          </div>
          <button
            type="button"
            disabled={!title.trim() || save.isPending}
            onClick={() => save.mutate()}
            className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            <Save size={15} /> Salvar
          </button>
        </div>
      )}
      {msg && <p className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
      {visualOpen &&
        (() => {
          const saveVisual = async (
            raw: VisualProductData,
            forceActive?: boolean,
          ) => {
            const d = cleanVisual(raw);
            await api.updateCatalogProduct({
              pin,
              id: product.id,
              title: d.title || product.title,
              priceCents: d.priceCents,
              compareAtCents: d.compareAtCents,
              active: forceActive ?? d.active,
              market: d.market,
              language: d.language,
              subtitle: d.subtitle,
              description: d.description,
              titleEn: d.titleEn,
              subtitleEn: d.subtitleEn,
              descriptionEn: d.descriptionEn,
              priceUsdCents: d.priceUsdCents,
              compareAtUsdCents: d.compareAtUsdCents,
              photos: d.photos,
              descriptionImage: d.descriptionImage,
              beforeAfter: d.beforeAfter ?? { before: "", after: "" },
              specs: d.specs,
              badges: d.badges,
              category: d.category,
              videoUrl: d.videoUrl,
              freeShipping: d.freeShipping,
              quantityTiers: d.quantityTiers,
              variations: d.variations,
              descriptionBlocks: d.descriptionBlocks,
              specsEn: d.specsEn,
              variationsEn: d.variationsEn,
              descriptionBlocksEn: d.descriptionBlocksEn,
              commissionType: d.commissionType,
              commissionValue: d.commissionValue,
              importedReviews: d.importedReviews,
            });
            void queryClient.invalidateQueries({
              queryKey: ["admin-catalog"],
            });
            void queryClient.invalidateQueries({ queryKey: ["store"] });
          };
          return (
            <VisualEditor
              key={product.id}
              heading="Página editável do produto"
              note="Salvar já vale na página pública do produto."
              initial={visualFromSource(product, {
                active: product.active,
                commissionType:
                  product.commissionType === "fixed" ? "fixed" : "percent",
                commissionValue: product.commissionValue,
              })}
              caps={ADMIN_VISUAL_CAPS}
              upload={{ kind: "admin", pin }}
              onSave={(d) => saveVisual(d)}
              publishLabel="Salvar e publicar"
              onPublish={async (d) => {
                await saveVisual(d, true);
                return `Publicado ✓ Página no ar em #/produto/${product.slug}`;
              }}
              onClose={() => setVisualOpen(false)}
            />
          );
        })()}
    </article>
  );
}

function CatalogPanel({
  pin,
  onNavigate,
  mainTitle,
}: {
  pin: string;
  onNavigate?: (tab: AdminTab) => void;
  mainTitle?: string;
}) {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [marketFilter, setMarketFilter] = useState<"all" | "br" | "intl">("all");
  const list = useQuery({
    queryKey: ["admin-catalog", pin],
    queryFn: () => api.listCatalogAdmin({ pin }),
  });
  const all = list.data?.products ?? [];
  const norm = (v: string) =>
    v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const q = norm(query.trim());
  // Uma vez só por produto: mercado "both" aparece uma vez, com selo
  // Brasil + Internacional, em vez de duplicar nas duas listas.
  const filtered = all.filter((p) => {
    if (marketFilter === "br" && !(p.market === "br" || p.market === "both")) return false;
    if (marketFilter === "intl" && !(p.market === "intl" || p.market === "both")) return false;
    if (!q) return true;
    return (
      norm(p.title).includes(q) ||
      norm(p.titleEn ?? "").includes(q) ||
      norm(p.slug).includes(q) ||
      norm(p.category ?? "").includes(q)
    );
  });
  const marketBadge = (p: (typeof all)[number]) =>
    p.market === "both"
      ? "Brasil + Internacional"
      : p.market === "intl"
        ? "Internacional"
        : "Brasil";
  return (
    <section className={sectionCls}>
      <h2 className={`${h2Cls} flex items-center gap-2`}>
        <Pencil size={20} className="text-[var(--accent)]" /> Páginas editáveis — bloco a bloco
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Aqui você modifica a página de cada produto igual no painel do
        afiliado, estilo Shopify: toque em “Abrir página editável” e clique
        nos blocos da página montada — foto, título, preço, descrição,
        antes e depois, avaliações. Salvar já vale na página pública.
      </p>

      {/* A escova é o produto principal e não mora no catálogo comum:
          ela é editada em Produto & Loja. Entrada visível aqui para
          ninguém procurar e não achar. */}
      <article className="mt-4 rounded-xl border-2 border-[var(--accent)]/40 p-4">
        <p className="font-display font-extrabold leading-snug">
          {mainTitle || "Escova de Limpeza Elétrica Giratória 9 em 1"}
        </p>
        <p className="mt-1 text-xs text-[var(--dim)]">
          Produto principal · página #/escova · Brasil + Internacional
        </p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A escova não fica nesta lista de produtos: a página dela se edita
          em Produto &amp; Loja, onde ficam título, preços, galeria,
          descrição em blocos e avaliações dela.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate?.("settings")}
            className="font-display flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 text-base font-extrabold text-white sm:w-auto"
          >
            <Pencil size={18} /> Editar a página da escova
          </button>
          <button
            type="button"
            onClick={() => go("#/escova")}
            className="flex min-h-12 items-center rounded-full border-2 border-[var(--accent)] px-5 font-display text-sm font-extrabold text-[var(--accent)]"
          >
            Ver página
          </button>
        </div>
      </article>

      <div className="mt-5">
        <label htmlFor="pages-search" className={labelCls}>Buscar produto pelo nome</label>
        <input
          id="pages-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex.: cortador, fone, escova de pelos…"
          className={inputCls}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por mercado">
        {(
          [
            { id: "all", label: "Todos" },
            { id: "br", label: "Brasil" },
            { id: "intl", label: "Internacional" },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={marketFilter === f.id}
            onClick={() => setMarketFilter(f.id)}
            className={`min-h-11 rounded-full border-2 px-4 font-display text-sm font-extrabold ${
              marketFilter === f.id
                ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                : "border-[var(--border)] text-[var(--dim)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm font-semibold text-[var(--dim)]" aria-live="polite">
        {list.isPending
          ? "Carregando produtos…"
          : `${filtered.length} de ${all.length} produto(s) — cada produto aparece uma vez só.`}
      </p>
      {list.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          Não foi possível carregar os produtos.
        </p>
      )}
      {list.data && all.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          Nenhum produto publicado ainda. Importe um produto na aba
          Importar e publique na vitrine.
        </p>
      )}
      {list.data && all.length > 0 && filtered.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          Nenhum produto com esse nome neste mercado. Limpe a busca ou
          troque o filtro.
        </p>
      )}
      <div className="mt-4 space-y-3">
        {filtered.map((p) => (
          <div key={p.id}>
            <p className="mb-1 flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--dim)]">
              <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-[var(--accent)]">
                {marketBadge(p)}
              </span>
              <span>{p.active ? "Publicado" : "Despublicado"}</span>
            </p>
            <CatalogRowEditor
              pin={pin}
              product={p}
              index={all.findIndex((x) => x.id === p.id)}
              total={all.length}
            />
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
        {t("admin.catalogOrderNote")}
      </p>
    </section>
  );
}

export function AdminPage() {
  const { t } = useLocale();
  const [pin, setPin] = useState(() => sessionStorage.getItem("vf-admin-pin") ?? "");
  const [pinInput, setPinInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<AdminTab>("dashboard");

  const login = useMutation({
    mutationFn: (p: string) => api.adminLogin({ pin: p }),
    onSuccess: (_r, p) => {
      sessionStorage.setItem("vf-admin-pin", p);
      try { localStorage.setItem("vf-admin-device", "1"); } catch {}
      setPin(p);
      setLoginError("");
    },
    onError: () => {
      sessionStorage.removeItem("vf-admin-pin");
      setLoginError(t("admin.pinWrong"));
    },
  });

  // Auto-login with a stored PIN.
  useEffect(() => {
    const stored = sessionStorage.getItem("vf-admin-pin");
    if (stored && !login.data && !login.isPending && !login.isError) {
      login.mutate(stored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const orders = useQuery({
    queryKey: ["admin-orders", pin],
    queryFn: () => api.listOrders({ pin }),
    enabled: !!pin && !!login.data,
  });

  if (!login.data) {
    return (
      <div className="flex min-h-screen flex-col">
        <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <button type="button" onClick={() => go("#/")} aria-label={t("common.backToStoreAria")}>
              <Logo height={42} />
            </button>
            <button type="button" onClick={() => go("#/")} className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--accent)]">
              {t("common.backToStore")}
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
          <form
            className="rounded-2xl bg-[var(--surface)] p-6 shadow-sm"
            onSubmit={(e) => {
              e.preventDefault();
              if (!pinInput.trim()) {
                setLoginError(t("admin.pinEmpty"));
                return;
              }
              login.mutate(pinInput.trim());
            }}
          >
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">
              <KeyRound size={26} />
            </span>
            <h1 className="font-display mt-3 text-center text-xl font-black">{t("admin.loginTitle")}</h1>
            <p className="mt-1 text-center text-sm text-[var(--dim)]">
              {t("admin.loginSub")}
            </p>
            <div className="mt-5">
              <label htmlFor="admin-pin" className={labelCls}>{t("admin.pinLabel")}</label>
              <input {...FIELDS.adminLogin.pin}
                id="admin-pin"
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className={`${inputCls} text-center text-lg tracking-widest`}
              />
            </div>
            {loginError && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-center text-sm font-semibold text-red-700">
                {loginError}
              </p>
            )}
            <button
              type="submit"
              disabled={login.isPending}
              className="font-display mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] font-black uppercase text-white disabled:opacity-60"
            >
              {login.isPending ? t("admin.entering") : t("admin.enter")}
            </button>
            <p className="mt-3 text-center text-xs text-[var(--dim)]">
              {t("admin.loginNote")}
            </p>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <button type="button" onClick={() => go("#/")} aria-label={t("common.backToStoreAria")}>
            <Logo height={42} />
          </button>
          <div className="flex items-center gap-1.5">
            {/* Entradas que NÃO aparecem na página pública: vivem só aqui,
                no painel do administrador — Vitrine, painel do Afiliado e
                Ajustes (aba Produto & Loja). */}
            <button
              type="button"
              onClick={() => go("#/vitrine")}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--space-surface-alt)]"
            >
              <LayoutGrid size={17} /> <span className="hidden sm:inline">{t("common.vitrine")}</span>
            </button>
            <button
              type="button"
              onClick={() => go("#/afiliado")}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--space-surface-alt)]"
            >
              <Users size={17} /> <span className="hidden sm:inline">{t("common.affiliates")}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              aria-label={t("common.admin")}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--dim)] hover:bg-[var(--space-surface-alt)]"
            >
              <Settings2 size={17} /> <span className="hidden sm:inline">{t("common.admin")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem("vf-admin-pin");
                setPin("");
                login.reset();
              }}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-red-600"
            >
              <LogOut size={16} /> {t("admin.logout")}
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-1.5 px-4 pb-3" aria-label={t("admin.navAria")}>
          {(
            [
              { id: "dashboard", label: "Dashboard" },
              { id: "cadastros", label: "Cadastros" },
              { id: "whatsapp", label: "WhatsApp" },
              { id: "assistant", label: "Assistente" },
              { id: "pages", label: "Páginas editáveis" },
              { id: "orders", label: t("admin.tabOrders") },
              { id: "affiliates", label: t("admin.tabAffiliates") },
              { id: "imports", label: t("admin.tabImports") },
              { id: "settings", label: t("admin.tabSettings") },
              { id: "reviews", label: t("admin.tabReviews") },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`min-h-11 flex-1 rounded-full font-display text-sm font-extrabold sm:flex-none sm:px-5 ${
                tab === t.id ? "bg-[var(--accent)] text-white" : "bg-[var(--space-surface-alt)] text-[var(--dim)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-12 pt-5">
        {/* Baixar o aplicativo da loja: mesmo app, com atalho Admin;
            some quando já aberto pelo ícone. */}
        <div className="mb-5 rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
          <InstallAppButton variant="light" />
        </div>
        {tab === "assistant" && <AssistantBox pin={pin} />}
        {tab === "dashboard" && <DashboardPanel pin={pin} onNavigate={setTab} />}
        {tab === "cadastros" && <SignupsPanel pin={pin} />}
        {tab === "whatsapp" && <WhatsAppPanel pin={pin} settings={login.data.settings} />}
        {tab === "affiliates" && <AffiliatesPanel pin={pin} />}
        {tab === "pages" && (
          <CatalogPanel pin={pin} onNavigate={setTab} mainTitle={login.data.settings.productTitle} />
        )}
        {tab === "imports" && <ImportsPanel pin={pin} onNavigate={setTab} />}
        {tab === "orders" && (
          <div className="space-y-4">
            <PushNotificationsPanel pin={pin} />
            {orders.isPending && <p className="py-8 text-center text-[var(--dim)]">Carregando pedidos…</p>}
            {orders.isError && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                Não foi possível carregar os pedidos.
              </p>
            )}
            {orders.data && orders.data.orders.length === 0 && (
              <div className="rounded-2xl bg-[var(--surface)] p-8 text-center shadow-sm">
                <p className="font-display text-lg font-extrabold">Nenhum pedido ainda</p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Os pedidos feitos no checkout aparecem aqui para você gerenciar o envio.
                </p>
              </div>
            )}
            {orders.data?.orders.map((o) => (
              <OrderAdminCard key={o.id} order={o} pin={pin} storeWhatsapp={login.data.settings.whatsapp} />
            ))}
          </div>
        )}
        {tab === "settings" && <SettingsForm pin={pin} initial={login.data.settings} />}
        {tab === "reviews" && <ReviewsManager pin={pin} />}
      </main>
    </div>
  );
}
