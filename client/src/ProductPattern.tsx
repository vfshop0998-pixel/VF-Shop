import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Play, X } from "lucide-react";
import { photoList, resolveMedia, reviewBodyOf, reviewVideoOf, type Review } from "./lib";
import { useLocale } from "./i18n";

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
 * Resumo de avaliações perto do comprar (29/12/2026, pedido do
 * dono): nota e total reais, carrossel só com foto/vídeo reais das
 * avaliações cadastradas e botão para descer direto às avaliações
 * completas. Clicando numa mídia, abre o leque grande com setinhas,
 * miniaturas e X para voltar de onde a cliente estava. Nada de
 * barra estilo Shopee nem cliente/foto/número inventado.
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

  return (
    <section aria-label={locale === "en" ? "Feedback summary" : locale === "es" ? "Resumen de opiniones" : "Resumo de feedbacks"} className="mt-3 rounded-2xl border border-orange-100 bg-[#fff8f3] p-3">
      <h2 className="font-display text-lg font-extrabold">{locale === "en" ? "Feedback summary" : locale === "es" ? "Resumen de opiniones" : "Resumo de feedbacks"}</h2>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-base font-extrabold">
          <span className="text-[#ee4d2d]">★ {avg.toFixed(1).replace(".", ",")}</span>{" "}
          · {reviews.length} {locale === "en" ? "real reviews" : locale === "es" ? "opiniones reales" : "avaliações reais"}
        </p>
        <button
          type="button"
          onClick={() => document.getElementById("avaliacoes")?.scrollIntoView({ behavior: "smooth" })}
          className="min-h-10 rounded-full border-2 border-[var(--accent)] px-4 font-display text-sm font-extrabold text-[var(--accent)]"
        >
          {locale === "en" ? "See reviews" : locale === "es" ? "Ver opiniones" : "Ver avaliações"}
        </button>
      </div>
      {media.length > 0 && (
        <div className="-mx-4 mt-3 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [touch-action:pan-x_pan-y] [&::-webkit-scrollbar]:hidden">
          {media.map((m, i) => (
            <button
              key={m.src}
              type="button"
              onClick={() => setOpenIdx(i)}
              aria-label={m.kind === "video" ? (locale === "en" ? `Watch ${m.name}'s review video` : locale === "es" ? `Ver el video de la opinión de ${m.name}` : `Assistir vídeo da avaliação de ${m.name}`) : (locale === "en" ? `Enlarge ${m.name}'s review photo` : locale === "es" ? `Ampliar la foto de la opinión de ${m.name}` : `Ampliar foto da avaliação de ${m.name}`)}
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

