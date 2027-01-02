import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { affiliateSessionToken } from "./affiliate-session";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  Check,
  Link2,
  Pencil,
  Plus,
  Rocket,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { api } from "./api";
import { fileToBase64 } from "./sdk-client";
import { BeforeAfterSlider, OfferRedStrip, OfferTopBar, fmtBRL, resolveMedia } from "./lib";
import { useQuery } from "@tanstack/react-query";
import { useLocale } from "./i18n";

/**
 * Editor visual estilo Shopify (2026-12-15): a página de vendas clonada
 * aparece TODA MONTADA no design da VF Shop e cada bloco é editável
 * clicando nele — galeria, título, preço, descrição, blocos,
 * características, variações, antes/depois, avaliações, selos e
 * desconto por quantidade. Clicar abre o painel de edição daquele
 * bloco (embaixo no celular, ao lado no computador) e a página
 * atualiza na hora enquanto digita/troca a foto.
 *
 * O mesmo editor serve para o dono (Admin: rascunho importado e
 * produto da vitrine) e para o afiliado (cópia dele e produto que ele
 * clonou): quem chama passa os dados iniciais, o que pode editar
 * (caps), como faz upload (PIN do Admin ou código do afiliado) e como
 * salva/publica. Cliente nunca vê este editor.
 */

export type VisualBlock = {
  type: "heading" | "text" | "image" | "video";
  content: string;
};
export type VisualSpec = { label: string; value: string };
export type VisualVariation = {
  name: string;
  options: { label: string; priceDeltaCents: number; photo: string }[];
};
export type VisualReview = {
  name: string;
  rating: number;
  title?: string;
  body: string;
  titleEn?: string;
  bodyEn?: string;
  titleEs?: string;
  bodyEs?: string;
  photoUrl: string;
  videoUrl: string;
  date: string;
};
export type VisualTier = { minQty: number; percent: number };

export type VisualProductData = {
  title: string;
  subtitle: string;
  description: string;
  titleEn: string;
  subtitleEn: string;
  descriptionEn: string;
  priceCents: number;
  compareAtCents: number;
  priceUsdCents: number;
  compareAtUsdCents: number;
  photos: string[];
  videoUrl: string;
  descriptionImage: string;
  beforeAfter: { before: string; after: string } | null;
  specs: VisualSpec[];
  specsEn: VisualSpec[];
  variations: VisualVariation[];
  variationsEn: VisualVariation[];
  descriptionBlocks: VisualBlock[];
  descriptionBlocksEn: VisualBlock[];
  badges: string[];
  category: string;
  quantityTiers: VisualTier[];
  freeShipping: boolean;
  importedReviews: VisualReview[];
  market: "br" | "intl" | "both";
  language: "auto" | "en" | "es";
  active: boolean;
  commissionType: "percent" | "fixed";
  commissionValue: number;
};

export const emptyVisualData = (
  partial: Partial<VisualProductData> = {},
): VisualProductData => ({
  title: "",
  subtitle: "",
  description: "",
  titleEn: "",
  subtitleEn: "",
  descriptionEn: "",
  priceCents: 0,
  compareAtCents: 0,
  priceUsdCents: 0,
  compareAtUsdCents: 0,
  photos: [],
  videoUrl: "",
  descriptionImage: "",
  beforeAfter: null,
  specs: [],
  specsEn: [],
  variations: [],
  variationsEn: [],
  descriptionBlocks: [],
  descriptionBlocksEn: [],
  badges: [],
  category: "",
  quantityTiers: [],
  freeShipping: false,
  importedReviews: [],
  market: "both",
  language: "auto",
  active: true,
  commissionType: "percent",
  commissionValue: 0,
  ...partial,
});

export type VisualCaps = {
  /** Preço em dólar (página para a gringa). */
  priceUsd?: boolean;
  /** Alternância PT/EN editando os campos em inglês. */
  english?: boolean;
  badges?: boolean;
  category?: boolean;
  video?: boolean;
  specs?: boolean;
  variations?: boolean;
  blocks?: boolean;
  reviews?: boolean;
  tiers?: boolean;
  freeShipping?: boolean;
  beforeAfter?: boolean;
  descriptionImage?: boolean;
  /** Mercado/idioma/ativo (só dono). */
  settings?: boolean;
  /** Comissão do afiliado neste produto (só dono). */
  commission?: boolean;
};

export type VisualUpload =
  | { kind: "admin"; pin: string }
  | { kind: "affiliate"; code: string };

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25";
const labelCls = "mb-1 block text-sm font-semibold";
const btnPrimary =
  "font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-extrabold text-white disabled:opacity-50";
const btnGhost =
  "font-display flex min-h-11 items-center gap-1.5 rounded-full border-2 border-[var(--accent)] px-4 text-sm font-extrabold text-[var(--accent)] disabled:opacity-40";

function parseMoney(v: string): number {
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}
function moneyInput(cents: number): string {
  return cents > 0 ? String(cents / 100).replace(".", ",") : "";
}
function fmtUSD(cents: number): string {
  return `US$ ${(cents / 100).toFixed(2)}`;
}


/** Campo de dinheiro que guarda o texto digitado (não perde o foco). */
function MoneyField({
  id,
  label,
  cents,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  cents: number;
  placeholder: string;
  onChange: (cents: number) => void;
}) {
  const [text, setText] = useState(() => moneyInput(cents));
  return (
    <div>
      <label htmlFor={id} className={labelCls}>
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseMoney(e.target.value));
        }}
        placeholder={placeholder}
        className={inputCls}
      />
    </div>
  );
}

/** GIF/PNG vão como estão (animação/transparência); foto grande reduz. */
async function prepareImageFile(
  file: File,
): Promise<{
  dataBase64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
}> {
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
      const scale = Math.min(
        1,
        maxSide / Math.max(img.naturalWidth, img.naturalHeight),
      );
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
    /* envia o arquivo original abaixo */
  }
  const r = await fileToBase64(file);
  const mime = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
    r.mimeType,
  )
    ? (r.mimeType as "image/jpeg" | "image/png" | "image/webp" | "image/gif")
    : "image/jpeg";
  return { dataBase64: r.dataBase64, mimeType: mime };
}

async function uploadImage(upload: VisualUpload, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error(`“${file.name}” não é uma imagem.`);
  }
  const prepared = await prepareImageFile(file);
  const res =
    upload.kind === "admin"
      ? await api.uploadAdminImage({
          pin: upload.pin,
          dataBase64: prepared.dataBase64,
          mimeType: prepared.mimeType,
        })
      : await api.uploadAffiliateImage({
          sessionToken: affiliateSessionToken(),
          code: upload.code,
          dataBase64: prepared.dataBase64,
          mimeType: prepared.mimeType,
        });
  return res.url;
}

async function uploadVideo(upload: VisualUpload, file: File): Promise<string> {
  if (!file.type.startsWith("video/")) {
    throw new Error(`“${file.name}” não é um vídeo.`);
  }
  if (file.size > 30_000_000) {
    throw new Error("Vídeo maior que 30 MB — envie um vídeo mais curto.");
  }
  const mime = (
    file.type === "video/quicktime" || file.type === "video/webm"
      ? file.type
      : "video/mp4"
  ) as "video/mp4" | "video/quicktime" | "video/webm";
  const r = await fileToBase64(file);
  const res =
    upload.kind === "admin"
      ? await api.uploadAdminVideo({
          pin: upload.pin,
          dataBase64: r.dataBase64,
          mimeType: mime,
        })
      : await api.uploadAffiliateVideo({
          sessionToken: affiliateSessionToken(),
          code: upload.code,
          dataBase64: r.dataBase64,
          mimeType: mime,
        });
  return res.url;
}

/** Botão de upload (galeria do celular/PC) + colar link, para imagem. */
function ImageAddControls({
  upload,
  onAdd,
  multiple = true,
  idPrefix,
  label = "Enviar da galeria / aparelho",
}: {
  upload: VisualUpload;
  onAdd: (urls: string[]) => void;
  multiple?: boolean;
  idPrefix: string;
  label?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const handle = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErr("");
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        urls.push(await uploadImage(upload, file));
        if (!multiple) break;
      }
      if (urls.length > 0) onAdd(urls);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={`${idPrefix}-file`}
          className={`${btnPrimary} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload size={16} /> {busy ? "Enviando…" : label}
        </label>
        <input
          ref={fileRef}
          id={`${idPrefix}-file`}
          type="file"
          accept="image/*"
          multiple={multiple}
          className="sr-only"
          aria-label="Escolher imagem da galeria ou do aparelho"
          onChange={(e) => void handle(e.target.files)}
        />
        <span className="text-xs text-[var(--dim)]">
          JPG, PNG, WebP ou GIF animado, até 10 MB
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (link.trim()) {
                onAdd([link.trim()]);
                setLink("");
              }
            }
          }}
          placeholder="Ou cole o link da imagem: https://…/foto.jpg"
          maxLength={2000}
          aria-label="Colar link da imagem"
          className={`${inputCls} min-w-[200px] flex-1`}
        />
        <button
          type="button"
          disabled={!link.trim()}
          onClick={() => {
            onAdd([link.trim()]);
            setLink("");
          }}
          className={btnGhost}
        >
          <Link2 size={15} /> Por link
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

/** Trocar uma imagem única: prévia + upload/link + remover. */
export function SingleImageControl({
  upload,
  value,
  onChange,
  idPrefix,
  label,
}: {
  upload: VisualUpload;
  value: string;
  onChange: (v: string) => void;
  idPrefix: string;
  label: string;
}) {
  return (
    <div>
      <span className={labelCls}>{label}</span>
      {value ? (
        <div className="relative mb-2 w-fit">
          <img
            src={resolveMedia(value)}
            alt={label}
            className="max-h-[180px] rounded-xl object-contain"
            loading="lazy"
          />
          <button
            type="button"
            aria-label={`Remover ${label}`}
            onClick={() => onChange("")}
            className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <p className="mb-2 text-sm text-[var(--dim)]">Nenhuma imagem ainda.</p>
      )}
      <ImageAddControls
        upload={upload}
        multiple={false}
        idPrefix={idPrefix}
        label={value ? "Trocar imagem" : "Enviar imagem"}
        onAdd={(urls) => {
          if (urls[0]) onChange(urls[0]);
        }}
      />
    </div>
  );
}

/** Vídeo único: prévia + upload/link + remover. */
function VideoControl({
  upload,
  value,
  onChange,
  idPrefix,
}: {
  upload: VisualUpload;
  value: string;
  onChange: (v: string) => void;
  idPrefix: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative max-w-[320px] overflow-hidden rounded-xl bg-black">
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
        <p className="text-sm text-[var(--dim)]">Nenhum vídeo ainda.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={`${idPrefix}-file`}
          className={`${btnPrimary} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload size={16} /> {busy ? "Enviando…" : "Enviar vídeo da galeria"}
        </label>
        <input
          ref={fileRef}
          id={`${idPrefix}-file`}
          type="file"
          accept="video/*"
          className="sr-only"
          aria-label="Escolher vídeo da galeria ou do aparelho"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setErr("");
            setBusy(true);
            uploadVideo(upload, file)
              .then(onChange)
              .catch((ex: unknown) =>
                setErr(
                  ex instanceof Error ? ex.message : "Não foi possível enviar.",
                ),
              )
              .finally(() => {
                setBusy(false);
                if (fileRef.current) fileRef.current.value = "";
              });
          }}
        />
        <span className="text-xs text-[var(--dim)]">MP4, MOV ou WEBM, até 30 MB</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="Ou cole o link do vídeo: https://…/video.mp4"
          maxLength={2000}
          aria-label="Colar link do vídeo"
          className={`${inputCls} min-w-[200px] flex-1`}
        />
        <button
          type="button"
          disabled={!link.trim()}
          onClick={() => {
            onChange(link.trim());
            setLink("");
          }}
          className={btnGhost}
        >
          <Link2 size={15} /> Por link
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

type Section =
  | "gallery"
  | "badges"
  | "title"
  | "price"
  | "variations"
  | "description"
  | "video"
  | "blocks"
  | "specs"
  | "beforeAfter"
  | "reviews"
  | "settings";

const SECTION_LABEL: Record<Section, string> = {
  gallery: "Fotos do produto",
  badges: "Selos e categoria",
  title: "Título e subtítulo",
  price: "Preço e desconto por quantidade",
  variations: "Variações",
  description: "Descrição",
  video: "Vídeo do produto",
  blocks: "Blocos da descrição",
  specs: "Características",
  beforeAfter: "Antes e depois",
  reviews: "Avaliações de clientes",
  settings: "Mercado, idioma e comissão",
};

export function VisualEditor({
  initial,
  heading,
  note,
  caps,
  upload,
  onSave,
  onPublish,
  publishLabel = "Publicar",
  onClose,
}: {
  initial: VisualProductData;
  heading: string;
  note?: string;
  caps: VisualCaps;
  upload: VisualUpload;
  onSave: (data: VisualProductData) => Promise<void>;
  onPublish?: (data: VisualProductData) => Promise<string | void>;
  publishLabel?: string;
  onClose: () => void;
}) {
  const { t: tr } = useLocale();
  // Oferta real da loja (ledzinho + barra + faixa vermelha) para a
  // prévia ser exatamente como o cliente vê, editável no Admin.
  const storeQuery = useQuery({ queryKey: ["store"], queryFn: () => api.getStore({}) });
  const offerSettings = storeQuery.data?.settings;
  const [data, setData] = useState<VisualProductData>(() =>
    structuredClone(initial),
  );
  const [snapshot, setSnapshot] = useState(() => JSON.stringify(initial));
  const [lang, setLang] = useState<"pt" | "en">("pt");
  const [section, setSection] = useState<Section | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const dirty = useMemo(
    () => JSON.stringify(data) !== snapshot,
    [data, snapshot],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (patch: Partial<VisualProductData>) =>
    setData((d) => ({ ...d, ...patch }));

  const close = () => {
    if (
      dirty &&
      !window.confirm(
        "Você tem alterações não salvas. Sair sem salvar mesmo assim?",
      )
    ) {
      return;
    }
    onClose();
  };

  const save = async () => {
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      await onSave(structuredClone(data));
      setSnapshot(JSON.stringify(data));
      setMsg(
        `Salvo às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} ✓`,
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    if (!onPublish) return;
    setPublishing(true);
    setErr("");
    setMsg("");
    try {
      const result = await onPublish(structuredClone(data));
      setSnapshot(JSON.stringify(data));
      setMsg(
        typeof result === "string" && result
          ? result
          : "Publicado ✓ A página já está valendo na loja.",
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao publicar.");
    } finally {
      setPublishing(false);
    }
  };

  const en = lang === "en" && caps.english;
  const dispTitle = en ? data.titleEn || data.title : data.title;
  const dispSubtitle = en ? data.subtitleEn || data.subtitle : data.subtitle;
  const dispDescription = en
    ? data.descriptionEn || data.description
    : data.description;
  const dispSpecs = en && data.specsEn.length > 0 ? data.specsEn : data.specs;
  const dispVariations =
    en && data.variationsEn.length > 0 ? data.variationsEn : data.variations;
  const dispBlocks =
    en && data.descriptionBlocksEn.length > 0
      ? data.descriptionBlocksEn
      : data.descriptionBlocks;
  const discount =
    data.compareAtCents > data.priceCents && data.priceCents > 0
      ? Math.round((1 - data.priceCents / data.compareAtCents) * 100)
      : 0;
  const shownTiers = data.quantityTiers.filter((t) => t.percent > 0);

  /** Bloco clicável da página montada: contorno + selo "Editar". */
  const Block = ({
    id,
    label,
    children,
    className = "",
  }: {
    id: Section;
    label: string;
    children: ReactNode;
    className?: string;
  }) => (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Editar: ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        setSection(id);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setSection(id);
        }
      }}
      className={`relative cursor-pointer rounded-2xl outline-2 outline-offset-2 outline-transparent transition hover:outline-dashed hover:outline-[var(--accent)] focus:outline-dashed focus:outline-[var(--accent)] ${
        section === id ? "outline-dashed outline-[var(--accent)]" : ""
      } ${className}`}
    >
      <span className="pointer-events-none absolute -top-3 right-3 z-10 flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow">
        <Pencil size={11} /> {label}
      </span>
      {children}
    </div>
  );

  const EmptyBlock = ({ id, label }: { id: Section; label: string }) => (
    <Block id={id} label={label} className="mt-6">
      <p className="rounded-2xl border-2 border-dashed border-[var(--border)] px-4 py-5 text-center text-sm font-bold text-[var(--dim)]">
        + {label} — toque para adicionar
      </p>
    </Block>
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)]">
      {/* Barra do editor: voltar, idioma, salvar e publicar sempre à mão */}
      <div className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)] pt-safe shadow-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-3 py-2.5">
          <button
            type="button"
            onClick={close}
            className="flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-extrabold text-[var(--accent)]"
          >
            <ArrowLeft size={18} /> Voltar
          </button>
          <p className="font-display min-w-0 flex-1 truncate text-base font-black">
            {heading}
            {dirty && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                alterações não salvas
              </span>
            )}
          </p>
          {caps.english && (
            <span
              className="flex overflow-hidden rounded-full border-2 border-[var(--border)]"
              role="group"
              aria-label="Idioma da página editada"
            >
              {(
                [
                  ["pt", "Português"],
                  ["en", "English"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={lang === id}
                  onClick={() => setLang(id)}
                  className={`min-h-10 px-3.5 text-sm font-extrabold ${
                    lang === id
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--dim)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </span>
          )}
          <button
            type="button"
            disabled={saving || publishing}
            onClick={() => void save()}
            className={btnPrimary}
          >
            <Save size={16} /> {saving ? "Salvando…" : "Salvar"}
          </button>
          {onPublish && (
            <button
              type="button"
              disabled={saving || publishing}
              onClick={() => void publish()}
              className="font-display flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-extrabold text-white disabled:opacity-50"
            >
              <Rocket size={16} /> {publishing ? "Publicando…" : publishLabel}
            </button>
          )}
        </div>
        {/* Atalhos das seções: no celular, achar descrição/GIF e
            características sem precisar rolar a página inteira. */}
        <nav aria-label="Seções editáveis" className="mx-auto flex max-w-5xl gap-1.5 overflow-x-auto px-3 pb-2.5">
          {([
            ["gallery", "Fotos"],
            ["title", "Título"],
            ["price", "Preço"],
            ["description", "Descrição"],
            ["blocks", "Descrição em blocos / GIF"],
            ["specs", "Características"],
            ["video", "Vídeo"],
            ["beforeAfter", "Antes e depois"],
            ["reviews", "Avaliações"],
            ["badges", "Selos e categoria"],
            ["variations", "Variações"],
          ] as Array<[Section, string]>).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setSection(id)}
              className={`min-h-10 shrink-0 rounded-full border px-3 text-[13px] font-extrabold ${section === id ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-[var(--accent)]"}`}>
              {label}
            </button>
          ))}
        </nav>
        <p className="mx-auto max-w-5xl px-4 pb-2.5 text-xs font-semibold text-[var(--dim)]">
          👆 Toque em qualquer bloco da página para editar ali — foto, título,
          preço, descrição… A página abaixo é exatamente como o cliente vê.
          {note ? ` ${note}` : ""}
        </p>
        {msg && (
          <p className="mx-auto flex max-w-5xl items-center gap-1.5 px-4 pb-2.5 text-sm font-extrabold text-emerald-700">
            <Check size={16} /> {msg}
          </p>
        )}
        {err && (
          <p
            role="alert"
            className="mx-auto max-w-5xl px-4 pb-2.5 text-sm font-extrabold text-red-600"
          >
            {err}
          </p>
        )}
      </div>

      {/* A página de vendas montada, no design da VF Shop: ledzinho +
          oferta com cronômetro iguais aos da página pública */}
      {offerSettings ? (
        <OfferTopBar settings={offerSettings} sticky={false} />
      ) : (
        <div className="bg-[#0e1b2c] text-white">
          <p className="flex items-center justify-center gap-2 px-3 py-2 text-center text-sm font-semibold">
            <Zap size={15} className="text-[var(--orange)]" />
            <span translate="no" className="notranslate">
              {tr("product.offerBar")}
            </span>
          </p>
        </div>
      )}
      <main className="mx-auto max-w-5xl pb-40">
        <div className="grid min-w-0 gap-0 md:grid-cols-2 md:gap-6 md:px-4 md:pt-5">
          {/* Galeria */}
          <Block id="gallery" label="Fotos" className="bg-[var(--surface)] md:shadow-sm">
            <div className="relative">
              {data.photos.length > 0 ? (
                <img
                  src={resolveMedia(data.photos[photoIdx] ?? data.photos[0] ?? "")}
                  alt={dispTitle}
                  className="aspect-square w-full object-cover md:rounded-t-2xl"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center bg-[var(--space-surface-alt)] px-6 text-center font-bold text-[var(--dim)]">
                  Sem foto ainda — toque aqui para enviar da galeria
                </div>
              )}
              {discount > 0 && (
                <span className="absolute right-3 top-3 rounded-full bg-[#00a650] px-3 py-1 font-display text-sm font-black text-white">
                  -{discount}%
                </span>
              )}
            </div>
            {data.photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto px-3 py-3">
                {data.photos.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    aria-label={`Ver foto ${i + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoIdx(i);
                    }}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                      photoIdx === i
                        ? "border-[var(--accent)]"
                        : "border-transparent opacity-70"
                    }`}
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
            {offerSettings && <OfferRedStrip settings={offerSettings} className="mx-3 my-3" />}
          </Block>

          <div className="min-w-0 bg-[var(--surface)] px-4 py-5 md:rounded-2xl md:shadow-sm">
            {(caps.badges || caps.category) &&
              (data.badges.length > 0 || data.category ? (
                <Block id="badges" label="Selos">
                  <p className="flex flex-wrap gap-1.5 pb-1">
                    {data.category && (
                      <span className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-0.5 text-xs font-bold text-[var(--dim)]">
                        {data.category}
                      </span>
                    )}
                    {data.badges.map((b, i) => (
                      <span
                        key={i}
                        className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800"
                      >
                        {b}
                      </span>
                    ))}
                  </p>
                </Block>
              ) : (
                <EmptyBlock id="badges" label="Selos e categoria" />
              ))}

            <Block id="title" label="Título" className="mt-2">
              <h1 className="text-lg font-bold leading-snug">
                {dispTitle || "Título do produto — toque para escrever"}
              </h1>
              {dispSubtitle ? (
                <p className="mt-1 text-sm text-[var(--dim)]">{dispSubtitle}</p>
              ) : (
                <p className="mt-1 text-sm italic text-[var(--dim)]">
                  Subtítulo (opcional) — toque no título para adicionar
                </p>
              )}
              {en && !data.titleEn && (
                <p className="mt-1 text-xs font-bold text-amber-700">
                  Ainda sem título em inglês — mostrando o português. Toque
                  para escrever a versão em inglês.
                </p>
              )}
            </Block>

            <Block id="price" label="Preço" className="mt-4">
              <div>
                {data.compareAtCents > data.priceCents && data.priceCents > 0 && (
                  <p className="text-xs text-[var(--dim)]">
                    De <s>{fmtBRL(data.compareAtCents)}</s>
                  </p>
                )}
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[32px] font-black leading-none">
                    {data.priceCents > 0
                      ? fmtBRL(data.priceCents)
                      : "Preço em definição"}
                  </span>
                  {discount > 0 && (
                    <span className="rounded bg-[#00a650] px-1.5 py-0.5 text-xs font-bold text-white">
                      {discount}% OFF
                    </span>
                  )}
                </p>
                {caps.priceUsd && (
                  <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                    Fora do Brasil:{" "}
                    {data.priceUsdCents > 0
                      ? fmtUSD(data.priceUsdCents)
                      : "converter do R$ pela taxa do Admin"}
                    {data.compareAtUsdCents > data.priceUsdCents &&
                    data.priceUsdCents > 0
                      ? ` (de ${fmtUSD(data.compareAtUsdCents)})`
                      : ""}{" "}
                    · PayPal
                  </p>
                )}
                {shownTiers.length > 0 && (
                  <div className="mt-3 rounded-xl border border-[var(--border)] px-4 py-3">
                    <p className="text-sm font-extrabold">
                      Desconto por quantidade
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm">
                      {shownTiers.map((t, i) => (
                        <li key={i}>
                          {t.minQty} {t.minQty === 1 ? "unidade" : "unidades"} ou
                          mais: {t.percent}% OFF
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {caps.freeShipping && (
                  <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
                    <Truck size={17} className="text-[var(--accent)]" />
                    {data.freeShipping
                      ? "Frete grátis neste produto"
                      : "Frete calculado no checkout"}
                  </p>
                )}
              </div>
            </Block>

            {caps.variations &&
              (dispVariations.length > 0 ? (
                <Block id="variations" label="Variações" className="mt-4">
                  <div className="space-y-3">
                    {dispVariations.map((v, vi) => (
                      <div key={vi}>
                        <p className="text-sm font-bold">
                          {v.name}:{" "}
                          <span className="font-semibold text-[var(--dim)]">
                            {v.options[0]?.label ?? ""}
                          </span>
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {v.options.map((o, oi) => (
                            <span
                              key={oi}
                              className={`flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold ${
                                oi === 0
                                  ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                                  : "border-[var(--border)]"
                              }`}
                            >
                              {o.photo ? (
                                <img
                                  src={resolveMedia(o.photo)}
                                  alt=""
                                  className="h-6 w-6 rounded-full object-cover"
                                  loading="lazy"
                                />
                              ) : null}
                              {o.label}
                              {o.priceDeltaCents > 0 && (
                                <span className="text-xs font-semibold">
                                  + {fmtBRL(o.priceDeltaCents)}
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </Block>
              ) : (
                <EmptyBlock id="variations" label="Variações (cor, tamanho…)" />
              ))}

            <div className="mt-5 space-y-2.5" aria-hidden="true">
              <p className="font-display flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#3483fa] py-3.5 text-lg font-black uppercase text-white">
                <Zap size={20} /> Comprar agora
              </p>
              <p className="font-display flex min-h-12 w-full items-center justify-center rounded-full bg-[#d9e7fa] font-extrabold text-[#3483fa]">
                Adicionar à sacola
              </p>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-sm">
              <BadgeCheck size={16} className="shrink-0 text-[var(--accent)]" />
              <span className="text-[var(--dim)]">
                Vendido por{" "}
                <span translate="no" className="notranslate">
                  VF Shop
                </span>
              </span>
            </p>
            <p className="mt-2 flex items-center gap-2 text-sm">
              <ShieldCheck size={17} className="text-[var(--accent)]" /> Compra
              protegida
            </p>

            <Block id="description" label="Descrição" className="mt-6">
              <div className="border-t border-[var(--border)] pt-4">
                <h2 className="font-display text-lg font-extrabold">Descrição</h2>
                {dispDescription ? (
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                    {dispDescription}
                  </p>
                ) : (
                  <p className="mt-2 text-sm italic text-[var(--dim)]">
                    Sem descrição ainda — toque para escrever.
                  </p>
                )}
                {data.descriptionImage && (
                  <img
                    src={resolveMedia(data.descriptionImage)}
                    alt=""
                    className="mt-4 w-full rounded-2xl object-cover"
                    loading="lazy"
                  />
                )}
              </div>
            </Block>

            {caps.video &&
              (data.videoUrl ? (
                <Block id="video" label="Vídeo" className="mt-6">
                  <video
                    src={resolveMedia(data.videoUrl)}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full rounded-2xl bg-black"
                  />
                </Block>
              ) : (
                <EmptyBlock id="video" label="Vídeo do produto" />
              ))}

            {caps.blocks &&
              (dispBlocks.length > 0 ? (
                <Block id="blocks" label="Blocos" className="mt-6">
                  <div className="space-y-4 border-t border-[var(--border)] pt-4">
                    {dispBlocks.map((b, i) => (
                      <div key={i}>
                        {b.type === "heading" ? (
                          <h3 className="font-display text-base font-extrabold">
                            {b.content}
                          </h3>
                        ) : b.type === "text" ? (
                          <p className="whitespace-pre-wrap text-sm leading-relaxed">
                            {b.content}
                          </p>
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
                </Block>
              ) : (
                <EmptyBlock
                  id="blocks"
                  label="Blocos da descrição (texto, imagem, GIF, vídeo)"
                />
              ))}

            {caps.specs &&
              (dispSpecs.length > 0 ? (
                <Block id="specs" label="Características" className="mt-6">
                  <div className="border-t border-[var(--border)] pt-4">
                    <h2 className="font-display text-lg font-extrabold">
                      Características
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
                </Block>
              ) : (
                <EmptyBlock id="specs" label="Características" />
              ))}

            {caps.beforeAfter &&
              (data.beforeAfter?.before && data.beforeAfter?.after ? (
                <Block id="beforeAfter" label="Antes e depois" className="mt-6">
                  <div className="border-t border-[var(--border)] pt-4">
                    <h2 className="font-display text-lg font-extrabold">
                      Antes e depois
                    </h2>
                    <p className="mb-3 mt-1 text-sm text-[var(--dim)]">
                      Arraste a divisória para comparar — é assim que o cliente
                      vê. Toque no título para trocar as fotos.
                    </p>
                    {/* Prévia com o mesmo slider da página do cliente:
                        arrastar move a divisória; toque curto abre a edição. */}
                    <BeforeAfterSlider
                      before={resolveMedia(data.beforeAfter.before)}
                      after={resolveMedia(data.beforeAfter.after)}
                      beforeLabel="Antes"
                      afterLabel="Depois"
                      dragAriaLabel="Arrastar para comparar antes e depois"
                      dividerAriaLabel="Posição da divisória antes e depois"
                    />
                  </div>
                </Block>
              ) : (
                <EmptyBlock id="beforeAfter" label="Antes e depois" />
              ))}

            {caps.reviews &&
              (data.importedReviews.length > 0 ? (
                <Block id="reviews" label="Avaliações" className="mt-6">
                  <div className="border-t border-[var(--border)] pt-4">
                    <h2 className="font-display text-lg font-extrabold">
                      Avaliações de clientes ({data.importedReviews.length})
                    </h2>
                    <p className="mt-1 text-sm font-semibold text-[var(--accent)]">
                      Toque neste bloco para adicionar, editar ou remover
                      avaliações — nome, nota, data, comentário, foto e vídeo.
                    </p>
                    <ul className="mt-3 space-y-3">
                      {data.importedReviews.map((r, i) => (
                        <li
                          key={i}
                          className="rounded-2xl border border-[var(--border)] p-4"
                        >
                          <p className="flex items-center gap-2 text-sm font-bold">
                            {r.rating > 0 && (
                              <span className="flex items-center gap-1 text-amber-500">
                                <Star
                                  size={15}
                                  className="fill-amber-400 text-amber-400"
                                />
                                {r.rating}
                              </span>
                            )}
                            {r.name}
                            {r.date && (
                              <span className="font-normal text-[var(--dim)]">
                                {r.date.slice(0, 10)}
                              </span>
                            )}
                          </p>
                          {r.body && (
                            <p className="mt-1.5 text-[15px] leading-relaxed">
                              {r.body}
                            </p>
                          )}
                          {r.photoUrl && (
                            <img
                              src={resolveMedia(r.photoUrl)}
                              alt=""
                              className="mt-2 h-20 w-20 rounded-lg object-cover"
                              loading="lazy"
                            />
                          )}
                          {r.videoUrl && (
                            <video
                              src={resolveMedia(r.videoUrl)}
                              controls
                              playsInline
                              preload="metadata"
                              className="mt-2 max-h-[200px] w-full rounded-xl bg-black"
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Block>
              ) : (
                <EmptyBlock id="reviews" label="Avaliações de clientes — nenhuma ainda" />
              ))}

            {(caps.settings || caps.commission) && (
              <button
                type="button"
                onClick={() => setSection("settings")}
                className={`${btnGhost} mt-8 w-full justify-center`}
              >
                <Pencil size={15} /> {SECTION_LABEL.settings}
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Painel de edição do bloco tocado: embaixo no celular, ao lado
          no computador — a página continua visível e atualiza na hora. */}
      {section && (
        <div
          className="fixed inset-x-0 bottom-0 z-[60] flex max-h-[72vh] flex-col rounded-t-3xl bg-[var(--surface)] shadow-2xl sm:inset-x-auto sm:right-0 sm:top-0 sm:h-full sm:max-h-none sm:w-[410px] sm:rounded-none"
          role="dialog"
          aria-label={`Editar: ${SECTION_LABEL[section]}`}
        >
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
            <p className="font-display flex-1 text-base font-black">
              {SECTION_LABEL[section]}
              {en && section !== "gallery" && section !== "settings"
                ? " (English)"
                : ""}
            </p>
            <button
              type="button"
              aria-label="Fechar painel de edição"
              onClick={() => setSection(null)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--space-surface-alt)]"
            >
              <X size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 pb-24">
            {section === "gallery" && (
              <>
                <p className="text-sm text-[var(--dim)]">
                  Toque numa foto para trocar, use as setas para mudar a ordem
                  (a primeira é a capa) ou envie fotos novas da galeria.
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {data.photos.map((src, i) => (
                    <div key={`${src}-${i}`}>
                      <div className="relative aspect-square overflow-hidden rounded-xl border border-[var(--border)]">
                        <img
                          src={resolveMedia(src)}
                          alt={`Foto ${i + 1}`}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                        <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
                          {i + 1}
                          {i === 0 ? " · capa" : ""}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remover foto ${i + 1}`}
                          onClick={() =>
                            set({
                              photos: data.photos.filter((_, j) => j !== i),
                            })
                          }
                          className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="mt-1 flex justify-center gap-1">
                        <button
                          type="button"
                          aria-label={`Mover foto ${i + 1} para trás`}
                          disabled={i === 0}
                          onClick={() => {
                            const arr = [...data.photos];
                            const tmp = arr[i - 1]!;
                            arr[i - 1] = arr[i]!;
                            arr[i] = tmp;
                            set({ photos: arr });
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30"
                        >
                          <ArrowLeft size={15} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Mover foto ${i + 1} para frente`}
                          disabled={i === data.photos.length - 1}
                          onClick={() => {
                            const arr = [...data.photos];
                            const tmp = arr[i + 1]!;
                            arr[i + 1] = arr[i]!;
                            arr[i] = tmp;
                            set({ photos: arr });
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30"
                        >
                          <ArrowRight size={15} />
                        </button>
                      </div>
                      <ImageAddControls
                        upload={upload}
                        multiple={false}
                        idPrefix={`ve-photo-${i}`}
                        label="Trocar"
                        onAdd={(urls) => {
                          if (urls[0])
                            set({
                              photos: data.photos.map((u, j) =>
                                j === i ? urls[0]! : u,
                              ),
                            });
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <span className={labelCls}>Adicionar fotos</span>
                  <ImageAddControls
                    upload={upload}
                    idPrefix="ve-photos-add"
                    onAdd={(urls) =>
                      set({ photos: [...data.photos, ...urls].slice(0, 20) })
                    }
                  />
                </div>
              </>
            )}

            {section === "badges" && (
              <>
                {caps.category && (
                  <div>
                    <label htmlFor="ve-category" className={labelCls}>
                      Categoria
                    </label>
                    <select
                      id="ve-category"
                      value={data.category}
                      onChange={(e) => set({ category: e.target.value })}
                      className={inputCls}
                    >
                      <option value="">Sem categoria (sugerida na importação)</option>
                      <option value="utensilios-de-cozinha">Utensílios de Cozinha</option>
                      <option value="eletronicos">Eletrônicos</option>
                      <option value="casa-e-decoracao">Casa e Decoração</option>
                      <option value="pet">Pet</option>
                      <option value="beleza-e-cuidados">Beleza e Cuidados</option>
                      <option value="ferramentas-e-utilidades">Ferramentas e Utilidades</option>
                      <option value="esporte-e-lazer">Esporte e Lazer</option>
                      <option value="infantil">Infantil</option>
                      {data.category &&
                        ![
                          "utensilios-de-cozinha","eletronicos","casa-e-decoracao","pet",
                          "beleza-e-cuidados","ferramentas-e-utilidades","esporte-e-lazer","infantil",
                        ].includes(data.category) && (
                          <option value={data.category}>{data.category}</option>
                        )}
                    </select>
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      O nicho decide em qual categoria da loja o produto aparece.
                    </p>
                  </div>
                )}
                {caps.badges && (
                  <div>
                    <span className={labelCls}>Selos</span>
                    <div className="flex flex-wrap gap-1.5">
                      {data.badges.map((b, i) => (
                        <span
                          key={`${b}-${i}`}
                          className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800"
                        >
                          {b}
                          <button
                            type="button"
                            aria-label={`Remover selo ${b}`}
                            onClick={() =>
                              set({
                                badges: data.badges.filter((_, j) => j !== i),
                              })
                            }
                            className="flex h-4 w-4 items-center justify-center rounded-full bg-black/10"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                    </div>
                    <BadgeAdder
                      onAdd={(b) => set({ badges: [...data.badges, b].slice(0, 10) })}
                    />
                  </div>
                )}
              </>
            )}

            {section === "title" && (
              <>
                <div>
                  <label htmlFor="ve-title" className={labelCls}>
                    {en ? "Título em inglês" : "Título"}
                  </label>
                  <textarea
                    id="ve-title"
                    rows={2}
                    value={en ? data.titleEn : data.title}
                    onChange={(e) =>
                      en
                        ? set({ titleEn: e.target.value })
                        : set({ title: e.target.value })
                    }
                    placeholder={en ? data.title : "Nome do produto"}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="ve-subtitle" className={labelCls}>
                    {en ? "Subtítulo em inglês" : "Subtítulo"}
                  </label>
                  <input
                    id="ve-subtitle"
                    value={en ? data.subtitleEn : data.subtitle}
                    onChange={(e) =>
                      en
                        ? set({ subtitleEn: e.target.value })
                        : set({ subtitle: e.target.value })
                    }
                    placeholder={en ? data.subtitle : "Frase curta abaixo do título"}
                    className={inputCls}
                  />
                </div>
                {caps.english && !en && (
                  <p className="text-xs text-[var(--dim)]">
                    Para editar a versão em inglês, toque em “English” no topo
                    do editor.
                  </p>
                )}
              </>
            )}

            {section === "price" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <MoneyField id="ve-price" label="Preço (R$)" cents={data.priceCents} placeholder="129,90" onChange={(v) => set({ priceCents: v })} />
                  <MoneyField id="ve-compare" label="Preço “de” (R$)" cents={data.compareAtCents} placeholder="249,90" onChange={(v) => set({ compareAtCents: v })} />
                </div>
                {data.priceCents <= 0 && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                    Sem preço o produto fica “Preço em definição” e não vende.
                  </p>
                )}
                {caps.priceUsd && (
                  <div className="rounded-xl border border-[var(--border)] p-3">
                    <p className="text-sm font-extrabold">
                      Preço para a gringa (US$)
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <MoneyField id="ve-price-usd" label="Preço (US$)" cents={data.priceUsdCents} placeholder="25,98" onChange={(v) => set({ priceUsdCents: v })} />
                      <MoneyField id="ve-compare-usd" label="Preço “de” (US$)" cents={data.compareAtUsdCents} placeholder="49,98" onChange={(v) => set({ compareAtUsdCents: v })} />
                    </div>
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      Vazio = converter do preço em R$ pela taxa do dólar do
                      Admin.
                    </p>
                  </div>
                )}
                {caps.tiers && (
                  <div>
                    <span className={labelCls}>Desconto por quantidade</span>
                    <p className="text-xs text-[var(--dim)]">
                      Sem faixas aqui, vale o desconto global da loja (10% em 2
                      unidades, 20% em 3).
                    </p>
                    <div className="mt-2 space-y-2">
                      {data.quantityTiers.map((t, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={t.minQty}
                            aria-label={`Quantidade mínima da faixa ${i + 1}`}
                            onChange={(e) =>
                              set({
                                quantityTiers: data.quantityTiers.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        minQty: Math.max(
                                          1,
                                          Number(e.target.value) || 1,
                                        ),
                                      }
                                    : x,
                                ),
                              })
                            }
                            className={`${inputCls} max-w-[90px]`}
                          />
                          <span className="text-sm">un. ou mais →</span>
                          <input
                            type="number"
                            min={0}
                            max={90}
                            value={t.percent}
                            aria-label={`Desconto da faixa ${i + 1}`}
                            onChange={(e) =>
                              set({
                                quantityTiers: data.quantityTiers.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        percent: Math.max(
                                          0,
                                          Math.min(
                                            90,
                                            Number(e.target.value) || 0,
                                          ),
                                        ),
                                      }
                                    : x,
                                ),
                              })
                            }
                            className={`${inputCls} max-w-[90px]`}
                          />
                          <span className="text-sm font-semibold">% OFF</span>
                          <button
                            type="button"
                            aria-label={`Remover faixa ${i + 1}`}
                            onClick={() =>
                              set({
                                quantityTiers: data.quantityTiers.filter(
                                  (_, j) => j !== i,
                                ),
                              })
                            }
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        set({
                          quantityTiers: [
                            ...data.quantityTiers,
                            {
                              minQty:
                                (data.quantityTiers[
                                  data.quantityTiers.length - 1
                                ]?.minQty ?? 1) + 1,
                              percent: 10,
                            },
                          ],
                        })
                      }
                      className={`${btnGhost} mt-2`}
                    >
                      <Plus size={15} /> Adicionar faixa
                    </button>
                  </div>
                )}
                {caps.freeShipping && (
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={data.freeShipping}
                      onChange={(e) =>
                        set({ freeShipping: e.target.checked })
                      }
                      className="h-5 w-5 accent-[#0b7ab8]"
                    />
                    Frete grátis neste produto
                  </label>
                )}
              </>
            )}

            {section === "variations" && (
              <VariationsPanel
                upload={upload}
                variations={en ? data.variationsEn : data.variations}
                fallback={en ? data.variations : []}
                onCopyFallback={
                  en
                    ? () => set({ variationsEn: structuredClone(data.variations) })
                    : undefined
                }
                onChange={(variations) =>
                  en ? set({ variationsEn: variations }) : set({ variations })
                }
              />
            )}

            {section === "description" && (
              <>
                <div>
                  <label htmlFor="ve-desc" className={labelCls}>
                    {en ? "Descrição em inglês" : "Descrição"}
                  </label>
                  <textarea
                    id="ve-desc"
                    rows={8}
                    value={en ? data.descriptionEn : data.description}
                    onChange={(e) =>
                      en
                        ? set({ descriptionEn: e.target.value })
                        : set({ description: e.target.value })
                    }
                    placeholder={
                      en ? data.description : "Conte o que o produto faz…"
                    }
                    className={inputCls}
                  />
                </div>
                {caps.descriptionImage && (
                  <SingleImageControl
                    upload={upload}
                    value={data.descriptionImage}
                    onChange={(v) => set({ descriptionImage: v })}
                    idPrefix="ve-descimg"
                    label="Imagem da descrição"
                  />
                )}
              </>
            )}

            {section === "video" && (
              <VideoControl
                upload={upload}
                value={data.videoUrl}
                onChange={(v) => set({ videoUrl: v })}
                idPrefix="ve-video"
              />
            )}

            {section === "blocks" && (
              <BlocksPanel
                upload={upload}
                blocks={en ? data.descriptionBlocksEn : data.descriptionBlocks}
                fallback={en ? data.descriptionBlocks : []}
                onCopyFallback={
                  en
                    ? () =>
                        set({
                          descriptionBlocksEn: structuredClone(
                            data.descriptionBlocks,
                          ),
                        })
                    : undefined
                }
                onChange={(blocks) =>
                  en
                    ? set({ descriptionBlocksEn: blocks })
                    : set({ descriptionBlocks: blocks })
                }
              />
            )}

            {section === "specs" && (
              <SpecsPanel
                specs={en ? data.specsEn : data.specs}
                fallback={en ? data.specs : []}
                onCopyFallback={
                  en ? () => set({ specsEn: structuredClone(data.specs) }) : undefined
                }
                onChange={(specs) =>
                  en ? set({ specsEn: specs }) : set({ specs })
                }
              />
            )}

            {section === "beforeAfter" && (
              <>
                <SingleImageControl
                  upload={upload}
                  value={data.beforeAfter?.before ?? ""}
                  onChange={(v) =>
                    set({
                      beforeAfter: {
                        before: v,
                        after: data.beforeAfter?.after ?? "",
                      },
                    })
                  }
                  idPrefix="ve-before"
                  label="Foto do ANTES"
                />
                <SingleImageControl
                  upload={upload}
                  value={data.beforeAfter?.after ?? ""}
                  onChange={(v) =>
                    set({
                      beforeAfter: {
                        before: data.beforeAfter?.before ?? "",
                        after: v,
                      },
                    })
                  }
                  idPrefix="ve-after"
                  label="Foto do DEPOIS"
                />
                {data.beforeAfter &&
                  (!data.beforeAfter.before || !data.beforeAfter.after) && (
                    <p className="text-xs font-semibold text-amber-700">
                      O antes/depois só aparece na página com as duas fotos.
                    </p>
                  )}
              </>
            )}

            {section === "reviews" && (
              <ReviewsPanel
                upload={upload}
                reviews={data.importedReviews}
                onChange={(importedReviews) => set({ importedReviews })}
              />
            )}

            {section === "settings" && (
              <>
                {caps.settings && (
                  <>
                    <div>
                      <label htmlFor="ve-market" className={labelCls}>
                        Mercado
                      </label>
                      <select
                        id="ve-market"
                        value={data.market}
                        onChange={(e) =>
                          set({
                            market: e.target.value as VisualProductData["market"],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="br">Brasil</option>
                        <option value="intl">Internacional</option>
                        <option value="both">Ambos</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ve-language" className={labelCls}>
                        Idioma da página
                      </label>
                      <select
                        id="ve-language"
                        value={data.language}
                        onChange={(e) =>
                          set({
                            language: e.target
                              .value as VisualProductData["language"],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="auto">Automático</option>
                        <option value="en">English</option>
                        <option value="es">Español</option>
                      </select>
                    </div>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={data.active}
                        onChange={(e) => set({ active: e.target.checked })}
                        className="h-5 w-5 accent-[#0b7ab8]"
                      />
                      Ativo na vitrine
                    </label>
                  </>
                )}
                {caps.commission && (
                  <div>
                    <span className={labelCls}>
                      Comissão do afiliado neste produto
                    </span>
                    <p className="text-xs text-[var(--dim)]">
                      Vale mais que a % geral do afiliado. 0 = vale a % dele.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <select
                        value={data.commissionType}
                        onChange={(e) =>
                          set({
                            commissionType: e.target
                              .value as VisualProductData["commissionType"],
                          })
                        }
                        className={`${inputCls} max-w-[180px]`}
                        aria-label="Tipo de comissão"
                      >
                        <option value="percent">% da venda</option>
                        <option value="fixed">Valor fixo (R$)</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step={data.commissionType === "fixed" ? "0.01" : "1"}
                        value={
                          data.commissionType === "fixed"
                            ? String(data.commissionValue / 100)
                            : String(data.commissionValue)
                        }
                        onChange={(e) =>
                          set({
                            commissionValue:
                              data.commissionType === "fixed"
                                ? parseMoney(e.target.value)
                                : Math.round(Number(e.target.value) || 0),
                          })
                        }
                        inputMode="decimal"
                        aria-label="Valor da comissão"
                        className={`${inputCls} max-w-[130px]`}
                      />
                      <span className="text-sm font-semibold">
                        {data.commissionType === "fixed"
                          ? "R$ por unidade"
                          : "% por venda"}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 pb-safe">
            <button
              type="button"
              disabled={saving || publishing}
              onClick={() => void save()}
              className={`${btnPrimary} flex-1 justify-center`}
            >
              <Save size={16} /> {saving ? "Salvando…" : "Salvar alterações"}
            </button>
            {onPublish && (
              <button
                type="button"
                disabled={saving || publishing}
                onClick={() => void publish()}
                className="font-display flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-extrabold text-white disabled:opacity-50"
              >
                <Rocket size={16} /> {publishing ? "Publicando…" : publishLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BadgeAdder({ onAdd }: { onAdd: (b: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="mt-2 flex gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (value.trim()) {
              onAdd(value.trim());
              setValue("");
            }
          }
        }}
        placeholder="Ex.: Mais vendido"
        aria-label="Novo selo"
        className={`${inputCls} flex-1`}
      />
      <button
        type="button"
        disabled={!value.trim()}
        onClick={() => {
          onAdd(value.trim());
          setValue("");
        }}
        className={btnPrimary}
      >
        <Plus size={15} /> Adicionar
      </button>
    </div>
  );
}

function CopyFallbackNote({
  fallbackCount,
  onCopyFallback,
}: {
  fallbackCount: number;
  onCopyFallback?: () => void;
}) {
  if (!onCopyFallback || fallbackCount === 0) return null;
  return (
    <div className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
      <p className="font-semibold">
        Ainda sem versão em inglês aqui — a página mostra o português.
      </p>
      <button
        type="button"
        onClick={onCopyFallback}
        className="mt-1 font-extrabold underline underline-offset-2"
      >
        Copiar do português para traduzir
      </button>
    </div>
  );
}

function VariationsPanel({
  upload,
  variations,
  fallback,
  onCopyFallback,
  onChange,
}: {
  upload: VisualUpload;
  variations: VisualVariation[];
  fallback: VisualVariation[];
  onCopyFallback?: () => void;
  onChange: (v: VisualVariation[]) => void;
}) {
  return (
    <div className="space-y-3">
      <CopyFallbackNote
        fallbackCount={variations.length === 0 ? fallback.length : 0}
        onCopyFallback={onCopyFallback}
      />
      <p className="text-sm text-[var(--dim)]">
        Cada opção pode mudar o preço (acréscimo em R$; 0 = mesmo preço) e ter
        foto própria.
      </p>
      {variations.map((v, vi) => (
        <div
          key={vi}
          className="rounded-xl border border-[var(--border)] bg-[var(--space-surface-alt)] p-3"
        >
          <div className="flex items-center gap-2">
            <input
              value={v.name}
              onChange={(e) =>
                onChange(
                  variations.map((x, j) =>
                    j === vi ? { ...x, name: e.target.value } : x,
                  ),
                )
              }
              placeholder="Nome (ex.: Cor)"
              aria-label="Nome da variação"
              className={`${inputCls} flex-1 font-semibold`}
            />
            <button
              type="button"
              aria-label={`Remover variação ${v.name || vi + 1}`}
              onClick={() => onChange(variations.filter((_, j) => j !== vi))}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
            >
              <Trash2 size={15} />
            </button>
          </div>
          <div className="mt-2 space-y-3">
            {v.options.map((o, oi) => (
              <div
                key={oi}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {o.photo ? (
                    <img
                      src={resolveMedia(o.photo)}
                      alt=""
                      className="h-10 w-10 rounded-lg object-cover"
                      loading="lazy"
                    />
                  ) : null}
                  <input
                    value={o.label}
                    onChange={(e) =>
                      onChange(
                        variations.map((x, j) =>
                          j === vi
                            ? {
                                ...x,
                                options: x.options.map((y, k) =>
                                  k === oi
                                    ? { ...y, label: e.target.value }
                                    : y,
                                ),
                              }
                            : x,
                        ),
                      )
                    }
                    placeholder="Opção (ex.: Preto)"
                    aria-label="Nome da opção"
                    className={`${inputCls} min-w-[120px] flex-1`}
                  />
                  <label className="flex items-center gap-1 text-sm font-semibold">
                    + R$
                    <input
                      type="number"
                      step="0.01"
                      value={String((o.priceDeltaCents || 0) / 100)}
                      onChange={(e) =>
                        onChange(
                          variations.map((x, j) =>
                            j === vi
                              ? {
                                  ...x,
                                  options: x.options.map((y, k) =>
                                    k === oi
                                      ? {
                                          ...y,
                                          priceDeltaCents: parseMoney(
                                            e.target.value,
                                          ),
                                        }
                                      : y,
                                  ),
                                }
                              : x,
                          ),
                        )
                      }
                      inputMode="decimal"
                      aria-label="Acréscimo de preço da opção"
                      className={`${inputCls} max-w-[100px]`}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={`Remover opção ${o.label || oi + 1}`}
                    onClick={() =>
                      onChange(
                        variations.map((x, j) =>
                          j === vi
                            ? {
                                ...x,
                                options: x.options.filter((_, k) => k !== oi),
                              }
                            : x,
                        ),
                      )
                    }
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="mt-2">
                  <ImageAddControls
                    upload={upload}
                    multiple={false}
                    idPrefix={`ve-var-${vi}-${oi}`}
                    label={o.photo ? "Trocar foto da opção" : "Foto da opção"}
                    onAdd={(urls) => {
                      if (urls[0])
                        onChange(
                          variations.map((x, j) =>
                            j === vi
                              ? {
                                  ...x,
                                  options: x.options.map((y, k) =>
                                    k === oi ? { ...y, photo: urls[0]! } : y,
                                  ),
                                }
                              : x,
                          ),
                        );
                    }}
                  />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange(
                  variations.map((x, j) =>
                    j === vi
                      ? {
                          ...x,
                          options: [
                            ...x.options,
                            { label: "", priceDeltaCents: 0, photo: "" },
                          ],
                        }
                      : x,
                  ),
                )
              }
              className={btnGhost}
            >
              <Plus size={14} /> Adicionar opção
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange([
            ...variations,
            { name: "", options: [{ label: "", priceDeltaCents: 0, photo: "" }] },
          ])
        }
        className={btnGhost}
      >
        <Plus size={15} /> Adicionar variação
      </button>
    </div>
  );
}

function BlocksPanel({
  upload,
  blocks,
  fallback,
  onCopyFallback,
  onChange,
}: {
  upload: VisualUpload;
  blocks: VisualBlock[];
  fallback: VisualBlock[];
  onCopyFallback?: () => void;
  onChange: (b: VisualBlock[]) => void;
}) {
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    const tmp = next[i]!;
    next[i] = next[j]!;
    next[j] = tmp;
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <CopyFallbackNote
        fallbackCount={blocks.length === 0 ? fallback.length : 0}
        onCopyFallback={onCopyFallback}
      />
      <p className="text-sm text-[var(--dim)]">
        Blocos na ordem que aparecem na página: título, texto, imagem/GIF e
        vídeo intercalados.
      </p>
      {blocks.map((b, i) => (
        <div
          key={i}
          className="rounded-xl border border-[var(--border)] bg-[var(--space-surface-alt)] p-3"
        >
          <div className="flex items-center gap-2">
            <select
              value={b.type}
              onChange={(e) =>
                onChange(
                  blocks.map((x, j) =>
                    j === i
                      ? { ...x, type: e.target.value as VisualBlock["type"] }
                      : x,
                  ),
                )
              }
              aria-label={`Tipo do bloco ${i + 1}`}
              className={`${inputCls} max-w-[160px]`}
            >
              <option value="heading">Título</option>
              <option value="text">Texto / tópico</option>
              <option value="image">Imagem / GIF</option>
              <option value="video">Vídeo</option>
            </select>
            <span className="flex gap-1">
              <button
                type="button"
                disabled={i === 0}
                aria-label={`Subir bloco ${i + 1}`}
                onClick={() => move(i, -1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30"
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                disabled={i >= blocks.length - 1}
                aria-label={`Descer bloco ${i + 1}`}
                onClick={() => move(i, 1)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-30"
              >
                <ArrowDown size={14} />
              </button>
            </span>
            <button
              type="button"
              aria-label={`Remover bloco ${i + 1}`}
              onClick={() => onChange(blocks.filter((_, j) => j !== i))}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600"
            >
              <Trash2 size={14} />
            </button>
          </div>
          <div className="mt-2">
            {b.type === "text" || b.type === "heading" ? (
              <textarea
                value={b.content}
                onChange={(e) =>
                  onChange(
                    blocks.map((x, j) =>
                      j === i ? { ...x, content: e.target.value } : x,
                    ),
                  )
                }
                rows={b.type === "heading" ? 1 : 3}
                placeholder={
                  b.type === "heading"
                    ? "Título do bloco"
                    : "Texto do bloco — um tópico por linha"
                }
                aria-label={`Conteúdo do bloco ${i + 1}`}
                className={inputCls}
              />
            ) : b.type === "image" ? (
              <SingleImageControl
                upload={upload}
                value={b.content}
                onChange={(v) =>
                  onChange(
                    blocks.map((x, j) => (j === i ? { ...x, content: v } : x)),
                  )
                }
                idPrefix={`ve-block-img-${i}`}
                label="Imagem / GIF do bloco"
              />
            ) : (
              <VideoControl
                upload={upload}
                value={b.content}
                onChange={(v) =>
                  onChange(
                    blocks.map((x, j) => (j === i ? { ...x, content: v } : x)),
                  )
                }
                idPrefix={`ve-block-video-${i}`}
              />
            )}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["heading", "Título"],
            ["text", "Texto"],
            ["image", "Imagem/GIF"],
            ["video", "Vídeo"],
          ] as const
        ).map(([type, label]) => (
          <button
            key={type}
            type="button"
            onClick={() => onChange([...blocks, { type, content: "" }])}
            className={btnGhost}
          >
            <Plus size={14} /> {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SpecsPanel({
  specs,
  fallback,
  onCopyFallback,
  onChange,
}: {
  specs: VisualSpec[];
  fallback: VisualSpec[];
  onCopyFallback?: () => void;
  onChange: (s: VisualSpec[]) => void;
}) {
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  return (
    <div className="space-y-3">
      <CopyFallbackNote
        fallbackCount={specs.length === 0 ? fallback.length : 0}
        onCopyFallback={onCopyFallback}
      />
      <ul className="space-y-2">
        {specs.map((s, i) => (
          <li key={i} className="flex items-center gap-2">
            <input
              aria-label="Nome da característica"
              value={s.label}
              onChange={(e) =>
                onChange(
                  specs.map((x, j) =>
                    j === i ? { ...x, label: e.target.value } : x,
                  ),
                )
              }
              className={`${inputCls} max-w-[150px]`}
            />
            <input
              aria-label="Valor da característica"
              value={s.value}
              onChange={(e) =>
                onChange(
                  specs.map((x, j) =>
                    j === i ? { ...x, value: e.target.value } : x,
                  ),
                )
              }
              className={`${inputCls} flex-1`}
            />
            <button
              type="button"
              aria-label={`Remover característica ${s.label}`}
              onClick={() => onChange(specs.filter((_, j) => j !== i))}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
            >
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ex.: Bateria"
          aria-label="Nova característica"
          className={`${inputCls} max-w-[150px]`}
        />
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Ex.: 2000 mAh"
          aria-label="Valor da nova característica"
          className={`${inputCls} flex-1`}
        />
        <button
          type="button"
          disabled={!label.trim() || !value.trim()}
          onClick={() => {
            onChange([...specs, { label: label.trim(), value: value.trim() }]);
            setLabel("");
            setValue("");
          }}
          className={btnPrimary}
        >
          <Plus size={15} /> Adicionar
        </button>
      </div>
    </div>
  );
}

function ReviewsPanel({
  upload,
  reviews,
  onChange,
}: {
  upload: VisualUpload;
  reviews: VisualReview[];
  onChange: (r: VisualReview[]) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--dim)]">
        {reviews.length === 0
          ? "Este produto ainda não tem avaliações. Toque em Adicionar avaliação para colocar a primeira — nome, nota, data, comentário, foto e vídeo."
          : "Edite nome, nota, data, comentário, foto e vídeo de cada avaliação, remova com a lixeira ou adicione novas no botão abaixo. Depois toque em Salvar."}
      </p>
      {reviews.map((r, i) => (
        <div
          key={i}
          className="rounded-xl border border-[var(--border)] bg-[var(--space-surface-alt)] p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={r.name}
              onChange={(e) =>
                onChange(
                  reviews.map((x, j) =>
                    j === i ? { ...x, name: e.target.value } : x,
                  ),
                )
              }
              placeholder="Nome do cliente"
              aria-label="Nome do cliente"
              className={`${inputCls} min-w-[130px] flex-1`}
            />
            <label className="flex items-center gap-1 text-sm font-semibold">
              Nota
              <select
                value={r.rating}
                onChange={(e) =>
                  onChange(
                    reviews.map((x, j) =>
                      j === i ? { ...x, rating: Number(e.target.value) } : x,
                    ),
                  )
                }
                className={inputCls}
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} ★
                  </option>
                ))}
              </select>
            </label>
            <input
              type="date"
              value={r.date.slice(0, 10)}
              onChange={(e) =>
                onChange(
                  reviews.map((x, j) =>
                    j === i ? { ...x, date: e.target.value } : x,
                  ),
                )
              }
              aria-label="Data da avaliação"
              className={inputCls}
            />
            <button
              type="button"
              aria-label={`Remover avaliação de ${r.name || i + 1}`}
              onClick={() => onChange(reviews.filter((_, j) => j !== i))}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 text-red-600"
            >
              <Trash2 size={15} />
            </button>
          </div>
          <input
            value={r.title ?? ""}
            onChange={(e) => onChange(reviews.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
            placeholder="Título da avaliação (opcional)"
            aria-label="Título da avaliação"
            className={`${inputCls} mt-2`}
          />
          <textarea
            value={r.body}
            onChange={(e) =>
              onChange(
                reviews.map((x, j) =>
                  j === i ? { ...x, body: e.target.value } : x,
                ),
              )
            }
            rows={2}
            placeholder="Comentário do cliente"
            aria-label="Comentário do cliente"
            className={`${inputCls} mt-2`}
          />
          <input
            value={r.titleEn ?? ""}
            onChange={(e) => onChange(reviews.map((x, j) => (j === i ? { ...x, titleEn: e.target.value } : x)))}
            placeholder="Título em inglês (tradução)"
            aria-label="Título da avaliação em inglês"
            className={`${inputCls} mt-2`}
          />
          <textarea
            value={r.bodyEn ?? ""}
            onChange={(e) => onChange(reviews.map((x, j) => (j === i ? { ...x, bodyEn: e.target.value } : x)))}
            rows={2}
            placeholder="Comentário em inglês (tradução da avaliação real)"
            aria-label="Comentário da avaliação em inglês"
            className={`${inputCls} mt-2`}
          />
          <input
            value={r.titleEs ?? ""}
            onChange={(e) => onChange(reviews.map((x, j) => (j === i ? { ...x, titleEs: e.target.value } : x)))}
            placeholder="Título em espanhol (tradução)"
            aria-label="Título da avaliação em espanhol"
            className={`${inputCls} mt-2`}
          />
          <textarea
            value={r.bodyEs ?? ""}
            onChange={(e) => onChange(reviews.map((x, j) => (j === i ? { ...x, bodyEs: e.target.value } : x)))}
            rows={2}
            placeholder="Comentário em espanhol (tradução da avaliação real)"
            aria-label="Comentário da avaliação em espanhol"
            className={`${inputCls} mt-2`}
          />
          <div className="mt-3 space-y-3">
            <SingleImageControl
              upload={upload}
              value={r.photoUrl}
              onChange={(v) =>
                onChange(
                  reviews.map((x, j) => (j === i ? { ...x, photoUrl: v } : x)),
                )
              }
              idPrefix={`ve-rev-photo-${i}`}
              label="Foto da avaliação"
            />
            <div>
              <span className={labelCls}>Vídeo da avaliação</span>
              <VideoControl
                upload={upload}
                value={r.videoUrl}
                onChange={(v) =>
                  onChange(
                    reviews.map((x, j) =>
                      j === i ? { ...x, videoUrl: v } : x,
                    ),
                  )
                }
                idPrefix={`ve-rev-video-${i}`}
              />
            </div>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange([
            ...reviews,
            {
              name: "",
              rating: 5,
              body: "",
              photoUrl: "",
              videoUrl: "",
              date: new Date().toISOString().slice(0, 10),
            },
          ])
        }
        className={btnGhost}
      >
        <Plus size={15} /> Adicionar avaliação
      </button>
    </div>
  );
}
