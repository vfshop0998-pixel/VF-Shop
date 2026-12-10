import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowDown,
ArrowLeft,
ArrowRight,
ArrowUp,
BadgeCheck,
BadgePercent,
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
import { fileToBase64 } from "./sdk-client";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import {
DEFAULT_AFTER,
DEFAULT_BEFORE,
DEFAULT_GALLERY_ASSETS,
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
import { validateAdPixels } from "./pixels";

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
              Venda de afiliado: {order.affiliateCode}
            </span>
          )}
          <span className="mt-1 inline-block rounded-full bg-[var(--accent)]/10 px-2.5 py-0.5 text-xs font-bold text-[var(--accent)]">
            {STATUS_LABEL[order.status]}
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
 * GIFs vão como estão (para não perder a animação); as demais fotos são
 * reduzidas para no máximo 1600px e convertidas para JPEG, para o envio
 * ficar leve mesmo com fotos grandes de celular.
 */
async function prepareImageFile(
  file: File,
): Promise<{ dataBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" }> {
  if (file.type === "image/gif") {
    const r = await fileToBase64(file);
    return { dataBase64: r.dataBase64, mimeType: "image/gif" };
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
  // Validação ao vivo dos pixels: ID com formato errado não deixa salvar.
  const pixelErrors = validateAdPixels(s.adPixels);
  const pixelsValid =
    !pixelErrors.metaPixelId && !pixelErrors.googleAdsId && !pixelErrors.tiktokPixelId;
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
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="s-countdown" className={labelCls}>Cronômetro da oferta (min)</label>
              <input {...FIELDS.updateSettings.settings.countdownMinutes} id="s-countdown" type="number" value={s.countdownMinutes} onChange={(e) => set("countdownMinutes", Number(e.target.value))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="s-whats" className={labelCls}>WhatsApp da loja (opcional)</label>
              <input {...FIELDS.updateSettings.settings.whatsapp} id="s-whats" value={s.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="5511999999999" className={inputCls} />
            </div>
          </div>
        </div>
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
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(["heading", "text", "image"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => set("descriptionBlocks", [...s.descriptionBlocks, { type: t, content: "" }])}
              className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-3.5 text-sm font-bold text-[var(--accent)]"
            >
              <Plus size={15} /> {t === "heading" ? "Título" : t === "text" ? "Texto" : "Imagem/GIF"}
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
          {s.coupons.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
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
            </div>
          ))}
          <button
            type="button"
            onClick={() => set("coupons", [...s.coupons, { code: "", percent: 10 }])}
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
                placeholder="3 a 8 dias úteis"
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
                storeLabel: "E-mail da conta CJ (opcional)",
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
              </div>
            );
          })}
        </div>
        <div className="mt-5 max-w-[260px]">
          <label htmlFor="s-commission" className={labelCls}>
            {t("admin.defaultCommission")}
          </label>
          <input {...FIELDS.updateSettings.settings.defaultCommissionPercent} id="s-commission" type="number" value={s.defaultCommissionPercent} onChange={(e) => set("defaultCommissionPercent", Number(e.target.value))} className={inputCls} />
          <p className="mt-1 text-xs text-[var(--dim)]">
            {t("admin.defaultCommissionNote")}
          </p>
        </div>
        <div className="mt-5 max-w-[260px]">
          <label htmlFor="s-fee" className={labelCls}>
            Taxa descontada das vendas de afiliados (%)
          </label>
          <input {...FIELDS.updateSettings.settings.feePercent} id="s-fee" type="number" value={s.feePercent} onChange={(e) => set("feePercent", Number(e.target.value))} className={inputCls} />
          <p className="mt-1 text-xs text-[var(--dim)]">
            Em cada venda de afiliado: ele ganha o adicional de preço dele +
            a comissão dele − esta taxa. O seu lucro (preço base − comissão)
            aparece no painel Visão geral, em “Lucro do dono (afiliados)”, e
            a conta completa de cada produto aparece no painel do afiliado.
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
            <div>
              <label htmlFor="s-footeraddress" className={labelCls}>{t("admin.footerAddress")}</label>
              <input {...FIELDS.updateSettings.settings.footerAddress} id="s-footeraddress" value={s.footerAddress} onChange={(e) => set("footerAddress", e.target.value)} placeholder="Ex.: Endereço: Curitiba - PR" className={inputCls} />
            </div>
          </div>
          <div className="space-y-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.footerShowReclameAqui} onChange={(e) => set("footerShowReclameAqui", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.footerReclame")}
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.footerShowGoogleSafe} onChange={(e) => set("footerShowGoogleSafe", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.footerGoogle")}
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.footerShowNorton} onChange={(e) => set("footerShowNorton", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.footerNorton")}
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.showStoryBubble} onChange={(e) => set("showStoryBubble", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.storyToggle")}
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input type="checkbox" checked={s.showWelcomePopup} onChange={(e) => set("showWelcomePopup", e.target.checked)} className="h-5 w-5 accent-[#0b7ab8]" />
              {t("admin.welcomeToggle")}
            </label>
            <p className="text-xs text-[var(--dim)]">{t("admin.welcomeToggleNote")}</p>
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
            <input {...FIELDS.updateSettings.settings.emailFrom} id="s-email-from" type="email" value={s.emailFrom} onChange={(e) => set("emailFrom", e.target.value)} placeholder="vfshop0998@gmail.com" className={inputCls} />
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
              <input {...FIELDS.updateSettings.settings.emailSmtpUser} id="s-email-user" type="email" value={s.emailSmtpUser} onChange={(e) => set("emailSmtpUser", e.target.value)} placeholder="vfshop0998@gmail.com" className={inputCls} />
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
  const [photoUrl, setPhotoUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [verified, setVerified] = useState(true);
  const [msg, setMsg] = useState("");

  const reset = () => {
    setEditingId(null);
    setName("");
    setRating(5);
    setTitle("");
    setBody("");
    setPhotoUrl("");
    setVideoUrl("");
    setVerified(true);
  };

  const upsert = useMutation({
    mutationFn: async () =>
      editingId
        ? await api.upsertReview({ pin, id: editingId, name, rating, title, body, photoUrl, videoUrl, verified })
        : await api.upsertReview({ pin, name, rating, title, body, photoUrl, videoUrl, verified }),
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
        <input {...FIELDS.upsertReview.videoUrl} id="r-video" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="asset:review-video-1 ou https://…/video.mp4" className={inputCls} />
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
                setPhotoUrl(r.photoUrl);
                setVideoUrl(r.videoUrl);
                setVerified(r.verified);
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

function DashboardPanel({ pin }: { pin: string }) {
  const { t: tr, locale } = useLocale();
  const [preset, setPreset] = useState<"hoje" | "7d" | "30d" | "tudo" | "custom">("30d");
  const [customFrom, setCustomFrom] = useState(dayStr(6));
  const [customTo, setCustomTo] = useState(dayStr(0));
  const range =
    preset === "hoje"
      ? { from: dayStr(0), to: dayStr(0) }
      : preset === "7d"
        ? { from: dayStr(6), to: dayStr(0) }
        : preset === "30d"
          ? { from: dayStr(29), to: dayStr(0) }
          : preset === "custom"
            ? { from: customFrom, to: customTo }
            : { from: "", to: "" };
  const dash = useQuery({
    queryKey: ["admin-dashboard", pin, range.from, range.to],
    queryFn: () => api.getDashboard({ pin, from: range.from, to: range.to }),
    refetchInterval: 30_000,
  });
  const t = dash.data?.totals;
  const presets = [
    { id: "hoje", label: tr("admin.presetToday") },
    { id: "7d", label: tr("admin.preset7") },
    { id: "30d", label: tr("admin.preset30") },
    { id: "tudo", label: tr("admin.presetAll") },
    { id: "custom", label: tr("admin.presetCustom") },
  ] as const;

  return (
    <div className="space-y-4">
      <section className={sectionCls}>
        <h2 className={`${h2Cls} flex items-center gap-2`}>
          <BarChart3 size={20} className="text-[var(--accent)]" /> {tr("admin.dashTitle")}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {tr("admin.dashSub")}
        </p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={tr("admin.filterAria")}>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={preset === p.id}
              onClick={() => setPreset(p.id)}
              className={`min-h-10 rounded-full border-2 px-3.5 font-display text-sm font-bold ${preset === p.id ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-[var(--dim)]"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === "custom" && (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="dash-from" className={labelCls}>{tr("admin.from")}</label>
              <input id="dash-from" type="date" value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="dash-to" className={labelCls}>{tr("admin.to")}</label>
              <input id="dash-to" type="date" value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} className={inputCls} />
            </div>
          </div>
        )}
        {dash.isPending && <p className="py-6 text-center text-[var(--dim)]">{tr("admin.loadingEarnings")}</p>}
        {dash.isError && (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {tr("admin.earningsError")}
          </p>
        )}
        {t && (
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { icon: Wallet, label: tr("admin.statRevenue"), value: fmtBRL(t.revenueCents) },
              { icon: PackageCheck, label: tr("admin.statOrders"), value: String(t.ordersCount) },
              { icon: PackagePlus, label: tr("admin.statItems"), value: String(t.itemsSold) },
              { icon: BarChart3, label: tr("admin.statTicket"), value: fmtBRL(t.avgTicketCents) },
              { icon: PiggyBank, label: tr("admin.statCommissions"), value: fmtBRL(t.commissionsCents) },
              { icon: BadgePercent, label: "Taxas descontadas (afiliados)", value: fmtBRL(t.feesCents) },
              { icon: Wallet, label: "Lucro do dono (afiliados)", value: fmtBRL(t.ownerProfitCents) },
            ].map((c) => (
              <div key={c.label} className="rounded-xl bg-[var(--space-surface-alt)] p-4 text-center">
                <c.icon size={22} className="mx-auto text-[var(--accent)]" />
                <p className="font-display mt-1.5 text-lg font-black leading-tight">{c.value}</p>
                <p className="text-xs font-semibold text-[var(--dim)]">{c.label}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {dash.data && (
        <section className={sectionCls}>
          <h2 className={`${h2Cls} flex items-center gap-2`}>
            <CalendarDays size={20} className="text-[var(--accent)]" /> {tr("admin.byDay")}
          </h2>
          {dash.data.days.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--dim)]">
              {tr("admin.noSalesPeriod")}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {dash.data.days.map((d) => (
                <li key={d.date} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="font-semibold">
                    {new Date(`${d.date}T12:00:00`).toLocaleDateString(locale === "en" ? "en-US" : "pt-BR", {
                      weekday: "short",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    })}
                  </span>
                  <span className="text-sm text-[var(--dim)]">
                    {d.ordersCount} {d.ordersCount === 1 ? tr("admin.orderOne") : tr("admin.orderMany")}
                  </span>
                  <span className="font-display font-black">{fmtBRL(d.revenueCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {dash.data && dash.data.affiliates.length > 0 && (
        <section className={sectionCls}>
          <h2 className={`${h2Cls} flex items-center gap-2`}>
            <Users size={20} className="text-[var(--accent)]" /> {tr("admin.byAffiliate")}
          </h2>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {dash.data.affiliates.map((a) => (
              <li key={a.code} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 font-semibold">
                  {a.name} <span className="text-xs font-bold text-[var(--dim)]">({a.code})</span>
                </span>
                <span className="text-sm text-[var(--dim)]">
                  {a.salesCount} {a.salesCount === 1 ? tr("admin.saleOne") : tr("admin.saleMany")} · {fmtBRL(a.revenueCents)}
                </span>
                <span className="rounded-full bg-violet-100 px-2.5 py-1 text-sm font-bold text-violet-700">
                  {tr("admin.commissionWord")} {fmtBRL(a.commissionCents)}
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-sm font-bold text-emerald-700">
                  Seu lucro {fmtBRL(a.ownerProfitCents)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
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
                <p className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700">
                  + {fmtBRL(s.commissionCents)}
                </p>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    s.commissionPaid
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {s.commissionPaid
                    ? t("admin.affPaidTag")
                    : t("admin.affPendingTag2")}
                </span>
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
  const [commission, setCommission] = useState(10);
  const [active, setActive] = useState(true);
  const [msg, setMsg] = useState("");

  const reset = () => {
    setEditing(null);
    setName("");
    setEmail("");
    setWhatsapp("");
    setCommission(10);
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
                  Link completo do afiliado: o endereço da loja VF Shop +{" "}
                  <strong>#/?ref={a.code}</strong> — funciona em posts, stories, anúncios e
                  tráfego pago. Painel do afiliado: endereço da loja + <strong>#/afiliado/{a.code}</strong>.
                </p>
              )}
              {!a.pending && a.salesCount > 0 && (
                <AffiliateSalesAdmin pin={pin} affiliate={a} />
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

type ImportedAdmin = ApiResponse<typeof api, "listImported">["products"][number];

function ImportsPanel({ pin }: { pin: string }) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  // Mercado e idioma da importação: decidem em qual vitrine o produto
  // aparece e em que idioma sai a página de vendas dele.
  const [impMarket, setImpMarket] = useState<"br" | "intl" | "both">("br");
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
      </section>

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
                {p.photos[0] ? (
                  <img src={p.photos[0]} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-[var(--space-surface-alt)] text-[var(--dim)]">
                    <Download size={22} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-display font-extrabold leading-snug">{p.title}</p>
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
            </article>
          ))}
        </div>
      </section>

      <CatalogPanel pin={pin} />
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
  const [subtitle, setSubtitle] = useState(product.subtitle);
  const [description, setDescription] = useState(product.description);
  const [photos, setPhotos] = useState<string[]>(product.photos);
  const [newPhotoUrl, setNewPhotoUrl] = useState("");
  const [descriptionImage, setDescriptionImage] = useState(product.descriptionImage);
  const [beforeUrl, setBeforeUrl] = useState(product.beforeAfter?.before ?? "");
  const [afterUrl, setAfterUrl] = useState(product.beforeAfter?.after ?? "");
  const [specs, setSpecs] = useState<{ label: string; value: string }[]>(product.specs);
  const [newSpecLabel, setNewSpecLabel] = useState("");
  const [newSpecValue, setNewSpecValue] = useState("");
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
    setPhotos(product.photos);
    setDescriptionImage(product.descriptionImage);
    setBeforeUrl(product.beforeAfter?.before ?? "");
    setAfterUrl(product.beforeAfter?.after ?? "");
    setSpecs(product.specs);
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
        photos: photos.filter((u) => u.trim().length > 0),
        descriptionImage: descriptionImage.trim(),
        beforeAfter:
          beforeUrl.trim() || afterUrl.trim()
            ? { before: beforeUrl.trim(), after: afterUrl.trim() }
            : { before: "", after: "" },
        specs: specs.filter((s) => s.label.trim() && s.value.trim()),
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
          <img src={product.photos[0]} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" loading="lazy" />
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
          <div>
            <span className={labelCls}>{t("admin.catPhotos")} ({photos.length})</span>
            <div className="mt-1 flex flex-wrap gap-2">
              {photos.map((u, i) => (
                <span key={`${i}-${u}`} className="relative">
                  <img src={u} alt="" className="h-16 w-16 rounded-lg object-cover" loading="lazy" />
                  <button
                    type="button"
                    aria-label={`Remover foto ${i + 1}`}
                    onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                    className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white"
                  >
                    <X size={13} />
                  </button>
                  <span className="absolute bottom-1 left-1 flex gap-0.5">
                    <button
                      type="button"
                      disabled={i === 0}
                      aria-label={`Mover foto ${i + 1} para a esquerda`}
                      onClick={() => {
                        const next = [...photos];
                        const tmp = next[i - 1];
                        next[i - 1] = next[i] ?? "";
                        next[i] = tmp ?? "";
                        setPhotos(next);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-xs font-black disabled:opacity-40"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      disabled={i >= photos.length - 1}
                      aria-label={`Mover foto ${i + 1} para a direita`}
                      onClick={() => {
                        const next = [...photos];
                        const tmp = next[i + 1];
                        next[i + 1] = next[i] ?? "";
                        next[i] = tmp ?? "";
                        setPhotos(next);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-xs font-black disabled:opacity-40"
                    >
                      →
                    </button>
                  </span>
                </span>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
                placeholder={t("admin.catPhotoUrlPh")}
                className={`${inputCls} flex-1`}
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
                <Plus size={15} /> {t("admin.catPhotoAdd")}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor={`cat-descimg-${product.id}`} className={labelCls}>{t("admin.catDescImage")}</label>
            <input id={`cat-descimg-${product.id}`} value={descriptionImage} onChange={(e) => setDescriptionImage(e.target.value)} placeholder={t("admin.catDescImagePh")} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`cat-before-${product.id}`} className={labelCls}>{t("admin.catBefore")}</label>
              <input id={`cat-before-${product.id}`} value={beforeUrl} onChange={(e) => setBeforeUrl(e.target.value)} placeholder="https://…" className={inputCls} />
            </div>
            <div>
              <label htmlFor={`cat-after-${product.id}`} className={labelCls}>{t("admin.catAfter")}</label>
              <input id={`cat-after-${product.id}`} value={afterUrl} onChange={(e) => setAfterUrl(e.target.value)} placeholder="https://…" className={inputCls} />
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
    </article>
  );
}

function CatalogPanel({ pin }: { pin: string }) {
  const { t } = useLocale();
  const list = useQuery({
    queryKey: ["admin-catalog", pin],
    queryFn: () => api.listCatalogAdmin({ pin }),
  });
  return (
    <section className={sectionCls}>
      <h2 className={`${h2Cls} flex items-center gap-2`}>
        <Rocket size={20} className="text-[var(--accent)]" /> Vitrine — produtos com página própria
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Cada produto aqui tem a sua própria página de venda e o seu próprio
        checkout — nada se mistura, e a página da escova nunca é alterada por
        eles. A vitrine completa (#/vitrine) só abre para você (PIN) e para
        os afiliados, pelos botões no topo deste painel e do painel do
        afiliado — a página pública de vendas não tem nenhuma entrada para
        ela.
      </p>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {t("admin.catalogOrderNote")}
      </p>
      {list.isPending && <p className="py-4 text-[var(--dim)]">Carregando a vitrine…</p>}
      {list.isError && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          Não foi possível carregar a vitrine.
        </p>
      )}
      {list.data && list.data.products.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          Nenhum produto na vitrine ainda. Importe um produto acima e clique
          em “Publicar na vitrine”.
        </p>
      )}
      {list.data && list.data.products.length > 0 && (
        <>
          <h3 className="font-display mt-6 text-base font-extrabold">{t("admin.vitrineBRTitle")}</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.vitrineBRSub")}</p>
          {(() => {
            const br = list.data!.products.filter(
              (p) => p.market === "br" || p.market === "both",
            );
            if (br.length === 0) {
              return <p className="mt-2 text-sm text-[var(--dim)]">{t("vitrine.emptyBR")}</p>;
            }
            return (
              <div className="mt-4 space-y-3">
                {br.map((p, i) => (
                  <CatalogRowEditor key={`br-${p.id}`} pin={pin} product={p} index={i} total={br.length} />
                ))}
              </div>
            );
          })()}
          <h3 className="font-display mt-6 text-base font-extrabold">{t("admin.vitrineIntlTitle")}</h3>
          <p className="mt-1 text-sm text-[var(--dim)]">{t("admin.vitrineIntlSub")}</p>
          {(() => {
            const intl = list.data!.products.filter(
              (p) => p.market === "intl" || p.market === "both",
            );
            if (intl.length === 0) {
              return <p className="mt-2 text-sm text-[var(--dim)]">{t("vitrine.emptyIntl")}</p>;
            }
            return (
              <div className="mt-4 space-y-3">
                {intl.map((p, i) => (
                  <CatalogRowEditor key={`intl-${p.id}`} pin={pin} product={p} index={i} total={intl.length} />
                ))}
              </div>
            );
          })()}
        </>
      )}
    </section>
  );
}

export function AdminPage() {
  const { t } = useLocale();
  const [pin, setPin] = useState(() => sessionStorage.getItem("vf-admin-pin") ?? "");
  const [pinInput, setPinInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<"dashboard" | "orders" | "affiliates" | "imports" | "settings" | "reviews">("dashboard");

  const login = useMutation({
    mutationFn: (p: string) => api.adminLogin({ pin: p }),
    onSuccess: (_r, p) => {
      sessionStorage.setItem("vf-admin-pin", p);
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
              { id: "dashboard", label: t("admin.tabDashboard") },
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
        {tab === "dashboard" && <DashboardPanel pin={pin} />}
        {tab === "affiliates" && <AffiliatesPanel pin={pin} />}
        {tab === "imports" && <ImportsPanel pin={pin} />}
        {tab === "orders" && (
          <div className="space-y-4">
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
