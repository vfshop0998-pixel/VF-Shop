import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Play,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Timer,
  Truck,
  X,
  Zap,
} from "lucide-react";
import { api } from "./api";
import {
  BeforeAfterSlider,
  DeliveryEstimate,
  Footer,
  InstallmentBrands,
  OfferTopBar,
  OfferRedStrip,
  OfferCountdownClock,
  useGallerySwipe,
  Stars,
  WhatsAppSupport,
  resolveMedia,
  tierPercentFor,
    type Review,
  type Settings,
  withNoTranslate, buyButtonLabel, buyButtonStyle, KitSelector, ColorSwatch, resolveMediaLocale, photoList, reviewVideoOf } from "./lib";
import { ReviewsSection, StoryBubble } from "./StorePage";
import { useLocale } from "./i18n";
import { readBagDraft, readProductChoice, saveBagDraft, saveProductChoice } from "./draft";
import { trackFunnelEvent, useAllAdPixels, useCookieConsentAccepted } from "./pixels";

function go(hash: string) {
  window.location.hash = hash;
}

function youtubeEmbed(src: string): string {
  const m = src.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0` : "";
}

const APPMAX_TEST_SLUG = "produto-de-teste-interno-appmax-pix-5";

/**
 * Página de venda INDIVIDUAL de um produto da vitrine (#/produto/<slug>),
 * no MESMO molde da página da escova (StorePage): ledzinho rolante,
 * barra da oferta com cronômetro, cabeçalho, galeria com faixa vermelha
 * da oferta, preço estilo Mercado Livre, entrega estimada, bandeiras,
 * antes/depois em slider, descrição em blocos, avaliações com foto/vídeo,
 * selos de confiança, rodapé, bolinha de feedback, suporte no WhatsApp
 * e barra móvel de comprar. Produto importado/clonado/manual e cópia de
 * afiliado — todos iguais, nada de página "de segunda classe" e nada de
 * selo de fornecedor, código de parceiro ou slug cru para o cliente.
 *
 * Se o link tiver ?ref=CODIGO de um afiliado, valem o preço, o título e
 * a descrição que ESSE afiliado definiu no painel dele (sem mostrar o
 * código). Esta página NÃO tem entrada para a vitrine.
 *
 * Idioma da página: o produto importado guarda o idioma escolhido na
 * importação (Admin > Importar). Quando ele é "en" ou "es", a página
 * inteira — botões, checkout e preços em US$ — sai nesse idioma, e não
 * em português. Produto só do Brasil sai em português e R$; produto
 * internacional com idioma "auto" sai no idioma do visitante (e em
 * inglês quando o visitante está em português). A escolha manual do
 * visitante no rodapé continua valendo depois que a página carrega.
 */

const DEPILADOR_SLUG = "conjunto-de-depilador-eletrico-feminino-recarregavel-4-em-1";

/**
 * Carrossel horizontal de cartões (29/12/2026, pedido do dono):
 * desliza com o dedo, um cartão grande por vez com o próximo
 * espiando na lateral, bolinhas de posição e setinhas discretas.
 * A rolagem vertical da página continua livre.
 */
function SwipeCarousel({
  label,
  children,
  index,
  onIndexChange,
}: {
  label: string;
  children: ReactNode[];
  index?: number;
  onIndexChange?: (index: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [internalIndex, setInternalIndex] = useState(0);
  const active = index ?? internalIndex;

  const setActive = (next: number) => {
    const clamped = Math.max(0, Math.min(children.length - 1, next));
    if (index === undefined) setInternalIndex(clamped);
    onIndexChange?.(clamped);
  };

  const goTo = (next: number) => {
    const track = trackRef.current;
    const clamped = Math.max(0, Math.min(children.length - 1, next));
    const card = track?.children[clamped] as HTMLElement | undefined;
    if (track && card) {
      track.scrollTo({ left: card.offsetLeft - 16, behavior: "smooth" });
    }
    setActive(clamped);
  };

  useEffect(() => {
    const track = trackRef.current;
    const card = track?.children[active] as HTMLElement | undefined;
    if (!track || !card) return;
    const target = card.offsetLeft - 16;
    if (Math.abs(track.scrollLeft - target) > 24) {
      track.scrollTo({ left: target, behavior: "smooth" });
    }
  }, [active]);

  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    let nearest = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    Array.from(track.children).forEach((child, i) => {
      const distance = Math.abs((child as HTMLElement).offsetLeft - 16 - track.scrollLeft);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = i;
      }
    });
    if (nearest !== active) setActive(nearest);
  };

  return (
    <div>
      <div
        ref={trackRef}
        role="region"
        aria-label={label}
        onScroll={onScroll}
        className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pb-2 [scrollbar-width:none] [touch-action:pan-x_pan-y] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      <div className="mt-1 flex items-center justify-center gap-2">
        <button
          type="button"
          aria-label="Anterior"
          onClick={() => goTo(active - 1)}
          disabled={active === 0}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] disabled:opacity-35"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {children.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${i === active ? "w-6 bg-[#f5821f]" : "w-2 bg-[var(--border)]"}`}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Próximo"
          onClick={() => goTo(active + 1)}
          disabled={active === children.length - 1}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] disabled:opacity-35"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}

/**
 * Resumo de avaliações perto do comprar (29/12/2026, pedido do
 * dono): nota e total reais, carrossel só com foto/vídeo reais das
 * avaliações cadastradas e botão para descer direto às avaliações
 * completas. Clicando numa mídia, abre o leque grande com setinhas,
 * miniaturas e X para voltar de onde a cliente estava. Nada de
 * barra estilo Shopee nem cliente/foto/número inventado.
 */
function DepiladorReviewSummaryTop({ reviews, avg }: { reviews: Review[]; avg: number }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const media = useMemo(() => {
    const items: { kind: "photo" | "video"; src: string; thumb: string; name: string; rating: number; body: string }[] = [];
    const seen = new Set<string>();
    for (const r of reviews) {
      for (const p of photoList(r.photoUrl)) {
        const src = resolveMedia(p);
        if (!src || seen.has(src)) continue;
        seen.add(src);
        items.push({ kind: "photo", src, thumb: src, name: r.name, rating: r.rating, body: r.body });
      }
      for (const v of (r.videoUrl || "").split("|")) {
        const vid = reviewVideoOf(v.trim());
        if (!vid || seen.has(vid.src)) continue;
        seen.add(vid.src);
        items.push({ kind: "video", src: vid.src, thumb: vid.poster, name: r.name, rating: r.rating, body: r.body });
      }
    }
    return items;
  }, [reviews]);

  useEffect(() => {
    if (openIdx === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [openIdx]);

  if (reviews.length === 0) return null;
  const current = openIdx !== null ? media[openIdx] : null;
  const move = (delta: number) =>
    setOpenIdx((i) => (i === null ? i : (i + delta + media.length) % media.length));

  return (
    <section aria-label="Resumo das avaliações" className="mt-4 rounded-2xl border border-orange-100 bg-[#fff8f3] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-base font-extrabold">
          <span className="text-[#ee4d2d]">★ {avg.toFixed(1).replace(".", ",")}</span>{" "}
          · {reviews.length} avaliações reais
        </p>
        <button
          type="button"
          onClick={() => document.getElementById("avaliacoes")?.scrollIntoView({ behavior: "smooth" })}
          className="min-h-10 rounded-full border-2 border-[var(--accent)] px-4 font-display text-sm font-extrabold text-[var(--accent)]"
        >
          Ver avaliações
        </button>
      </div>
      {media.length > 0 && (
        <div className="-mx-4 mt-3 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [touch-action:pan-x_pan-y] [&::-webkit-scrollbar]:hidden">
          {media.map((m, i) => (
            <button
              key={m.src}
              type="button"
              onClick={() => setOpenIdx(i)}
              aria-label={m.kind === "video" ? `Assistir vídeo da avaliação de ${m.name}` : `Ampliar foto da avaliação de ${m.name}`}
              className="relative h-24 w-24 shrink-0 snap-start overflow-hidden rounded-xl bg-black/5"
            >
              {m.thumb ? (
                <img src={m.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <video src={m.src} preload="metadata" muted playsInline className="h-full w-full object-cover" />
              )}
              {m.kind === "video" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55">
                    <Play size={16} className="fill-white" />
                  </span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {current && openIdx !== null && (
        <div
          className="fixed inset-0 z-[70] flex flex-col bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Fotos e vídeos das avaliações"
          onClick={() => setOpenIdx(null)}
        >
          <button
            type="button"
            onClick={() => setOpenIdx(null)}
            aria-label="Fechar e voltar para a página"
            className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white text-black"
          >
            <X size={22} />
          </button>
          <div
            className="flex min-h-0 flex-1 items-center justify-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="Anterior"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-black"
            >
              <ChevronLeft size={22} />
            </button>
            {current.kind === "video" ? (
              <video
                key={current.src}
                src={current.src}
                poster={current.thumb || undefined}
                controls
                autoPlay
                playsInline
                className="max-h-[62vh] min-w-0 flex-1 bg-black object-contain"
              />
            ) : (
              <img
                src={current.src}
                alt={`Foto da avaliação de ${current.name}`}
                className="max-h-[62vh] min-w-0 flex-1 object-contain"
              />
            )}
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="Próxima"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-black"
            >
              <ChevronRight size={22} />
            </button>
          </div>
          <div className="mx-auto w-full max-w-2xl text-white" onClick={(e) => e.stopPropagation()}>
            <p className="font-display font-extrabold">
              {current.name}
              {current.rating > 0 && (
                <span className="ml-2 text-amber-400">{"★".repeat(Math.round(current.rating))}</span>
              )}
              <span className="ml-2 text-sm font-semibold text-white/70">
                {openIdx + 1} de {media.length}
              </span>
            </p>
            {current.body && (
              <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-white/85">{current.body}</p>
            )}
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {media.map((m, i) => (
                <button
                  key={m.src}
                  type="button"
                  onClick={() => setOpenIdx(i)}
                  aria-label={`Ver mídia ${i + 1} das avaliações`}
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg ${i === openIdx ? "ring-2 ring-white" : "opacity-70"}`}
                >
                  {m.thumb ? (
                    <img src={m.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <video src={m.src} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                  )}
                  {m.kind === "video" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                      <Play size={14} className="fill-white" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Experiência premium do depilador (27/12/2026): benefícios, passo
 * a passo e dúvidas em acordeão. O explorador das 4 cabeças saiu em
 * 28/12/2026 a pedido do dono (imagens não batiam e qualidade fraca).
 * Só aparece neste produto e em português;
 * o restante da loja e os mercados internacionais ficam intactos.
 * Nenhuma promessa nova: só reorganiza o que a página já afirma
 * (500mAh, USB, seco/molhado sem mergulhar, áreas de uso).
 */
function DepiladorPremium() {
  const [step, setStep] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const steps = [
    "Escolha a cabeça certa para a área que você quer depilar.",
    "Ligue o aparelho e deslize suavemente sobre a pele, sem forçar.",
    "Terminando, desligue, limpe a cabeça e guarde em local seco.",
    "Quando a bateria acabar, recarregue no USB e use de novo.",
  ];
  // Limpeza de repetições (29/12/2026): saíram as dúvidas e os
  // cartões que repetiam subtexto, preço e entrega (4 cabeças, USB,
  // áreas de uso e frete grátis já estão na parte de cima e nas
  // características). Fica só o que acrescenta informação.
  const faqs = [
    { q: "Pode usar com a pele molhada?", a: "Pode usar com a pele úmida ou fora do banho. Só não mergulhe o aparelho na água." },
    { q: "Quais cores tem?", a: "Rosê e dourado. Escolha a cor na seleção acima, antes de comprar." },
    { q: "E se eu não gostar?", a: "A compra é protegida, com devolução garantida em até 7 dias, e o suporte da VF Shop atende no WhatsApp." },
  ];
  const benefits = [
    { icon: BatteryCharging, title: "Bateria de 500mAh", text: "Sem gastar com pilha: acabou a carga, é só recarregar e usar de novo." },
    { icon: ShieldCheck, title: "Seco e molhado", text: "Use com a pele úmida, sem mergulhar o aparelho." },
    { icon: Sparkles, title: "Portátil de verdade", text: "Formato leve para guardar na bolsa e levar em viagem." },
  ];
  return (
    <section aria-label="Conheça o depilador 4 em 1" className="vf-premium mx-auto mt-8 max-w-3xl px-4">
      <div id="depilador-beneficios" className="scroll-mt-6">
        <h3 className="font-display text-xl font-extrabold">Por que ele vende tanto</h3>
        <SwipeCarousel label="Por que ele vende tanto">
          {benefits.map((b) => (
            <div key={b.title} className="w-[82%] max-w-[340px] shrink-0 snap-start rounded-2xl bg-[var(--surface)] p-5 shadow-sm">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-[#f5821f]">
                <b.icon size={24} />
              </span>
              <p className="font-display mt-3 text-lg font-extrabold leading-tight">{b.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{b.text}</p>
            </div>
          ))}
        </SwipeCarousel>
      </div>

      <div id="depilador-como-usar" className="mt-6 scroll-mt-6 rounded-[24px] bg-[var(--surface)] p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-xl font-extrabold">Como usar, passo a passo</h3>
          <span className="shrink-0 rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-black text-[var(--accent)]">
            {step + 1} de {steps.length}
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--space-surface-alt)]" aria-hidden="true">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#0b7ab8] to-[#f5821f] transition-all duration-300"
            style={{ width: `${((step + 1) / steps.length) * 100}%` }}
          />
        </div>
        <SwipeCarousel label="Como usar, passo a passo" index={step} onIndexChange={setStep}>
          {steps.map((text, i) => (
            <div key={text} className="w-[86%] max-w-[360px] shrink-0 snap-start rounded-2xl bg-[var(--space-surface-alt)] p-5">
              <p className="text-xs font-black uppercase tracking-wide text-[var(--accent)]">
                Passo {i + 1}
              </p>
              <p className="mt-2 min-h-12 text-base font-semibold leading-relaxed">{text}</p>
            </div>
          ))}
        </SwipeCarousel>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setStep(Math.max(0, step - 1))}
            disabled={step === 0}
            className="min-h-11 flex-1 rounded-full border-2 border-[var(--border)] font-display font-extrabold disabled:opacity-40"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={() => setStep(Math.min(steps.length - 1, step + 1))}
            disabled={step === steps.length - 1}
            className="min-h-11 flex-1 rounded-full bg-[#3483fa] font-display font-extrabold text-white disabled:opacity-40"
          >
            Próximo passo
          </button>
        </div>
      </div>

      <div id="depilador-duvidas" className="mt-6 scroll-mt-6">
        <h3 className="font-display text-xl font-extrabold">Dúvidas frequentes</h3>
        <div className="mt-3 divide-y divide-[var(--border)] rounded-[24px] bg-[var(--surface)] px-5 shadow-sm">
          {faqs.map((f, i) => (
            <div key={f.q}>
              <button
                type="button"
                aria-expanded={openFaq === i}
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="flex min-h-14 w-full items-center justify-between gap-3 py-3 text-left font-display font-extrabold"
              >
                {f.q}
                <ChevronDown size={20} className={`shrink-0 text-[var(--accent)] transition-transform ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && (
                <p className="vf-premium-in pb-4 text-sm leading-relaxed text-[var(--dim)]">{f.a}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}


function ProductReviewForm({ slug, locale }: { slug: string; locale: string }) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submit = useMutation({
    mutationFn: () => api.submitProductReview({ slug, name: name.trim(), rating, body: body.trim() }),
    onSuccess: () => { setSent(true); setError(""); },
    onError: () => setError(locale === "en" ? "Could not send. Please try again." : locale === "es" ? "No se pudo enviar. Inténtalo de nuevo." : "Não consegui enviar. Tente de novo."),
  });
  const L = locale === "en" ? {t:"Review this product",n:"Your name",b:"Tell us what you thought of the product",s:"Send review",ok:"Thank you! Your review was sent and will appear after approval.",note:"Your review is checked before publishing."}
    : locale === "es" ? {t:"Evalúa este producto",n:"Tu nombre",b:"Cuéntanos qué te pareció el producto",s:"Enviar evaluación",ok:"¡Gracias! Tu evaluación fue enviada y aparecerá después de la aprobación.",note:"Tu evaluación se revisa antes de publicarse."}
    : {t:"Avalie este produto",n:"Seu nome",b:"Conte o que você achou do produto",s:"Enviar avaliação",ok:"Obrigado! Sua avaliação foi enviada e vai aparecer depois da aprovação.",note:"Sua avaliação passa por moderação antes de publicar."};
  if (sent) return <section className="mx-auto mt-6 max-w-3xl rounded-3xl bg-[var(--surface)] p-5 text-center shadow-sm"><p className="font-bold">{L.ok}</p></section>;
  return (
    <section className="mx-auto mt-6 max-w-3xl rounded-3xl bg-[var(--surface)] p-5 shadow-sm" aria-label={L.t}>
      <h2 className="font-display text-xl font-black">{L.t}</h2>
      <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Estrelas">
        {[1,2,3,4,5].map(n => <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n}`} className={`min-h-11 min-w-11 text-3xl ${n <= rating ? "text-amber-500" : "text-gray-300"}`}>★</button>)}
      </div>
      <input value={name} onChange={e=>setName(e.target.value)} placeholder={L.n} maxLength={60} className="mt-3 min-h-12 w-full rounded-xl border border-[var(--border)] bg-transparent px-3" />
      <textarea value={body} onChange={e=>setBody(e.target.value)} placeholder={L.b} maxLength={1000} rows={4} className="mt-3 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-3" />
      {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
      <button type="button" disabled={submit.isPending || name.trim().length < 2 || body.trim().length < 5} onClick={() => submit.mutate()} className="font-display mt-4 min-h-12 w-full rounded-full bg-[var(--accent)] font-black uppercase text-white disabled:opacity-50">{L.s}</button>
      <p className="mt-2 text-center text-xs text-[var(--dim)]">{L.note}</p>
    </section>
  );
}

export function ProductPage({
  slug,
  settings,
}: {
  slug: string;
  settings: Settings;
}) {
  const { t: tr, money, locale, currency, setLocaleSession, isIntl } = useLocale();
  const allPixels = useAllAdPixels(settings.adPixels);
  const cookieAccepted = useCookieConsentAccepted();
  const viewContentFired = useRef("");
  const [savedChoice] = useState(() => readProductChoice(slug));
  const [photoIdx, setPhotoIdx] = useState(() => savedChoice?.photoIdx ?? 0);
  const isAppmaxTestProduct = slug === APPMAX_TEST_SLUG;
  const [qtyChoice, setQty] = useState(() => savedChoice?.qty ?? 1);
  const qty = isAppmaxTestProduct ? 1 : qtyChoice;
  const [bagOpen, setBagOpen] = useState(false);
  const [inBag, setInBag] = useState(() => readBagDraft()?.slug === slug);
  const [reachedBA, setReachedBA] = useState(false);
  const [ioReachedBA, setIoReachedBA] = useState(false);
  const beforeAfterRef = useRef<HTMLDivElement>(null);
  // Variação escolhida pelo cliente: nome da variação → rótulo da opção.
  // Sem escolha, a opção padrão é a primeira de cada variação.
  const [selectedVariation, setSelectedVariation] = useState<Record<string, string>>(() => savedChoice?.selectedVariation ?? {});
  // Características do depilador (29/12/2026): fechadas com setinha
  // para abrir o leque, sem ocupar a tela inteira de uma vez.
  const [specsOpen, setSpecsOpen] = useState(false);

  // A escova tem a página dela (a inicial da loja) — nunca esta.
  useEffect(() => {
    if (slug === "escova") go("#/escova");
  }, [slug]);

  const refCode = isAppmaxTestProduct
    ? ""
    : (() => {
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

  // Métrica simples e privada do Admin: conta 1 clique nesta página
  // de produto por sessão (só slug e título, nenhum dado do visitante).
  useEffect(() => {
    if (!product) return;
    try {
      const key = `vf-click-${slug}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage indisponível: conta mesmo assim */
    }
    void api.trackProductClick({ slug, title: product.title }).catch(() => undefined);
  }, [product, slug]);

  // A página segue o mercado e o idioma do produto (ver o comentário
  // no topo): produto só do Brasil → português; internacional com
  // idioma fixo → esse idioma; internacional "auto" com visitante em
  // português → inglês. Produto "both" mantém o idioma do visitante.
  // A troca é só da visita (setLocaleSession): a página do produto
  // nunca grava "vf-locale", senão um visitante no Brasil que abrir
  // um produto internacional ficaria preso na loja em inglês/dólar
  // em todas as visitas seguintes.
  useEffect(() => {
    if (!product) return;
    if (product.market === "br") {
      if (locale !== "pt" || currency !== "BRL") setLocaleSession("pt", "BRL");
    } else if (product.market === "intl") {
      if (product.language === "en" || product.language === "es") {
        if (locale !== product.language) setLocaleSession(product.language);
      } else if (locale === "pt" && currency === "BRL") {
        // Visitante no Brasil abrindo produto internacional: inglês/US$.
        // Português fora do Brasil (Portugal/€, EUA/US$) mantém o
        // idioma e a moeda do lugar dele.
        setLocaleSession("en");
      }
    }
  }, [product, locale, currency, setLocaleSession]);

  // Barra inferior (Comprar Agora + sacolinha) igual à da escova:
  // aparece quando o cliente chega na seção Antes e Depois (ou na
  // descrição, quando o produto não tem antes/depois) e continua ao
  // rolar para baixo; voltando para cima dela, some de novo.
  useEffect(() => {
    const check = () => {
      const el = beforeAfterRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setReachedBA(rect.top <= window.innerHeight * 0.9);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [product]);

  useEffect(() => {
    const el = beforeAfterRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (e) {
          setIoReachedBA(
            e.isIntersecting ||
              e.boundingClientRect.top <= window.innerHeight * 0.9,
          );
        }
      },
      { threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [product]);

  // Depilador em campanha (29/12/2026): a barra de Comprar Agora
  // fica visível desde a primeira tela no celular, para quem chega
  // do anúncio não precisar rolar a página inteira para achar o
  // botão. Nos demais produtos, continua aparecendo só ao rolar.
  const barVisible =
    (reachedBA || ioReachedBA || (slug === DEPILADOR_SLUG && locale === "pt")) &&
    !bagOpen &&
    !!product;

  // Gavetinha da sacola: fecha com Esc e trava a rolagem do fundo.
  useEffect(() => {
    if (!bagOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBagOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [bagOpen]);

  // Fotos por idioma (loja toda EN/ES): galeria própria quando a
  // foto original tem texto; sem ela, a galeria original. Brasil
  // sempre na galeria brasileira.
  const photos =
    locale === "es" && (product?.photosEs ?? []).length > 0
      ? product!.photosEs
      : locale === "en" && (product?.photosEn ?? []).length > 0
        ? product!.photosEn
        : (product?.photos ?? []);
  // Galeria igual à da escova: vídeo do produto primeiro (quando tem),
  // fotos depois, miniaturas embaixo trocando a mídia no local.
  const media: { type: "video" | "photo"; src: string }[] = [
    ...(product?.videoUrl ? [{ type: "video" as const, src: product.videoUrl }] : []),
    ...photos.map((src) => ({ type: "photo" as const, src })),
  ];
  const gallerySwipe = useGallerySwipe(
    () => media.length > 1 && setPhotoIdx((i) => (i - 1 + media.length) % media.length),
    () => media.length > 1 && setPhotoIdx((i) => (i + 1) % media.length),
  );
  // Conteúdo exibido (loja toda EN/ES, 2026-12-22): espanhol vê o
  // conteúdo ES do produto, inglês vê o EN, e a reserva de quem está
  // fora é sempre o outro idioma internacional — nunca português.
  // Português (Brasil/Portugal) vê o conteúdo brasileiro, intacto.
  const pickText = (pt: string, en: string, es: string) =>
    locale === "es" ? es || en || pt : locale === "en" ? en || es || pt : pt;
  const pickList = <T,>(pt: T[], en: T[], es: T[]): T[] =>
    locale === "es"
      ? es.length > 0
        ? es
        : en.length > 0
          ? en
          : pt
      : locale === "en"
        ? en.length > 0
          ? en
          : es.length > 0
            ? es
            : pt
        : pt;
  const dispTitle = pickText(
    product?.title ?? "",
    product?.titleEn ?? "",
    product?.titleEs ?? "",
  );
  const dispSubtitle = pickText(
    product?.subtitle ?? "",
    product?.subtitleEn ?? "",
    product?.subtitleEs ?? "",
  );
  const dispDescription = pickText(
    product?.description ?? "",
    product?.descriptionEn ?? "",
    product?.descriptionEs ?? "",
  );
  const dispSpecs = pickList(
    product?.specs ?? [],
    product?.specsEn ?? [],
    product?.specsEs ?? [],
  );
  const dispVariations = pickList(
    product?.variations ?? [],
    product?.variationsEn ?? [],
    product?.variationsEs ?? [],
  );
  const dispBlocks = pickList(
    product?.descriptionBlocks ?? [],
    product?.descriptionBlocksEn ?? [],
    product?.descriptionBlocksEs ?? [],
  );
  // Categoria com o nome bonito da loja ("Beleza e Cuidados"), nunca o
  // slug cru ("beleza-e-cuidados") nem nome de fornecedor.
  const categoryLabel = (() => {
    const raw = (product?.category ?? "").trim();
    if (!raw) return "";
    const cat = (settings.storeCategories ?? []).find(
      (c) => c.slug === raw || c.namePt === raw || c.nameEn === raw || c.nameEs === raw,
    );
    if (cat) {
      return locale === "en" ? cat.nameEn : locale === "es" ? cat.nameEs : cat.namePt;
    }
    // Categoria fora da lista da loja: se parece slug, deixa legível.
    return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(raw)
      ? raw
          .split("-")
          .map((w) => (w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
          .join(" ")
      : raw;
  })();
  // Selos do produto, sem nome de fornecedor/loja de origem.
  const dispBadges = (product?.badges ?? []).filter(
    (b) => !/aliexpress|shopee|cj\s*dropshipping|dropi/i.test(b),
  );
  // Avaliações do produto no mesmo formato da escova (bolinha de
  // feedback + seção com filtros, foto e vídeo). Sem inventar compra
  // verificada: avaliação importada entra como não verificada.
  const reviews: Review[] = useMemo(
    () =>
      (product?.importedReviews ?? []).map((r, i) => ({
        id: i + 1,
        name: r.name || "",
        rating: r.rating > 0 ? Math.min(5, Math.max(1, Math.round(r.rating))) : 0,
        title: r.title ?? "",
        body: r.body,
        titleEn: r.titleEn ?? "",
        bodyEn: r.bodyEn ?? "",
        titleEs: r.titleEs ?? "",
        bodyEs: r.bodyEs ?? "",
        photoUrl: r.photoUrl,
        videoUrl: r.videoUrl,
        verified: false,
        createdAt: r.date || "",
      })),
    [product],
  );
  const avg =
    Number.parseFloat((product?.rating ?? "").replace(",", ".")) ||
    (reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0);
  const reviewsTotal = Math.max(reviews.length, product?.reviewsCount || 0);
  // Preço efetivo: preço do produto + acréscimo das opções de variação
  // escolhidas. A foto da opção escolhida (quando tem) vira a foto
  // principal da página.
  const variationDelta = dispVariations.reduce((acc, v) => {
    const chosen = selectedVariation[v.name] ?? v.options[0]?.label;
    const opt = v.options.find((o) => o.label === chosen);
    return acc + (opt?.priceDeltaCents ?? 0);
  }, 0);
  const variationPhoto = dispVariations
    .map((v) => {
      const chosen = selectedVariation[v.name] ?? v.options[0]?.label;
      return v.options.find((o) => o.label === chosen)?.photo ?? "";
    })
    .find((p) => p) ?? "";
  // Mercado desta página (definido abaixo): produto "intl" sempre
  // internacional; "both" segue o visitante; "br" sempre Brasil.
  const intl =
    product?.market === "intl" ||
    (product?.market === "both" && isIntl) ||
    false;
  // Ajuste de conversão do depilador (29/12/2026), só no Brasil:
  // benefício e confiança perto do preço e vídeo se mexendo na
  // primeira tela. Fora do Brasil, nada muda (sem R$/Pix/parcela).
  const isDepiladorBr = slug === DEPILADOR_SLUG && locale === "pt" && !intl;
  // Preço próprio em dólar: no mercado internacional ele manda (em R$
  // pela taxa do Admin só para a formatação/conversão fechar no US$
  // exibido — o checkout cobra esse mesmo valor via PayPal).
  const baseUnitPrice =
    intl && (product?.priceUsdCents ?? 0) > 0
      ? Math.round(product!.priceUsdCents * settings.usdRate)
      : (product?.priceCents ?? 0);
  const compareAtPrice =
    intl && (product?.compareAtUsdCents ?? 0) > 0
      ? Math.round(product!.compareAtUsdCents * settings.usdRate)
      : (product?.compareAtCents ?? 0);
  const unitPrice = baseUnitPrice + variationDelta;
  const pixPrice =
    product && settings.pixDiscountPercent > 0
      ? Math.round(
          unitPrice * (1 - settings.pixDiscountPercent / 100),
        )
      : unitPrice;
  // Desconto por quantidade deste produto (faixas próprias quando tem;
  // senão, as faixas globais da loja) — cartões iguais aos da escova.
  const tiersRaw = (product?.quantityTiers ?? []).length > 0
    ? product!.quantityTiers
    : settings.quantityTiers;
  const tiers = [...tiersRaw].sort((a, b) => a.minQty - b.minQty);
  if (!tiers.some((t) => t.minQty === 1)) tiers.unshift({ minQty: 1, percent: 0 });
  const tierPercent = tierPercentFor(tiers, qty);
  const qtySubtotal = unitPrice * qty;
  const qtyTotal = qtySubtotal - Math.round((qtySubtotal * tierPercent) / 100);
  const qtySavings = qtySubtotal - qtyTotal;
  const effUnit = qty > 0 ? Math.round(qtyTotal / qty) : unitPrice;
  const pixTotal = settings.pixDiscountPercent > 0
    ? Math.round(qtyTotal * (1 - settings.pixDiscountPercent / 100))
    : qtyTotal;
  // Preço grande acompanha o kit escolhido: com 2/3 unidades ele vira
  // o preço por unidade do kit (com "/un."), o % OFF recalcula sobre
  // o preço "de" e Pix/parcelas passam a ser sobre o total do kit —
  // o mesmo valor que vai para a sacola e para o checkout.
  const displayUnit = qty > 1 ? effUnit : unitPrice;
  const displayDiscount =
    product && compareAtPrice > displayUnit
      ? Math.round((1 - displayUnit / compareAtPrice) * 100)
      : 0;
  const activeTier = tiers.reduce(
    (acc, t) => (qty >= t.minQty && t.minQty >= acc.minQty ? t : acc),
    tiers[0] ?? { minQty: 1, percent: 0 },
  );
  const hasBeforeAfter = !!(
    product?.beforeAfter?.before && product?.beforeAfter?.after
  );
  const hasDescription = !!(
    dispDescription || dispBlocks.length > 0 || product?.descriptionImage
  );

  // Rascunho da loja: kit/quantidade, variação e foto escolhida
  // voltam ao reabrir este produto, mesmo depois de fechar o app.
  useEffect(() => {
    saveProductChoice(slug, { qty, selectedVariation, photoIdx });
  }, [slug, qty, selectedVariation, photoIdx]);

  const chosenVariationList = () =>
    dispVariations
      .map((v) => ({
        name: v.name,
        option: selectedVariation[v.name] ?? v.options[0]?.label ?? "",
      }))
      .filter((v) => v.option);
  const funnelCurrency = intl ? (currency === "EUR" ? "EUR" : "USD") : "BRL";
  const funnelOpts = {
    valueCentsBRL: qtyTotal,
    currency: funnelCurrency,
    usdRate: settings.usdRate,
    eurPerUsd: settings.eurPerUsd,
    contentId: slug,
    contentName: dispTitle,
    quantity: qty,
  };
  // ViewContent: uma vez por abertura do produto (e logo após o
  // aceite de cookies, se ele acontecer já nesta página).
  useEffect(() => {
    if (!product || !cookieAccepted) return;
    const key = `${slug}:${funnelCurrency}`;
    if (viewContentFired.current === key) return;
    viewContentFired.current = key;
    trackFunnelEvent(allPixels, "ViewContent", funnelOpts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.slug, cookieAccepted, funnelCurrency]);
  const startCheckout = () => {
    trackFunnelEvent(allPixels, "AddToCart", funnelOpts);
    saveBagDraft({ slug, qty, variations: chosenVariationList(), market: intl ? "intl" : "br" });
    go("#/checkout");
  };
  const addToBag = () => {
    trackFunnelEvent(allPixels, "AddToCart", funnelOpts);
    saveBagDraft({ slug, qty, variations: chosenVariationList(), market: intl ? "intl" : "br" });
    setInBag(true);
    setBagOpen(true);
  };

  return (
    <div className="relative min-h-screen pb-24">
      {/* Ledzinho rolante no topo, igual ao da escova e editável no
          Admin (Produto & Loja → Ofertas) — vale para todas as páginas. */}
      <OfferTopBar settings={settings} />
      {/* Bolinha de avaliações removida da galeria (26/12/2026), igual
          à página da escova: cobria parte da foto no celular. */}
      <main className="mx-auto max-w-5xl">
        {query.isPending && (
          <p className="py-16 text-center text-[var(--dim)]">
            {tr("product.loading")}
          </p>
        )}
        {query.data && !product && (
          <div className="mx-auto max-w-md px-4 py-16 text-center">
            <p className="font-display text-lg font-extrabold">
              {tr("product.notFound")}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tr("product.notFoundText")}
            </p>
            <button
              type="button"
              onClick={() => go("#/")}
              className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
            >
              {tr("product.goBrush")}
            </button>
          </div>
        )}

        {product && (
          <>
            {/* Gallery + buy box, no mesmo molde da escova */}
            <div className="grid min-w-0 gap-0 md:grid-cols-2 md:gap-6 md:px-4 md:pt-5">
              <div className="min-w-0 bg-[var(--surface)] md:rounded-2xl md:shadow-sm">
                {/* Galeria num quadradinho menor e centralizado (máx.
                    540 px, 1:1), vídeo primeiro e miniaturas abaixo. */}
                <div className="relative mx-auto w-full max-w-[540px] touch-pan-y select-none" {...gallerySwipe}>
                  {/* Depilador: o vídeo de demonstração abre a página
                      (produto funcionando na primeira tela); a foto da
                      cor escolhida volta a aparecer quando a cliente
                      toca numa cor. */}
                  {variationPhoto &&
                  !(
                    isDepiladorBr &&
                    photoIdx === 0 &&
                    product?.videoUrl &&
                    Object.keys(selectedVariation).length === 0
                  ) ? (
                    <img
                      src={resolveMedia(variationPhoto)}
                      alt={dispTitle}
                      draggable={false}
                      className="aspect-square w-full bg-white object-contain md:rounded-t-2xl"
                    />
                  ) : media.length > 0 ? (
                    media[Math.min(photoIdx, media.length - 1)]?.type === "video" ? (
                      youtubeEmbed(media[Math.min(photoIdx, media.length - 1)]!.src) ? (
                        <iframe
                          src={youtubeEmbed(media[Math.min(photoIdx, media.length - 1)]!.src)}
                          title={tr("store.videoAria")}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          loading="lazy"
                          className="aspect-square w-full bg-black md:rounded-t-2xl"
                        />
                      ) : (
                        <video
                          src={resolveMedia(media[Math.min(photoIdx, media.length - 1)]!.src)}
                          controls
                          playsInline
                          autoPlay={isDepiladorBr && photoIdx === 0}
                          muted={isDepiladorBr && photoIdx === 0}
                          loop={isDepiladorBr && photoIdx === 0}
                          preload={isDepiladorBr && photoIdx === 0 ? "auto" : "metadata"}
                          aria-label={tr("store.videoAria")}
                          className="aspect-square w-full bg-black object-contain md:rounded-t-2xl"
                        />
                      )
                    ) : (
                      <img
                        src={resolveMedia(media[Math.min(photoIdx, media.length - 1)]?.src ?? "")}
                        alt={dispTitle}
                        draggable={false}
                        className="aspect-square w-full bg-white object-contain md:rounded-t-2xl"
                      />
                    )
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center bg-[var(--space-surface-alt)] text-[var(--dim)]">
                      {tr("product.photoSoon")}
                    </div>
                  )}
                  {displayDiscount > 0 && (
                    <span className="absolute right-3 top-3 rounded-full bg-[#00a650] px-3 py-1 font-display text-sm font-black text-white">
                      -{displayDiscount}%
                    </span>
                  )}
                  {media.length > 1 && !variationPhoto && (
                    <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white" aria-live="polite">
                      {Math.min(photoIdx, media.length - 1) + 1} / {media.length}
                    </span>
                  )}
                  {media.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label={tr("store.prevMedia")}
                        onClick={() =>
                          setPhotoIdx((photoIdx - 1 + media.length) % media.length)
                        }
                        className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        aria-label={tr("store.nextMedia")}
                        onClick={() => setPhotoIdx((photoIdx + 1) % media.length)}
                        className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>
                {media.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto px-3 py-3">
                    {media.map((m, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setPhotoIdx(i)}
                        aria-label={
                          m.type === "video"
                            ? tr("store.seeVideo")
                            : tr("store.seePhoto", { n: i + 1 })
                        }
                        aria-pressed={photoIdx === i}
                        className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${photoIdx === i ? "border-[var(--accent)]" : "border-transparent opacity-70"}`}
                      >
                        {m.type === "video" ? (
                          <>
                            {youtubeEmbed(m.src) ? (
                              <span className="block h-full w-full bg-black" />
                            ) : (
                              <video
                                src={resolveMedia(m.src)}
                                preload="metadata"
                                muted
                                playsInline
                                className="h-full w-full object-cover"
                              />
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                              <Play size={22} className="fill-white" />
                            </span>
                          </>
                        ) : (
                          <img
                            src={resolveMedia(m.src)}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <OfferRedStrip settings={settings} />
              </div>

              {/* Buy box */}
              <div className="min-w-0 bg-[var(--surface)] px-4 py-5 md:rounded-2xl md:shadow-sm">
                {categoryLabel && (
                  <span className="mb-2 inline-block rounded-full bg-[var(--space-surface-alt)] px-2.5 py-0.5 text-xs font-bold text-[var(--dim)]">
                    {categoryLabel}
                  </span>
                )}
                {dispBadges.length > 0 && (
                  <p className="mb-2 flex flex-wrap gap-1.5">
                    {dispBadges.map((b, i) => (
                      <span key={i} className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                        {b}
                      </span>
                    ))}
                  </p>
                )}
                <h1 className="text-lg font-bold leading-snug">{dispTitle}</h1>
                {isDepiladorBr ? (
                  <p className="mt-1 text-sm leading-snug text-[var(--dim)]">
                    <strong className="font-extrabold text-emerald-800">
                      Pele lisinha sem lâmina e sem cera.
                    </strong>{" "}
                    4 cabeças em um aparelho só: corpo, rosto, sobrancelhas e
                    nariz. Recarregável por USB.
                  </p>
                ) : (
                  dispSubtitle && (
                    <p className="mt-1 text-sm text-[var(--dim)]">{dispSubtitle}</p>
                  )
                )}
                {avg > 0 && !isDepiladorBr && (
                  <button
                    type="button"
                    onClick={() => document.getElementById("avaliacoes")?.scrollIntoView({ behavior: "smooth" })}
                    className="mt-1.5 flex min-h-9 items-center gap-2 text-xs"
                    aria-label={tr("store.seeReviews")}
                  >
                    <Stars value={avg} />
                    <span className="font-semibold text-[var(--accent)]">
                      {locale === "en" ? avg.toFixed(1) : avg.toFixed(1).replace(".", ",")}
                      {reviewsTotal > 0
                        ? ` · ${tr("store.reviewsCount", { n: reviewsTotal })}`
                        : ""}
                    </span>
                  </button>
                )}

                {/* Preço estilo Mercado Livre, igual ao da escova. */}
                <div className="mt-3">
                  {compareAtPrice > displayUnit && (
                    <p className="text-xs text-[var(--dim)]">
                      {tr("store.fromPrice")} <s>{money(compareAtPrice)}</s>
                      {qty > 1 ? tr("store.perUnitSuffix") : ""}
                    </p>
                  )}
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[32px] font-black leading-none text-[var(--text)]">
                      {unitPrice > 0
                        ? money(displayUnit)
                        : tr("product.pricePendingShort")}
                      {unitPrice > 0 && qty > 1 && (
                        <span className="text-base font-bold text-[var(--dim)]">
                          {tr("store.perUnitSuffix")}
                        </span>
                      )}
                    </span>
                    {displayDiscount > 0 && (
                      <span className="rounded bg-[#00a650] px-1.5 py-0.5 text-xs font-bold text-white">
                        {displayDiscount}% OFF
                      </span>
                    )}
                  </p>
                  {!intl && unitPrice > 0 && (
                    <p className="mt-1 text-sm">
                      {tr("store.orPixA")}{" "}
                      <strong>{money(qty > 1 ? pixTotal : pixPrice)}</strong>{" "}
                      {qty > 1
                        ? tr("store.orPixKitB", { qty })
                        : tr("store.orPixB")}
                      {settings.pixDiscountPercent > 0 && (
                        <span className="font-semibold text-emerald-600"> ({settings.pixDiscountPercent}% OFF)</span>
                      )}
                    </p>
                  )}
                  {!intl && unitPrice > 0 && (
                    <p className="text-sm text-[var(--dim)]">
                      {qty > 1
                        ? tr("store.installmentsKit", {
                            v: money(Math.round(qtyTotal / 12)),
                          })
                        : tr("store.installments", {
                            v: money(Math.round(unitPrice / 12)),
                          })}
                    </p>
                  )}
                  {intl && (
                    <p className="mt-0.5 text-sm text-[var(--dim)]">
                      {tr("product.paypalNote")}
                    </p>
                  )}
                  {qty > 1 && (
                    <p className="mt-2 border-t border-[var(--border)] pt-2 text-sm">
                      {tr("store.takingQty", { qty })}:{" "}
                      <strong className="text-emerald-600">{tr("store.perUnit", { v: money(effUnit) })}</strong>{" "}
                      · {tr("store.totalLabel")} <strong>{money(qtyTotal)}</strong>{" "}
                      <span className="font-semibold text-emerald-600">
                        ({tr("store.savingsInline", { v: money(qtySavings) })})
                      </span>
                    </p>
                  )}
                </div>

                {/* Limpeza de repetições (29/12/2026): o bloco verde
                    de selos saiu porque nota/avaliações ficam no
                    resumo com imagens perto do comprar, Pix/12x já
                    estão no preço, frete grátis na entrega estimada
                    e compra protegida na lista abaixo dos botões. */}

                {/* Entrega estimada automática, igual à da escova. */}
                <DeliveryEstimate settings={settings} />

                {/* Variações do produto (cor, voltagem, modelo, kit). */}
                {dispVariations.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {dispVariations.map((v, vi) => {
                      const chosen = selectedVariation[v.name] ?? v.options[0]?.label ?? "";
                      return (
                        <div key={vi}>
                          <p className="text-sm font-bold">
                            {v.name}: <span className="font-semibold text-[var(--dim)]">{chosen}</span>
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {v.options.map((o, oi) => (
                              <button
                                key={oi}
                                type="button"
                                aria-pressed={chosen === o.label}
                                onClick={() =>
                                  setSelectedVariation((prev) => ({ ...prev, [v.name]: o.label }))
                                }
                                className={`flex min-h-10 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold ${chosen === o.label ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)]"}`}
                              >
                                {o.photo ? (
                                  <img src={resolveMedia(o.photo)} alt="" className="h-6 w-6 rounded-full object-cover" loading="lazy" />
                                ) : null}
                                <ColorSwatch label={o.label} />{o.label}
                                {o.priceDeltaCents > 0 && (
                                  <span className="text-xs font-semibold">+ {money(o.priceDeltaCents)}</span>
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Kits em quadradinhos estilo Velo, componente único. */}
                {!isAppmaxTestProduct && (
                  <>
                    <KitSelector tiers={tiers} unitPriceCents={unitPrice} activeMinQty={activeTier.minQty} onSelect={setQty} money={money} locale={locale} />

                <div className="mt-4 flex items-center gap-3">
                  <span className="text-sm font-semibold">{tr("store.quantity")}</span>
                  <div className="flex items-center rounded-full border border-[var(--border)]">
                    <button
                      type="button"
                      aria-label={tr("store.decreaseQty")}
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                    >
                      −
                    </button>
                    <span className="w-8 text-center font-display font-bold" aria-live="polite">{qty}</span>
                    <button
                      type="button"
                      aria-label={tr("store.increaseQty")}
                      onClick={() => setQty(Math.min(20, qty + 1))}
                      className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
                  </>
                )}

                {unitPrice > 0 ? (
                  <>
                    {/* Botões estilo Mercado Livre, iguais aos da escova. */}
                    <button
                      type="button"
                      onClick={startCheckout}
                      style={buyButtonStyle(settings)}
              className="font-display mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#3483fa] text-lg font-black uppercase tracking-wide text-white shadow-md active:scale-[0.99]"
                    >
                      <Zap size={22} /> {buyButtonLabel(settings, locale, "buyNow", tr("store.buyNow"))}
                    </button>
                    <button
                      type="button"
                      onClick={addToBag}
                      className="font-display mt-2.5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#d9e7fa] text-lg font-extrabold text-[#3483fa] active:scale-[0.99]"
                    >
                      <ShoppingBag size={21} /> {buyButtonLabel(settings, locale, "addToBag", tr("store.addToBag"))}
                    </button>
                  </>
                ) : (
                  <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
                    {tr("product.pricePending")}
                  </p>
                )}

                {isDepiladorBr && unitPrice > 0 && (
                  <DepiladorReviewSummaryTop reviews={reviews} avg={avg} />
                )}

                {/* Vendedor/loja: quem vende, direto ao ponto. */}
                <p className="mt-4 flex items-center gap-1.5 text-sm">
                  <BadgeCheck size={16} className="shrink-0 text-[var(--accent)]" />
                  <span className="text-[var(--dim)]">{withNoTranslate(tr("store.soldBy", { name: product?.storeName || "VF Shop" }), product?.storeName || "VF Shop")}</span>
                </p>

                <ul className="mt-5 space-y-2 text-sm">
                  {!isDepiladorBr && (
                    <li className="flex items-center gap-2">
                      <Truck size={17} className="text-[var(--accent)]" />{" "}
                      {intl ? tr("store.intlShippingLine") : tr("store.freeShippingLine")}
                    </li>
                  )}
                  <li className="flex items-center gap-2">
                    <ShieldCheck size={17} className="text-[var(--accent)]" /> {tr("store.protectedLine")}
                  </li>
                  <li className="flex items-center gap-2">
                    <Clock3 size={17} className="text-[var(--accent)]" /> {tr("store.postLine")}
                  </li>
                </ul>
              </div>
            </div>

            {/* Parcele suas compras nas melhores bandeiras, igual à escova.
                No depilador sai: Pix e 12x já estão junto do preço. */}
            {!isDepiladorBr && (
              <div className="mx-auto mt-6 max-w-3xl px-4">
                <InstallmentBrands intl={intl} />
              </div>
            )}

            {/* Antes e Depois em slider de arrastar, igual ao da escova.
                Sem antes/depois, a descrição vira o gatilho da barra
                inferior. */}
            <div ref={beforeAfterRef} className="mt-8">
              {/* Cronômetro HH:MM:SS da mesma Oferta do Dia, logo acima
                  do Antes e Depois, igual à escova. */}
              <OfferCountdownClock settings={settings} />
              {hasBeforeAfter && (
                <section aria-label={tr("store.beforeAfterTitle")} className="mx-auto max-w-3xl px-4">
                  <h2 className="font-display text-center text-xl font-extrabold text-[var(--text)]">
                    {tr("store.beforeAfterTitleA")} <span className="text-[var(--accent)]">{tr("store.beforeAfterTitleB")}</span>
                  </h2>
                  <p className="mb-4 mt-1 text-center text-sm text-[var(--dim)]">
                    {tr("product.beforeAfterSub")}
                  </p>
                  <BeforeAfterSlider
                    before={resolveMedia(product.beforeAfter!.before)}
                    after={resolveMedia(product.beforeAfter!.after)}
                    beforeLabel={tr("store.before")}
                    afterLabel={tr("store.after")}
                    beforeAlt={tr("store.beforeAlt")}
                    afterAlt={tr("store.afterAlt")}
                    dragAriaLabel={tr("store.dragCompareAria")}
                    dividerAriaLabel={tr("store.dividerAria")}
                    fit="contain"
                  />
                </section>
              )}

              {/* Descrição completa em blocos, igual à da escova. */}
              {hasDescription && (
                <section id="descricao-produto" aria-label={tr("store.description")} className="mx-auto mt-10 max-w-3xl px-4">
                  <h2 className="font-display text-xl font-extrabold">{tr("store.description")}</h2>
                  <div className="mt-3 rounded-2xl bg-[var(--surface)] p-5 shadow-sm">
                    {dispDescription && (
                      <p className="mb-3 whitespace-pre-wrap text-sm leading-relaxed">
                        {dispDescription}
                      </p>
                    )}
                    {dispBlocks.map((b, i) => {
                      if (b.type === "heading") {
                        return (
                          <h3 key={i} className="font-display mb-2 mt-5 text-xl font-extrabold first:mt-0">
                            {b.content}
                          </h3>
                        );
                      }
                      if (b.type === "image") {
                        const src = resolveMediaLocale(b.content, locale);
                        const isGif = src.toLowerCase().includes(".gif");
                        return (
                          <img
                            key={i}
                            src={src}
                            alt={tr("store.descImageAlt")}
                            className={
                              isGif
                                ? "mx-auto my-4 block w-full max-w-[430px] rounded-none"
                                : "my-4 w-full rounded-xl"
                            }
                            loading={isGif ? "eager" : "lazy"}
                          />
                        );
                      }
                      if (b.type === "video") {
                        return (
                          <video
                            key={i}
                            src={resolveMedia(b.content)}
                            controls
                            playsInline
                            preload="metadata"
                            className="my-4 w-full rounded-xl bg-black"
                          />
                        );
                      }
                      return (
                        <p key={i} className="mb-3 whitespace-pre-wrap text-sm leading-relaxed">
                          {b.content}
                        </p>
                      );
                    })}
                    {product.descriptionImage && (
                      <img
                        src={resolveMedia(product.descriptionImage)}
                        alt={dispTitle}
                        className="my-4 w-full rounded-xl"
                        loading="lazy"
                      />
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Características do produto */}
            {dispSpecs.length > 0 && (
              <section aria-label={tr("product.specsTitle")} className="mx-auto mt-10 max-w-3xl px-4">
                {isDepiladorBr ? (
                  <div className="overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm">
                    <button
                      type="button"
                      aria-expanded={specsOpen}
                      onClick={() => setSpecsOpen((open) => !open)}
                      className="flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left"
                    >
                      <span className="font-display text-xl font-extrabold">
                        {tr("product.specsTitle")}
                      </span>
                      <ChevronDown
                        size={24}
                        className={`shrink-0 text-[var(--accent)] transition-transform ${specsOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                    {specsOpen && (
                      <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)] px-5">
                        {dispSpecs.map((s, i) => (
                          <div key={i} className="flex gap-3 py-2.5 text-sm">
                            <dt className="w-2/5 shrink-0 font-semibold text-[var(--dim)]">
                              {s.label}
                            </dt>
                            <dd className="min-w-0 flex-1 font-semibold">{s.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                ) : (
                  <>
                    <h2 className="font-display text-xl font-extrabold">{tr("product.specsTitle")}</h2>
                    <dl className="mt-3 divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] px-5 shadow-sm">
                      {dispSpecs.map((s, i) => (
                        <div key={i} className="flex gap-3 py-2.5 text-sm">
                          <dt className="w-2/5 shrink-0 font-semibold text-[var(--dim)]">
                            {s.label}
                          </dt>
                          <dd className="min-w-0 flex-1 font-semibold">{s.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </section>
            )}

            {/* Experiência premium interativa, só no depilador e em
                português, mais para baixo (28/12): depois da descrição
                e das características, antes das avaliações. */}
            {slug === DEPILADOR_SLUG && locale === "pt" && !intl && <DepiladorPremium />}

            {/* Avaliações com foto/vídeo, mesma seção da escova */}
            {reviews.length > 0 && (
              <div id="avaliacoes" className="mt-10 scroll-mt-20">
                <ReviewsSection
                  reviews={reviews}
                  summaryRating={avg}
                  variant="list"
                  title={isDepiladorBr ? "Feedback real de quem já está usando" : undefined}
                />
              </div>
            )}
            {product && <ProductReviewForm slug={slug} locale={locale} />}

            {/* Selos de confiança, iguais aos da escova. No depilador
                saem na limpeza de repetições: compra protegida,
                postagem e frete já estão na parte de cima. */}
            {!isDepiladorBr && (
              <section className="mx-auto mt-10 max-w-3xl px-4" aria-label={tr("checkout.trustAria")}>
                {(() => {
                  const trustCards = [
                    { icon: ShieldCheck, title: tr("store.trust1Title"), text: isIntl ? tr("store.trust1TextIntl") : tr("store.trust1Text", { gateway: settings.brGateway === "appmax" ? "Appmax" : settings.brGateway === "pagarme" ? "Pagar.me" : "Mercado Pago" }) },
                    { icon: Timer, title: tr("store.trust2Title"), text: tr("store.trust2Text") },
                    { icon: Truck, title: tr("store.trust3Title"), text: tr("store.trust3Text") },
                  ];
                  return (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {trustCards.map((c) => (
                        <div key={c.title} className="rounded-2xl bg-[var(--surface)] p-4 text-center shadow-sm">
                          <c.icon size={26} className="mx-auto text-[var(--accent)]" />
                          <p className="font-display mt-2 font-bold">{c.title}</p>
                          <p className="text-sm text-[var(--dim)]">{c.text}</p>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </section>
            )}
          </>
        )}
      </main>

      <Footer settings={settings} market={intl ? "intl" : "br"} branding={product ? { storeName: product.storeName, logoUrl: product.logoUrl } : undefined} />

      {/* Bolinha de stories dos clientes (29/12/2026), só no Brasil
          e só com avaliações reais do produto: foto/vídeo real quando
          existe, nome, nota e trechinho real do texto, rotacionando.
          Nada de popup de compra inventado, cidade ou horário. Ela é
          arrastável, aparece por alguns segundos, some para a
          gavetinha no canto e volta a aparecer sozinha. */}
      {product && locale === "pt" && !intl && reviews.length > 0 && !bagOpen && (
        <StoryBubble reviews={reviews} settings={settings} fallback={false} cycle />
      )}

      {/* Suporte no WhatsApp: sobe quando a barra inferior aparece */}
      <WhatsAppSupport lifted={barVisible} genericIcon />

      {/* Barra inferior móvel igual à da escova: sacolinha + Comprar Agora */}
      {product && unitPrice > 0 && barVisible && (
        <div className={`vf-slide-up fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] px-3 pb-safe pt-2.5 shadow-[0_-4px_20px_rgba(0,0,0,0.12)] ${isDepiladorBr ? "md:hidden" : ""}`}>
          <div className="mx-auto flex max-w-3xl items-center gap-2.5">
            <button
              type="button"
              onClick={addToBag}
              aria-label={tr("store.bagOpenAria")}
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[var(--accent)] text-[var(--accent)]"
            >
              <ShoppingBag size={21} />
              {inBag && (
                <span className="font-display absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--orange)] px-1 text-[11px] font-black text-white">
                  {qty}
                </span>
              )}
            </button>
            <div className="hidden min-w-0 flex-1 min-[420px]:block">
              <p className="truncate text-sm font-bold">
                {money(qtyTotal)}
                {qty > 1 && <span className="font-semibold text-[var(--dim)]">{tr("store.bottomBarUnits", { qty })}</span>}
              </p>
              {!intl && (
                <p className="truncate text-xs text-[var(--dim)]">{tr("store.bottomBarPix", { v: money(pixTotal) })}</p>
              )}
            </div>
            <button
              type="button"
              onClick={startCheckout}
              style={buyButtonStyle(settings)}
              className="font-display flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#3483fa] px-3 font-black uppercase text-white sm:flex-[1.4]"
            >
              <Zap size={19} className="shrink-0" /> {buyButtonLabel(settings, locale, "buyNow", tr("store.buyNow"))}
            </button>
          </div>
        </div>
      )}

      {/* Gavetinha da sacola, igual à da escova */}
      {product && bagOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={tr("store.bagDrawerAria")}>
          <button
            type="button"
            aria-label={tr("store.bagClose")}
            onClick={() => setBagOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-black/55"
          />
          <div className="vf-slide-up absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pb-safe pt-4 shadow-2xl sm:inset-x-auto sm:bottom-0 sm:right-0 sm:top-0 sm:max-h-none sm:w-[420px] sm:rounded-none">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-extrabold leading-tight">{tr("store.bagAdded")}</p>
                <p className="text-sm text-[var(--dim)]">{tr("store.bagTitle")}</p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label={tr("store.bagClose")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-[var(--dim)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mt-4 flex gap-3 rounded-2xl border border-[var(--border)] p-3">
              {photos[0] ? (
                <img
                  src={resolveMedia(variationPhoto || photos[0])}
                  alt={dispTitle}
                  className="h-20 w-20 shrink-0 rounded-xl object-cover"
                />
              ) : (
                <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[var(--space-surface-alt)] text-[var(--dim)]">
                  <ShoppingBag size={26} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-bold leading-snug">{dispTitle}</p>
                <p className="mt-0.5 text-sm text-[var(--dim)]">{tr("store.perUnit", { v: money(effUnit) })}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center rounded-full border border-[var(--border)]">
                    <button
                      type="button"
                      aria-label={tr("store.decreaseQty")}
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      className="flex h-9 w-9 items-center justify-center text-lg font-bold"
                    >
                      −
                    </button>
                    <span className="w-7 text-center font-display text-sm font-bold" aria-live="polite">{qty}</span>
                    <button
                      type="button"
                      aria-label={tr("store.increaseQty")}
                      onClick={() => setQty(Math.min(20, qty + 1))}
                      className="flex h-9 w-9 items-center justify-center text-lg font-bold"
                    >
                      +
                    </button>
                  </div>
                  <p className="font-display text-base font-black">{money(qtyTotal)}</p>
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-1 text-sm">
              <p className="flex items-center justify-between">
                <span className="text-[var(--dim)]">{tr("checkout.subtotal")}</span>
                <span className="font-semibold">{money(qtySubtotal)}</span>
              </p>
              {qtySavings > 0 && (
                <p className="flex items-center justify-between text-emerald-600">
                  <span>{tr("checkout.qtyDiscount", { qty, p: tierPercent })}</span>
                  <span className="font-semibold">−{money(qtySavings)}</span>
                </p>
              )}
              {!intl && (
                <p className="flex items-center justify-between">
                  <span className="text-[var(--dim)]">{tr("store.bottomBarPix", { v: money(pixTotal) })}</span>
                  <span className="font-semibold">{money(pixTotal)}</span>
                </p>
              )}
              <p className="flex items-center justify-between border-t border-[var(--border)] pt-2 text-base">
                <span className="font-bold">{tr("checkout.total")}</span>
                <span className="font-display font-black">{money(qtyTotal)}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={startCheckout}
              className="font-display mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#3483fa] py-3.5 text-base font-black uppercase tracking-wide text-white shadow-md active:scale-[0.99]"
            >
              <Zap size={20} /> {tr("store.goCheckout")}
            </button>
            <button
              type="button"
              onClick={() => setBagOpen(false)}
              className="font-display mt-2.5 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[var(--border)] font-bold text-[var(--dim)]"
            >
              {tr("store.continueShopping")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
