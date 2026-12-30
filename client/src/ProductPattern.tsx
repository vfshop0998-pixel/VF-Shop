import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { photoList, resolveMedia, reviewBodyOf, reviewVideoOf, type Review } from "./lib";
import { useLocale, type Locale } from "./i18n";

/**
 * Padrão de página de venda da loja toda (29/12/2026): componentes
 * compartilhados por todos os produtos e pela escova, para nenhum
 * conserto ficar preso numa página só.
 */

/**
 * Carrossel horizontal de cartões (29/12/2026, pedido do dono):
 * desliza com o dedo, um cartão grande por vez com o próximo
 * espiando na lateral, bolinhas de posição e setinhas discretas.
 * A rolagem vertical da página continua livre.
 */
export function SwipeCarousel({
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
 * Tópicos do resumo estilo Shopee (29/12/2026, molde do print do
 * dono): tema em negrito + frase curta tirada da avaliação REAL
 * cadastrada. O tema só entra se uma avaliação real com nota boa
 * tiver uma frase com aquela palavra; a frase mostrada é trecho
 * dessa avaliação, nunca elogio inventado. Sem frase que sustente,
 * o tópico não aparece.
 */
const REVIEW_TOPICS: { label: Record<string, string>; words: RegExp }[] = [
  {
    label: { pt: "Eficiência", en: "Effectiveness", es: "Eficacia" },
    words: /efici[êe]ncia|removeu|retira|tira bem|tira os pelos|remove os pelos|depila bem|funciona|resultado|pot[êe]ncia|potente|limpa bem|removes|works well|effective|quita bien|funciona bien/i,
  },
  {
    label: { pt: "Versatilidade", en: "Versatility", es: "Versatilidad" },
    words: /bu[çc]o|sobrancelha|axila|pernas|v[áa]rias [áa]reas|vers[áa]til|rosto e|eyebrow|underarm|legs|cejas|axilas|piernas/i,
  },
  {
    label: { pt: "Facilidade de uso", en: "Ease of use", es: "Facilidad de uso" },
    words: /f[áa]cil|pr[áa]tic|simples de usar|r[áa]pido de usar|easy to use|practical|sencillo|f[áa]cil de usar/i,
  },
  {
    label: { pt: "Conforto", en: "Comfort", es: "Comodidad" },
    words: /n[ãa]o d[óo]i|indolor|n[ãa]o machuca|suave|pele lisinha|sem dor|painless|gentle|sin dolor|suave/i,
  },
  {
    label: { pt: "Bateria", en: "Battery", es: "Batería" },
    words: /bateria|carrega|carregamento|battery|charge|bater[íi]a|carga/i,
  },
  {
    label: { pt: "Qualidade", en: "Quality", es: "Calidad" },
    words: /qualidade|material|resistente|bem feito|acabamento|quality|well made|calidad|bien hecho/i,
  },
  {
    label: { pt: "Entrega", en: "Delivery", es: "Entrega" },
    words: /chegou|entrega|embalad|antes do prazo|delivered|shipping|packag|lleg[óo]|embalaje/i,
  },
  {
    label: { pt: "Custo-benefício", en: "Value for money", es: "Relación calidad-precio" },
    words: /custo.?benef[íi]cio|vale a pena|vale o pre[çc]o|barato|worth it|good value|vale la pena|buen precio/i,
  },
];

function reviewTopicExcerpts(reviews: Review[], locale: Locale): { label: string; text: string }[] {
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const sentenceWith = (body: string, words: RegExp): string => {
    const parts = body
      .replace(
        /\s*(Efici[êe]ncia|Versatilidade|Conforto|Qualidade|Entrega|Bateria|Custo-benef[íi]cio):/gi,
        "\n$1:",
      )
      .split(/(?<=[.!?])\s+|\n+/)
      .map(clean)
      .filter((p) => p.length >= 12 && !/shopee|aliexpress|cj\s*dropshipping/i.test(p));
    const hit = parts.find((p) => words.test(p));
    if (!hit) return "";
    // Tira rótulo repetido do começo ("Eficiência: ...") porque o
    // tema já vai em negrito antes da frase.
    const text = hit.replace(/^[^:]{3,24}:\s*/, "");
    const capped = text.length > 115 ? `${text.slice(0, 112).trimEnd()}…` : text;
    return capped.charAt(0).toUpperCase() + capped.slice(1);
  };
  const good = reviews.filter((r) => r.rating >= 4);
  const pool = good.length > 0 ? good : reviews;
  const topics: { label: string; text: string }[] = [];
  const usedBodies = new Set<string>();
  for (const topic of REVIEW_TOPICS) {
    if (topics.length >= 3) break;
    // Entre as frases reais com o tema, prefere a mais completa sem
    // virar textao: nem curtinha demais, nem longa demais.
    let best: { body: string; text: string; score: number } | null = null;
    for (const r of pool) {
      const body = reviewBodyOf(r, locale);
      if (!body || usedBodies.has(body)) continue;
      const text = sentenceWith(body, topic.words);
      if (!text) continue;
      const len = text.length;
      const score = len < 25 ? len : len <= 110 ? 100 - Math.abs(70 - len) / 10 : 60 - (len - 110) / 10;
      if (!best || score > best.score) best = { body, text, score };
    }
    if (best) {
      topics.push({ label: topic.label[locale] ?? topic.label.pt ?? "", text: best.text });
      usedBodies.add(best.body);
    }
  }
  // Poucas avaliações ou nenhum tema reconhecido: mostra só frases
  // reais, sem tema inventado.
  if (topics.length === 0) {
    for (const r of pool) {
      if (topics.length >= 2) break;
      const body = reviewBodyOf(r, locale);
      const text = body ? sentenceWith(body, /.+/) : "";
      if (!text || usedBodies.has(body)) continue;
      topics.push({
        label: locale === "en" ? "What they said" : locale === "es" ? "Lo que dijeron" : "O que falaram",
        text,
      });
      usedBodies.add(body);
    }
  }
  return topics;
}

/**
 * Resumo de avaliações estilo Shopee (29/12/2026, molde do print do
 * dono), entre o contador da Oferta do Dia e o Antes e Depois,
 * logo abaixo do bloco de compra: linha com nota e total reais e
 * setinha para as avaliações completas, "Resumo das avaliações" com
 * tópicos tirados das avaliações reais e fileira de foto/vídeo
 * reais com +número real na última. Clicando, abre o leque grande
 * com setinhas, miniaturas e X para voltar de onde estava. Nada de
 * barra de distribuição por estrela nem número inventado.
 */
export function ReviewSummaryTop({ reviews, avg }: { reviews: Review[]; avg: number }) {
  const { locale } = useLocale();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const media = useMemo(() => {
    const items: { kind: "photo" | "video"; src: string; thumb: string; name: string; rating: number; body: string }[] = [];
    const seen = new Set<string>();
    for (const r of reviews) {
      for (const p of photoList(r.photoUrl)) {
        const src = resolveMedia(p);
        if (!src || seen.has(src)) continue;
        seen.add(src);
        items.push({ kind: "photo", src, thumb: src, name: r.name, rating: r.rating, body: reviewBodyOf(r, locale) });
      }
      for (const v of (r.videoUrl || "").split("|")) {
        const vid = reviewVideoOf(v.trim());
        if (!vid || seen.has(vid.src)) continue;
        seen.add(vid.src);
        items.push({ kind: "video", src: vid.src, thumb: vid.poster, name: r.name, rating: r.rating, body: reviewBodyOf(r, locale) });
      }
    }
    return items;
  }, [reviews, locale]);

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

  const topics = reviewTopicExcerpts(reviews, locale);
  const shownMedia = media.slice(0, 3);
  const extraMedia = media.length - shownMedia.length;
  const goReviews = () =>
    document.getElementById("avaliacoes")?.scrollIntoView({ behavior: "smooth" });

  return (
    <section
      aria-label={locale === "en" ? "Product reviews" : locale === "es" ? "Opiniones del producto" : "Avaliações do produto"}
      className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5"
    >
      <button
        type="button"
        onClick={goReviews}
        className="flex min-h-10 w-full items-center gap-1.5 text-left"
        aria-label={locale === "en" ? "See all reviews" : locale === "es" ? "Ver todas las opiniones" : "Ver todas as avaliações"}
      >
        <span className="font-display text-lg font-extrabold">{avg.toFixed(1).replace(".", ",")}</span>
        <span className="text-lg text-amber-500" aria-hidden="true">★</span>
        <span className="font-display text-base font-bold">
          {locale === "en" ? "Product reviews" : locale === "es" ? "Opiniones del producto" : "Avaliações do produto"}{" "}
          <span className="font-semibold text-[var(--dim)]">({reviews.length})</span>
        </span>
        <ChevronRight size={20} className="ml-auto shrink-0 text-[var(--dim)]" />
      </button>
      <div className="mt-1.5 rounded-lg bg-black/[0.04] p-2.5">
        <h2 className="font-display text-base font-extrabold">
          {locale === "en" ? "Review summary" : locale === "es" ? "Resumen de las opiniones" : "Resumo das avaliações"}
        </h2>
        {topics.length > 0 && (
          <ul className="mt-1.5 space-y-1 text-sm leading-snug">
            {topics.map((t) => (
              <li key={`${t.label}-${t.text}`} className="flex gap-2">
                <span aria-hidden="true">•</span>
                <span>
                  <strong className="font-extrabold">{t.label}:</strong> {t.text}
                </span>
              </li>
            ))}
          </ul>
        )}
        {shownMedia.length > 0 && (
          <div className="mt-2 flex gap-1.5">
            {shownMedia.map((m, i) => (
              <button
                key={m.src}
                type="button"
                onClick={() => setOpenIdx(i)}
                aria-label={
                  i === shownMedia.length - 1 && extraMedia > 0
                    ? locale === "en"
                      ? `See ${extraMedia} more review photos and videos`
                      : locale === "es"
                        ? `Ver ${extraMedia} fotos y videos más de las opiniones`
                        : `Ver mais ${extraMedia} fotos e vídeos das avaliações`
                    : m.kind === "video"
                      ? locale === "en"
                        ? `Watch ${m.name}'s review video`
                        : locale === "es"
                          ? `Ver el video de la opinión de ${m.name}`
                          : `Assistir vídeo da avaliação de ${m.name}`
                      : locale === "en"
                        ? `Enlarge ${m.name}'s review photo`
                        : locale === "es"
                          ? `Ampliar la foto de la opinión de ${m.name}`
                          : `Ampliar foto da avaliação de ${m.name}`
                }
                className="relative h-20 min-w-0 flex-1 overflow-hidden rounded-lg bg-black/5"
              >
                {m.thumb ? (
                  <img src={m.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <video src={m.src} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                )}
                {m.kind === "video" && !(i === shownMedia.length - 1 && extraMedia > 0) && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55">
                      <Play size={16} className="fill-white" />
                    </span>
                  </span>
                )}
                {i === shownMedia.length - 1 && extraMedia > 0 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                    <span className="rounded-full bg-black/65 px-2.5 py-1 font-display text-sm font-extrabold text-white">
                      +{extraMedia}
                    </span>
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      {current && openIdx !== null && (
        <div
          className="fixed inset-0 z-[70] flex flex-col bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={locale === "en" ? "Review photos and videos" : locale === "es" ? "Fotos y videos de las opiniones" : "Fotos e vídeos das avaliações"}
          onClick={() => setOpenIdx(null)}
        >
          <button
            type="button"
            onClick={() => setOpenIdx(null)}
            aria-label={locale === "en" ? "Close and return to the page" : locale === "es" ? "Cerrar y volver a la página" : "Fechar e voltar para a página"}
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
                alt={locale === "en" ? `${current.name}'s review photo` : locale === "es" ? `Foto de la opinión de ${current.name}` : `Foto da avaliação de ${current.name}`}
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
                {openIdx + 1} {locale === "en" ? "of" : "de"} {media.length}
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
                  aria-label={locale === "en" ? `See review media ${i + 1}` : locale === "es" ? `Ver medio ${i + 1} de las opiniones` : `Ver mídia ${i + 1} das avaliações`}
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
 * Preço final sem conta mental (29/12/2026, diagnóstico aprovado):
 * o cupom automático já entra sozinho no checkout, então a página
 * mostra quanto a cliente paga de verdade no cartão e no Pix,
 * calculado igual ao checkout (cupom sobre o total já com desconto
 * de kit; Pix sobre o total com cupom). Só Brasil; fora, nada de
 * Pix nem cupom em real na primeira tela.
 */
export function FinalPriceNote({
  totalCents,
  couponPercent,
  pixPercent,
  freeShipping,
  money,
}: {
  totalCents: number;
  couponPercent: number;
  pixPercent: number;
  freeShipping: boolean;
  money: (cents: number) => string;
}) {
  const { locale, isIntl } = useLocale();
  if (isIntl || locale !== "pt" || totalCents <= 0 || couponPercent <= 0) return null;
  const couponTotal = totalCents - Math.round((totalCents * couponPercent) / 100);
  const pixFinal =
    pixPercent > 0
      ? Math.round(couponTotal * (1 - pixPercent / 100))
      : couponTotal;
  return (
    <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm leading-snug text-emerald-900 ring-1 ring-emerald-200">
      <strong className="font-extrabold">Preço final no checkout, sem conta:</strong>{" "}
      o cupom <strong className="font-extrabold">VFSHOP10</strong> de {couponPercent}% já
      entra sozinho. Você paga{" "}
      <strong className="font-extrabold">{money(couponTotal)}</strong> no cartão (12x de{" "}
      {money(Math.round(couponTotal / 12))}) ou{" "}
      <strong className="font-extrabold">{money(pixFinal)}</strong> no Pix.
      {freeShipping ? " Frete grátis." : ""}
    </p>
  );
}

/**
 * Confiança colada no botão de comprar (29/12/2026): compra
 * protegida, devolução em até 7 dias, formas de pagamento do
 * mercado e suporte. Brasil: Pix, cartão e WhatsApp. Fora: sem
 * Pix nem WhatsApp brasileiro.
 */
export function TrustNearBuy() {
  const { locale, isIntl } = useLocale();
  const items =
    locale === "en"
      ? ["Protected purchase", "Returns within 7 days", "Secure payment", "Store support"]
      : locale === "es"
        ? ["Compra protegida", "Devolución en 7 días", "Pago seguro", "Soporte de la tienda"]
        : isIntl
          ? ["Compra protegida", "Devolução em até 7 dias", "Pagamento seguro", "Suporte da loja"]
          : [
              "Compra protegida",
              "Devolução em até 7 dias",
              "Pix e cartão em até 12x",
              "Suporte no WhatsApp",
            ];
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={items.join(", ")}>
      {items.map((item) => (
        <li
          key={item}
          className="rounded-full bg-[var(--space-surface-alt)] px-2.5 py-1 text-xs font-bold leading-tight"
        >
          ✓ {item}
        </li>
      ))}
    </ul>
  );
}
