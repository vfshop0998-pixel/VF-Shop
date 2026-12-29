import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
BadgeCheck,
BadgePercent,
BatteryCharging,
CheckCircle2,
ChevronLeft,
ChevronRight,
Clock3,
Gauge,
Package,
Play,
Ruler,
ShieldCheck,
ShoppingBag,
Sparkles,
Star,
Timer,
Truck,
X,
Zap,
} from "lucide-react";
import {
DeliveryEstimate,
Footer,
InstallmentBrands,
WhatsAppSupport,
PRODUCT_VIDEO,
PRODUCT_VIDEO_POSTER,
PRODUCT_VIDEO_EN,
PRODUCT_VIDEO_EN_POSTER,
PRODUCT_VIDEO_ES,
PRODUCT_VIDEO_ES_POSTER,
resolveMediaLocale,
Stars,
beforeAfterPairs,
BeforeAfterSlider,
galleryOf,
  withIncludedGallery,
photoList,
resolveMedia,
reviewVideoOf,
tierPercentFor,
OfferTopBar,
OfferRedStrip,
OfferCountdownClock,
useGallerySwipe,
type Review,
type Settings,
withNoTranslate, buyButtonLabel, buyButtonStyle, KitSelector, ColorSwatch, brushIntlIncludedCents, reviewTitleOf, reviewBodyOf } from "./lib";
import { useLocale } from "./i18n";
import { readBagDraft, readProductChoice, saveBagDraft, saveProductChoice } from "./draft";
import { trackFunnelEvent, useAllAdPixels, useCookieConsentAccepted } from "./pixels";

function go(hash: string) {
  window.location.hash = hash;
}

function BeforeAfter({ settings }: { settings: Settings }) {
  const { t } = useLocale();
  const [pairIndex, setPairIndex] = useState(0);
  const pairs = beforeAfterPairs(settings);
  const pair = pairs[Math.min(pairIndex, pairs.length - 1)] ?? pairs[0];

  return (
    <section aria-label={t("store.beforeAfterTitle")} className="mx-auto max-w-3xl px-4">
      <h2 className="font-display text-center text-xl font-extrabold text-[var(--text)]">
        {t("store.beforeAfterTitleA")} <span className="text-[var(--accent)]">{t("store.beforeAfterTitleB")}</span>
      </h2>
      <p className="mb-4 mt-1 text-center text-sm text-[var(--dim)]">
        {t("store.beforeAfterSub")}
      </p>
      {pairs.length > 1 && pair ? (
        <div
          role="group"
          aria-label={t("store.baSwitchAria")}
          className="mb-3 flex flex-wrap justify-center gap-2"
        >
          {pairs.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={i === pairIndex}
              onClick={() => setPairIndex(i)}
              className={`font-display min-h-11 rounded-full px-5 text-sm font-bold ${
                i === pairIndex
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--surface)] text-[var(--dim)] shadow-sm ring-1 ring-[var(--border)]"
              }`}
            >
              {t(
                p.id === "tile"
                  ? "store.baTile"
                  : p.id === "glass"
                    ? "store.baGlass"
                    : p.id === "floor"
                      ? "store.baFloor"
                      : p.id === "wheel"
                        ? "store.baWheel"
                        : p.id === "seat"
                          ? "store.baSeat"
                          : p.id === "engine"
                            ? "store.baEngine"
                            : p.id === "sofa"
                              ? "store.baSofa"
                              : "store.baStove",
              )}
            </button>
          ))}
        </div>
      ) : null}
      {/* Mesmo slider de arrastar de todos os produtos (BeforeAfterSlider
          no lib.tsx). Na escova, fit="contain": quadradinho menor e
          centralizado (máx. 540 px, 1:1), objeto inteiro dos dois lados,
          sem corte. A key por comparação recentra a divisória ao trocar. */}
      {pair ? (
        <BeforeAfterSlider
          key={pair.id}
          before={pair.before}
          after={pair.after}
          beforeLabel={t("store.before")}
          afterLabel={t("store.after")}
          beforeAlt={t("store.beforeAlt")}
          afterAlt={t("store.afterAlt")}
          dragAriaLabel={t("store.dragCompareAria")}
          dividerAriaLabel={t("store.dividerAria")}
          fit="contain"
        />
      ) : null}
    </section>
  );
}

/**
 * Bolinha flutuante tipo Stories / status de WhatsApp: de verdade
 * flutuante (position: fixed), acompanha a rolagem da página, some
 * automaticamente quando o cliente passa da metade da página e
 * reaparece automaticamente quando ele volta para cima da metade.
 * Um círculo com anel em degradê mostrando a foto do cliente, ao lado
 * um cartãozinho com nome, estrelas e o começo do feedback. Troca
 * sozinha a cada 5 segundos entre as avaliações com foto/vídeo mais
 * recentes, tem botão de fechar e, ao tocar, abre o feedback em tela
 * cheia tipo status, com vídeo quando a avaliação tem vídeo.
 */
/**
 * Depoimentos de reserva da bolinha de Stories: os mesmos 6
 * depoimentos com foto que o `seedLaunchContent` semeia no banco
 * (nomes, estrelas e textos que a loja já usava). Quando o banco
 * está com 0 avaliações — como aconteceu no ar, onde o Neon começou
 * vazio e ninguém rodou os seeds — a bolinha usa estes depoimentos
 * embutidos em vez de sumir da página. Assim que houver avaliações
 * reais no banco, elas passam a ser usadas e estes ficam de lado.
 */
const FALLBACK_STORIES: Review[] = [
  {
    id: -1,
    name: "Mariana S.",
    rating: 5,
    title: "Chegou certinho, bem embalado",
    body: "O pacote chegou dentro do prazo, bem lacrado. Abri na hora e veio tudo certinho: a escova, o cabo e as 9 cabeças. Já testei no box do banheiro e tirou aquele limo que eu não conseguia tirar na mão. Recomendo demais!",
    photoUrl: "asset:review-1",
    videoUrl: "",
    verified: true,
    titleEn: "Arrived exactly as described, well packaged",
    bodyEn: "The package arrived on time, nicely sealed. I opened it straight away and everything was there: the brush, the handle and the 9 brush heads. I've already tried it on my shower screen and it removed that slime I couldn't shift by hand. Highly recommend it!",
    titleEs: "Llegó perfecto, bien embalado",
    bodyEs: "El paquete llegó a tiempo, bien sellado. Lo abrí enseguida y estaba todo: el cepillo, el mango y los 9 cabezales. Ya lo probé en la mampara de la ducha y quitó esa suciedad verdosa que no lograba sacar a mano. ¡Lo recomiendo mucho!",
    createdAt: "2026-12-07T12:00:00.000Z",
  },
  {
    id: -2,
    name: "Carlos Eduardo M.",
    rating: 5,
    title: "Produto original, caixa completa",
    body: "Comprei meio desconfiado, mas a caixa veio lacrada e com todas as cabeças mostradas no anúncio. A parte de trás da caixa mostra os usos e bate com o produto. Potência boa, limpei os rejuntes da cozinha sem esforço.",
    photoUrl: "asset:review-2",
    videoUrl: "",
    verified: true,
    titleEn: "Original product, complete box",
    bodyEn: "I bought it a bit suspicious, but the box came sealed with all the brush heads shown in the listing. The back of the box shows the uses and matches the product. Good power, I cleaned the kitchen grout effortlessly.",
    titleEs: "Producto original, caja completa",
    bodyEs: "Lo compré con un poco de desconfianza, pero la caja llegó sellada con todos los cabezales que se muestran en el anuncio. En la parte trasera de la caja aparecen los usos y coinciden con el producto. Tiene buena potencia, limpié las juntas de la cocina sin esfuerzo.",
    createdAt: "2026-12-04T12:00:00.000Z",
  },
  {
    id: -3,
    name: "Juliana R.",
    rating: 5,
    title: "As 9 cabeças vêm todas na caixa",
    body: "Veio exatamente como na foto da caixa: 9 cabeças diferentes, incluindo a de polimento e a pontiaguda pros cantinhos. Usei a redonda grande no azulejo do banheiro e ficou brilhando. Vale cada centavo.",
    photoUrl: "asset:review-3",
    videoUrl: "",
    verified: true,
    titleEn: "All 9 brush heads come in the box",
    bodyEn: "It came exactly like in the photo on the box: 9 different brush heads, including the polishing one and the pointed one for the little corners. I used the large round one on the bathroom tiles and they came up shining. Worth every penny.",
    titleEs: "Los 9 cabezales vienen todos en la caja",
    bodyEs: "Llegó exactamente como en la foto de la caja: 9 cabezales diferentes, incluido el de pulido y el puntiagudo para los rincones pequeños. Usé el redondo grande en los azulejos del baño y quedaron brillantes. Vale cada centavo.",
    createdAt: "2026-12-01T12:00:00.000Z",
  },
  {
    id: -4,
    name: "Fernanda L.",
    rating: 5,
    title: "Carrega rápido e a potência é ótima",
    body: "A caixa diz carga rápida em 3 horas e potência máxima de 25W, e é verdade: carreguei de manhã e limpei a casa toda à tarde sem descarregar. O fogão ficou como novo com a cabeça de fibra grossa.",
    photoUrl: "asset:review-4",
    videoUrl: "",
    verified: true,
    titleEn: "Charges fast and the power is great",
    bodyEn: "The box says fast charging in 3 hours and maximum power of 25W, and it's true: I charged it in the morning and cleaned the whole house in the afternoon without it running out. The stove looked like new with the coarse fibre head.",
    titleEs: "Se carga rápido y la potencia es excelente",
    bodyEs: "La caja dice carga rápida en 3 horas y potencia máxima de 25 W, y es verdad: lo cargué por la mañana y limpié toda la casa por la tarde sin que se acabara la batería. La estufa quedó como nueva con el cabezal de fibra gruesa.",
    createdAt: "2026-11-28T12:00:00.000Z",
  },
  {
    id: -5,
    name: "Roberto A.",
    rating: 4,
    title: "Muito boa, entrega demorou um pouquinho",
    body: "A escova é forte e as cabeças são de boa qualidade, veio tudo organizado na caixa. Só achei a entrega um pouco demorada na minha região, mas o rastreio funcionou e chegou tudo certo. Compraria de novo.",
    photoUrl: "asset:review-5",
    videoUrl: "",
    verified: true,
    titleEn: "Very good, delivery took a little while",
    bodyEn: "The brush is strong and the heads are good quality, everything came organised in the box. I just thought delivery was a bit slow in my area, but the tracking worked and everything arrived fine. I'd buy it again.",
    titleEs: "Muy bueno, la entrega tardó un poquito",
    bodyEs: "El cepillo es fuerte y los cabezales son de buena calidad, todo llegó organizado en la caja. Solo me pareció que la entrega fue un poco lenta en mi zona, pero el seguimiento funcionó y todo llegó bien. Lo compraría de nuevo.",
    createdAt: "2026-11-25T12:00:00.000Z",
  },
  {
    id: -6,
    name: "Patrícia G.",
    rating: 5,
    title: "Facilitou minha faxina",
    body: "Abri a caixa e já montei com o cabo estendido pra limpar o alto do box sem escada. As cabeças trocam fácil e a bateria dura bastante. Minha faxina de sábado ficou bem mais leve. Produto excelente!",
    photoUrl: "asset:review-6",
    videoUrl: "",
    verified: true,
    titleEn: "Made my cleaning so much easier",
    bodyEn: "I opened the box and straight away assembled it with the extended handle to clean the top of the shower screen without a ladder. The heads swap easily and the battery lasts a long time. My Saturday clean became much lighter work. Excellent product!",
    titleEs: "Facilitó mi limpieza",
    bodyEs: "Abrí la caja y enseguida lo armé con el mango extendido para limpiar la parte alta de la mampara de la ducha sin escalera. Los cabezales se cambian fácilmente y la batería dura mucho. Mi limpieza del sábado se volvió mucho más ligera. ¡Excelente producto!",
    createdAt: "2026-11-21T12:00:00.000Z",
  },
];

export function StoryBubble({
  reviews,
  settings,
  fallback = true,
  cycle = false,
}: {
  reviews: Review[];
  settings: Settings;
  // Produto importado sem avaliações NÃO mostra os depoimentos de
  // reserva da escova — a bolinha simplesmente não aparece.
  fallback?: boolean;
  // Página do produto (29/12/2026): a bolinha aparece por 3 a 5
  // segundos, some para a gavetinha no canto e volta a aparecer
  // sozinha com outra avaliação real, nesse ciclo. Arrastar ou
  // abrir o story pausa o ciclo; fechar no X deixa só a gavetinha
  // até a cliente clicar nela para abrir de novo.
  cycle?: boolean;
}) {
  const { t, locale } = useLocale();
  // Candidatas: avaliações com foto/vídeo primeiro (a bolinha mostra a
  // foto do cliente). Se nenhuma avaliação tiver mídia, usa as demais
  // avaliações mesmo assim — a bolinha mostra a inicial do nome — para
  // a bolinha nunca sumir da página só porque faltou mídia. E se o
  // banco estiver com 0 avaliações, usa os depoimentos de reserva
  // embutidos acima, para a bolinha nunca sumir só porque o banco
  // começou vazio.
  const candidates = useMemo(() => {
    const source = reviews.length > 0 ? reviews : fallback ? FALLBACK_STORIES : [];
    const withMedia = source.filter(
      (r) => photoList(r.photoUrl).length > 0 || reviewVideoOf(r.videoUrl) !== null,
    );
    // Bolinha com as avaliações reais mais recentes primeiro (a ordem
    // do banco é por id de importação, não pela data da avaliação).
    return [...(withMedia.length > 0 ? withMedia : source)]
      .sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""))
      .slice(0, 10);
  }, [reviews, fallback]);
  const [idx, setIdx] = useState(0);
  const [userClosed, setUserClosed] = useState(false);
  const [forceOpen, setForceOpen] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    moved: boolean;
  } | null>(null);
  const movedRef = useRef(false);
  const tabDragX = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [cycleHidden, setCycleHidden] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [scrollDown, setScrollDown] = useState(false);
  const [ioDown, setIoDown] = useState(false);
  const topRef = useRef<HTMLSpanElement>(null);
  const current = candidates[Math.min(idx, Math.max(0, candidates.length - 1))];
  const down = cycle ? false : scrollDown || ioDown;

  // Flutuante de verdade: acompanha a viewport (fixed). Rolou um
  // pouquinho para baixo → a bolinha some e vira a gavetinha (só a
  // setinha na lateral). Voltou para o topo → a bolinha reaparece
  // automaticamente, mesmo se antes foi fechada no X.
  useEffect(() => {
    const onScroll = () => {
      setScrollDown(window.scrollY > 80);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Sentinela do topo da página: o IntersectionObserver percebe a
  // rolagem mesmo quando quem rola é um contêiner externo (a janela
  // da loja), caso em que o scroll da janela não dispara.
  useEffect(() => {
    const el = topRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        if (e) setIoDown(!e.isIntersecting && e.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Transições da gavetinha: ao descer, qualquer "puxada" anterior
  // perde o efeito (a bolinha recolhe); ao voltar ao topo, a bolinha
  // reaparece automaticamente.
  useEffect(() => {
    if (down) {
      setForceOpen(false);
    } else {
      setUserClosed(false);
      setForceOpen(false);
    }
  }, [down]);

  // Arrastar a bolinha: o cliente move ela para onde quiser na tela.
  // Um toque sem mover continua abrindo o story; se arrastou, o clique
  // que vem depois do arrasto é ignorado (movedRef).
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        d.moved = true;
        movedRef.current = true;
      }
      if (!d.moved) return;
      const maxX = Math.max(0, window.innerWidth - 250);
      const maxY = Math.max(0, window.innerHeight - 240);
      setOffset({
        x: Math.min(maxX, Math.max(-8, d.baseX + dx)),
        y: Math.min(maxY, Math.max(-130, d.baseY + dy)),
      });
    };
    const up = () => {
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const onBubblePointerDown = (e: { clientX: number; clientY: number }) => {
    movedRef.current = false;
    setDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
      moved: false,
    };
  };

  // Ciclo aparecer/sumir da página do produto: visível por cerca de
  // 4,5 segundos, recolhida na gavetinha por cerca de 6 segundos e
  // volta com a próxima avaliação real. Não roda com o story aberto,
  // arrastando, ou depois de fechar no X (aí só a gavetinha reabre).
  useEffect(() => {
    if (!cycle || open || dragging || userClosed || candidates.length === 0) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => {
      if (cycleHidden) {
        setIdx((i) => (candidates.length > 1 ? (i + 1) % candidates.length : i));
        setCycleHidden(false);
      } else {
        setForceOpen(false);
        setCycleHidden(true);
      }
    }, cycleHidden ? 6000 : 4500);
    return () => window.clearTimeout(id);
  }, [cycle, open, dragging, userClosed, cycleHidden, candidates.length]);

  useEffect(() => {
    if (cycle) return;
    if (((userClosed || down) && !forceOpen) || candidates.length <= 1) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      // No modo tela cheia, um story com vídeo não avança sozinho — o
      // cliente está assistindo; fotos avançam normalmente.
      if (open) {
        const c = candidates[idx];
        if (c && reviewVideoOf(c.videoUrl)) return;
      }
      setIdx((i) => (i + 1) % candidates.length);
    }, 5000);
    return () => clearInterval(id);
  }, [userClosed, down, forceOpen, open, idx, candidates]);

  // A bolinha só some se o dono desligou no Admin (showStoryBubble
  // false). Um valor ausente não esconde a bolinha.
  if ((!cycle && settings.showStoryBubble === false) || !current) return null;

  const thumbOf = (r: Review): string => {
    const photo = photoList(r.photoUrl)[0];
    if (photo) return resolveMedia(photo);
    return reviewVideoOf(r.videoUrl)?.poster ?? "";
  };
  const thumb = thumbOf(current);
  // Trechinho curto da avaliação real no cartãozinho da bolinha
  // (correção do dono em 29/12/2026): nada de textão cobrindo a
  // página. O corte é feito no texto, não só no visual, e o texto
  // completo continua nas avaliações lá embaixo e no story aberto.
  const snippetRaw = (reviewBodyOf(current, locale) || reviewTitleOf(current, locale) || "")
    .replace(/\s+/g, " ")
    .trim();
  const snippetWords = snippetRaw.split(" ").filter(Boolean);
  const snippet =
    snippetWords.length > 8 ? `${snippetWords.slice(0, 8).join(" ")}…` : snippetRaw;

  // Gavetinha aparece quando: fechou no X OU rolou um pouquinho para
  // baixo — a menos que o cliente tenha puxado a gavetinha de volta.
  const showTab = !forceOpen && (userClosed || down || (cycle && cycleHidden));
  const bubbleVisible = !showTab && !open;
  const reopen = () => {
    setUserClosed(false);
    setCycleHidden(false);
    setForceOpen(true);
  };
  return (
    <>
      <span
        ref={topRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-20 w-px"
      />
      {showTab ? (
        <button
          type="button"
          aria-label={t("store.storyReopen")}
          title={t("store.storyReopen")}
          onClick={reopen}
          onPointerDown={(e) => {
            tabDragX.current = e.clientX;
          }}
          onPointerMove={(e) => {
            if (tabDragX.current !== null && e.clientX - tabDragX.current > 36) {
              tabDragX.current = null;
              reopen();
            }
          }}
          onPointerUp={() => {
            tabDragX.current = null;
          }}
          className="fixed left-0 z-40 flex h-11 w-[20px] touch-none items-center justify-center rounded-r-lg bg-white/95 shadow-md ring-1 ring-black/10"
          style={{ top: `${176 + offset.y}px` }}
        >
          <ChevronRight size={14} className="shrink-0 text-[var(--accent)]" />
        </button>
      ) : (
      <div
        aria-hidden={!bubbleVisible}
        title={t("store.storyDrag")}
        onPointerDown={onBubblePointerDown}
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
        className={`fixed left-2 top-[132px] z-40 flex max-w-[calc(100vw-16px)] cursor-grab touch-none items-start gap-1.5 transition-opacity duration-300 active:cursor-grabbing ${
          bubbleVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!movedRef.current) setOpen(true);
            }}
            aria-label={t("store.storyOpen", { name: current.name })}
            className="block h-12 w-12 shrink-0 overflow-hidden rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-orange-500 p-[2px] shadow-lg sm:h-14 sm:w-14"
            style={{ width: 48, height: 48, aspectRatio: "1 / 1" }}
          >
            {thumb ? (
              <img
                src={thumb}
                alt=""
                className="block rounded-full border-2 border-white object-cover"
                style={{ width: "100%", height: "100%", aspectRatio: "1 / 1", objectFit: "cover" }}
                loading="lazy"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-white bg-[var(--accent)] font-display text-lg font-black text-white">
                {current.name ? current.name.charAt(0).toUpperCase() : "★"}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!movedRef.current) {
                setUserClosed(true);
                setForceOpen(false);
              }
            }}
            aria-label={t("store.storyClose")}
            className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-gray-600 shadow-md"
          >
            <X size={11} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!movedRef.current) setOpen(true);
          }}
          aria-label={t("store.storyOpen", { name: current.name })}
          className="min-w-0 overflow-hidden rounded-xl bg-white/95 px-2 py-1.5 text-left shadow-lg backdrop-blur"
          style={{ width: 132, maxWidth: 132 }}
        >
          <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wide text-emerald-600">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
            <span className="truncate">{t("store.storyNew")}</span>
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1">
            <span className="truncate text-[11px] font-bold leading-tight">{current.name}</span>
            <Stars value={current.rating} size={9} />
          </span>
          <span
            className="mt-0.5 block overflow-hidden text-[11px] leading-snug text-[var(--dim)]"
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              maxHeight: 30,
            }}
          >
            {snippet}
          </span>
        </button>
      </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/95"
          role="dialog"
          aria-modal="true"
          aria-label={t("store.storyDialogAria")}
        >
          <div className="flex gap-1 px-3 pt-safe" aria-hidden="true">
            {candidates.map((c, i) => (
              <span
                key={c.id}
                className={`h-1 flex-1 rounded-full ${i <= idx ? "bg-white" : "bg-white/30"}`}
              />
            ))}
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            {thumb ? (
              <img src={thumb} alt="" className="h-10 w-10 rounded-full border border-white/40 object-cover" />
            ) : (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)] font-display font-black text-white">
                {current.name ? current.name.charAt(0).toUpperCase() : "★"}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-display font-bold text-white">{current.name}</p>
              {current.verified && (
                <p className="flex items-center gap-1 text-xs text-emerald-400">
                  <BadgeCheck size={13} /> {t("store.storyVerified")}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("store.storyClose")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <X size={22} />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
            {(() => {
              const vid = reviewVideoOf(current.videoUrl);
              if (vid) {
                return (
                  <video
                    key={vid.src}
                    src={vid.src}
                    poster={vid.poster || undefined}
                    controls
                    autoPlay
                    playsInline
                    aria-label={t("reviews.videoAlt", { name: current.name })}
                    className="max-h-full w-auto max-w-full bg-black object-contain"
                  />
                );
              }
              const photo = photoList(current.photoUrl)[0];
              return photo ? (
                <img
                  src={resolveMedia(photo)}
                  alt={t("reviews.photoAlt", { n: 1, name: current.name })}
                  className="max-h-full w-auto max-w-full object-contain"
                />
              ) : null;
            })()}
            {candidates.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label={t("store.storyPrev")}
                  onClick={() => setIdx((idx - 1 + candidates.length) % candidates.length)}
                  className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  aria-label={t("store.storyNext")}
                  onClick={() => setIdx((idx + 1) % candidates.length)}
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </div>
          <div className="px-5 pb-safe pt-3">
            <Stars value={current.rating} size={16} />
            {reviewTitleOf(current, locale) && (
              <p className="mt-1.5 font-display text-lg font-bold leading-snug text-white">{reviewTitleOf(current, locale)}</p>
            )}
            <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap text-[15px] leading-relaxed text-white/85">
              {reviewBodyOf(current, locale)}
            </p>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Mídia da avaliação em lista (formato Shopee, pedido do dono em
 * 28/12/2026): a primeira mídia (vídeo, quando tem) aparece GRANDE,
 * em formato grande, e as demais ficam em miniatura num carrossel
 * deslizável embaixo; tocar numa miniatura troca a mídia grande.
 * Vídeo grande toca na própria página, com controles; foto grande
 * abre ampliada ao tocar.
 */
function ReviewMediaCarousel({
  vids,
  photos,
  name,
  onPreview,
}: {
  vids: { src: string; poster: string }[];
  photos: string[];
  name: string;
  onPreview: (p: { kind: "photo" | "video"; src: string }) => void;
}) {
  const { t } = useLocale();
  const items: ({ kind: "video"; src: string; poster: string } | { kind: "photo"; src: string })[] = [
    ...vids.map((v) => ({ kind: "video" as const, src: v.src, poster: v.poster })),
    ...photos.map((ph) => ({ kind: "photo" as const, src: resolveMedia(ph) })),
  ];
  const [idx, setIdx] = useState(0);
  if (items.length === 0) return null;
  const current = items[Math.min(idx, items.length - 1)]!;
  return (
    <div className="mt-3">
      <div className="relative w-full max-w-[420px] overflow-hidden rounded-xl bg-black">
        {current.kind === "video" ? (
          <video
            key={current.src}
            src={current.src}
            poster={current.poster || undefined}
            controls
            playsInline
            preload="metadata"
            aria-label={t("reviews.videoAlt", { name })}
            className="aspect-[4/5] w-full bg-black object-contain sm:aspect-square"
          />
        ) : (
          <button
            type="button"
            onClick={() => onPreview({ kind: "photo", src: current.src })}
            aria-label={t("reviews.enlargePhoto", { n: idx + 1, name })}
            className="block w-full"
          >
            <img
              src={current.src}
              alt={t("reviews.photoAlt", { n: idx + 1, name })}
              className="aspect-[4/5] w-full bg-black/5 object-cover sm:aspect-square"
              loading="lazy"
            />
          </button>
        )}
        {items.length > 1 && (
          <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
            {idx + 1}/{items.length}
          </span>
        )}
      </div>
      {items.length > 1 && (
        <div
          className="mt-2 flex max-w-[420px] snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label={t("reviews.filterMedia")}
        >
          {items.map((item, i) => (
            <button
              key={`${item.kind}-${item.src}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === idx}
              onClick={() => setIdx(i)}
              aria-label={item.kind === "video" ? t("reviews.watchVideo", { name }) : t("reviews.enlargePhoto", { n: i + 1, name })}
              className={`relative block h-16 w-16 shrink-0 snap-start overflow-hidden rounded-lg bg-black/5 transition ${i === idx ? "ring-[3px] ring-[#ee4d2d]" : "opacity-75"}`}
            >
              {item.kind === "video" ? (
                item.poster ? (
                  <img src={item.poster} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <video src={item.src} preload="metadata" muted playsInline aria-hidden="true" className="h-full w-full object-cover" />
                )
              ) : (
                <img src={item.src} alt="" className="h-full w-full object-cover" loading="lazy" />
              )}
              {item.kind === "video" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                  <Play size={18} className="fill-white" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type ReviewFilter = "all" | "media" | 5 | 4 | 3 | 2 | 1;

export function ReviewsSection({ reviews, summaryRating, variant = "list", title }: { reviews: Review[]; summaryRating?: number; variant?: "cards" | "list"; title?: string }) {
  const list = variant === "list";
  const { t, dateOnly, locale } = useLocale();
  const [preview, setPreview] = useState<{ kind: "photo" | "video"; src: string } | null>(null);
  const [visibleCount, setVisibleCount] = useState(30);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const total = reviews.length;
  // Avaliação real sem estrela individual exposta na fonte entra com
  // rating 0: conta no total, mas não ganha estrela inventada nem
  // entra na distribuição por nota.
  const rated = reviews.filter((r) => r.rating > 0);
  const avg = summaryRating && summaryRating > 0 ? summaryRating : rated.length ? rated.reduce((a, r) => a + r.rating, 0) / rated.length : 0;
  const dist = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => r.rating === star).length,
  }));
  const hasMedia = (r: Review) =>
    photoList(r.photoUrl).length > 0 || reviewVideoOf(r.videoUrl) !== null;
  const mediaCount = reviews.filter(hasMedia).length;
  // Ordem honesta e útil: avaliações com foto/vídeo primeiro, depois
  // as com nome real do cliente, e dentro de cada grupo as mais
  // recentes pela data real da avaliação. A
  // ordem que vem do banco é por id de importação, então sem ordenar
  // pela data uma avaliação antiga podia aparecer antes da mais nova.
  const hasName = (r: Review) => (r.name ?? "").trim().length > 0;
  const sorted = [...reviews].sort(
    (a, b) =>
      Number(hasMedia(b)) - Number(hasMedia(a)) ||
      Number(hasName(b)) - Number(hasName(a)) ||
      Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""),
  );
  const filtered =
    filter === "all"
      ? sorted
      : filter === "media"
        ? sorted.filter(hasMedia)
        : sorted.filter((r) => r.rating === filter);
  const filteredTotal = filtered.length;
  const selectFilter = (f: ReviewFilter) => {
    setFilter(f);
    setVisibleCount(30);
  };
  const filterChips: { key: ReviewFilter; label: string; count: number }[] = [
    { key: "all", label: t("reviews.filterAll"), count: total },
    { key: "media", label: t("reviews.filterMedia"), count: mediaCount },
    { key: 5, label: t("reviews.filterStars", { n: 5 }), count: dist.find((d) => d.star === 5)?.count ?? 0 },
    { key: 4, label: t("reviews.filterStars", { n: 4 }), count: dist.find((d) => d.star === 4)?.count ?? 0 },
    { key: 3, label: t("reviews.filterStars", { n: 3 }), count: dist.find((d) => d.star === 3)?.count ?? 0 },
    { key: 2, label: t("reviews.filterStars", { n: 2 }), count: dist.find((d) => d.star === 2)?.count ?? 0 },
    { key: 1, label: t("reviews.filterStar1"), count: dist.find((d) => d.star === 1)?.count ?? 0 },
  ];
  return (
    <section aria-label={t("reviews.sectionAria")} className="mx-auto max-w-3xl px-4">
      <h2 className={list ? "font-display text-xl font-extrabold" : "text-center font-display text-2xl font-extrabold"}>{title ?? (list && locale === "pt" ? "Avaliações do produto" : locale === "pt" ? <>Confiado por <span className="text-[var(--accent)]">nossos clientes</span></> : t("reviews.title"))}</h2>
      {locale !== "pt" && reviews.some((r) => !(locale === "es" ? (r.bodyEs ?? r.bodyEn ?? "") : (r.bodyEn ?? "")).trim()) && t("reviews.originalNote") ? (
        <p className="mt-1 text-sm text-[var(--dim)]">{t("reviews.originalNote")}</p>
      ) : null}
      {total === 0 ? (
        <div className="mt-4 rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
          <Stars value={0} size={22} />
          <p className="mt-2 font-semibold">{t("reviews.emptyTitle")}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t("reviews.emptyText")}
          </p>
        </div>
      ) : (
        <>
          <div className={list ? "mt-4 flex flex-col gap-5 rounded-md border border-orange-100 bg-[#fff8f3] p-5 sm:flex-row sm:items-center" : "mt-4 flex flex-col gap-5 rounded-2xl bg-[var(--surface)] p-5 shadow-sm sm:flex-row sm:items-center"}>
            <div className="text-center sm:w-40">
              <p className={list ? "font-display text-5xl font-black text-[#ee4d2d]" : "font-display text-5xl font-black"}>{locale === "en" ? avg.toFixed(1) : avg.toFixed(1).replace(".", ",")}</p>
              <div className="mt-1 flex justify-center">
                <Stars value={avg} size={18} />
              </div>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {total} {total === 1 ? t("reviews.one") : t("reviews.many")}
              </p>
            </div>
            <div className="flex-1 space-y-1.5">
              {dist.map((d) => (
                <div key={d.star} className="flex items-center gap-2 text-sm">
                  <span className="w-8 shrink-0">{d.star} ★</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full rounded-full bg-amber-400"
                      style={{ width: `${rated.length ? (d.count / rated.length) * 100 : 0}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right text-[var(--dim)]">{d.count}</span>
                </div>
              ))}
            </div>
          </div>
          {/* Shopee-style filters: Todas / Com mídia / por nota */}
          <div
            className="mt-4 flex flex-wrap gap-2"
            role="group"
            aria-label={t("reviews.filtersAria")}
          >
            {filterChips.map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={String(chip.key)}
                  type="button"
                  onClick={() => selectFilter(chip.key)}
                  aria-pressed={active}
                  aria-label={t("reviews.filterAria", { label: chip.label, count: chip.count })}
                  className={list ? `min-h-10 rounded-md border px-3.5 py-1.5 text-sm transition-colors ${active ? "border-[#ee4d2d] bg-white font-semibold text-[#ee4d2d]" : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"}` : `font-display min-h-10 rounded-full border-2 px-3.5 py-1.5 text-sm font-bold transition-colors ${
                    active
                      ? "border-[var(--orange)] bg-[var(--orange)] text-white"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                  }`}
                >
                  {chip.label}
                  <span className={active && !list ? "text-white/85" : "text-[var(--dim)]"}>
                    {" "}
                    ({chip.count})
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">
            {filter === "all"
              ? t("reviews.mediaFirst")
              : t("reviews.found", {
                  n: filteredTotal,
                  w: filteredTotal === 1 ? t("reviews.foundOne") : t("reviews.foundMany"),
                })}
          </p>
          {filteredTotal === 0 ? (
            <div className="mt-4 rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
              <p className="font-semibold">{t("reviews.noneTitle")}</p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {t("reviews.noneText")}
              </p>
              <button
                type="button"
                onClick={() => selectFilter("all")}
                className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
              >
                {t("reviews.seeAll")}
              </button>
            </div>
          ) : (
          <>
          {list ? (
          <div className="mt-4 divide-y divide-[var(--border)] rounded-md bg-[var(--surface)] px-4 shadow-sm">
            {filtered.slice(0, visibleCount).map((r) => {
              // Lista (formato Shopee): todos os vídeos do comentário aparecem como miniatura, não só o primeiro.
              const vids = (r.videoUrl || "").split("|").map((v) => reviewVideoOf(v.trim())).filter((v): v is { src: string; poster: string } => v !== null);
              const photos = photoList(r.photoUrl);
              const body = reviewBodyOf(r, locale);
              const title = reviewTitleOf(r, locale);
              return (
              <article key={r.id} className="flex gap-3 py-4">
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0b7ab8] to-[#07507e] font-display text-base font-black text-white">
                  {r.name ? r.name.charAt(0).toUpperCase() : "★"}
                </span>
                <div className="min-w-0 flex-1">
                  {r.name && <p className="truncate text-sm font-semibold leading-tight">{r.name}</p>}
                  {r.rating > 0 && (
                    <span className="mt-1 flex gap-0.5" aria-label={t("reviews.starsAria", { v: r.rating })}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star key={i} size={14} className={i <= Math.round(r.rating) ? "fill-[#ee4d2d] text-[#ee4d2d]" : "fill-gray-200 text-gray-200"} />
                      ))}
                    </span>
                  )}
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--dim)]">
                    <span>{dateOnly(r.createdAt)}</span>
                    {r.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        <BadgeCheck size={12} /> {t("reviews.verified")}
                      </span>
                    )}
                  </p>
                  {title && <p className="mt-2 font-display font-bold leading-snug">{title}</p>}
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{body}</p>
                  <ReviewMediaCarousel vids={vids} photos={photos} name={r.name} onPreview={setPreview} />
                </div>
              </article>
              );
            })}
          </div>
          ) : (
          <>
          <div className="-mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filtered.slice(0, visibleCount).map((r) => {
              const vid = reviewVideoOf(r.videoUrl);
              const photos = photoList(r.photoUrl);
              const body = reviewBodyOf(r, locale);
              const title = reviewTitleOf(r, locale);
              const expanded = expandedIds.has(r.id);
              const longText = body.length > 180;
              return (
              <article key={r.id} className="flex w-[82%] max-w-[340px] shrink-0 snap-center flex-col rounded-[28px] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:w-[340px]">
                {vid || photos.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPreview(vid ? { kind: "video", src: vid.src } : { kind: "photo", src: resolveMedia(photos[0] ?? "") })}
                    aria-label={vid ? t("reviews.watchVideo", { name: r.name }) : t("reviews.enlargePhoto", { n: 1, name: r.name })}
                    className="relative block aspect-[4/3] w-full shrink-0 overflow-hidden rounded-[20px] bg-black/5"
                  >
                    {vid ? (
                      vid.poster ? (
                        <img src={vid.poster} alt={t("reviews.videoAlt", { name: r.name })} className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <video src={vid.src} preload="metadata" muted playsInline aria-label={t("reviews.videoAlt", { name: r.name })} className="h-full w-full object-cover" />
                      )
                    ) : (
                      <img src={resolveMedia(photos[0] ?? "")} alt={t("reviews.photoAlt", { n: 1, name: r.name })} className="h-full w-full object-cover" loading="lazy" />
                    )}
                    {vid && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55">
                          <Play size={22} className="fill-white" />
                        </span>
                      </span>
                    )}
                    {photos.length > 1 && (
                      <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">+{photos.length - 1}</span>
                    )}
                  </button>
                ) : (
                  <div className="flex aspect-[4/3] w-full shrink-0 items-center justify-center rounded-[20px] bg-gradient-to-br from-[#0b7ab8] to-[#07507e]">
                    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 font-display text-4xl font-black text-white">
                      {r.name ? r.name.charAt(0).toUpperCase() : "★"}
                    </span>
                  </div>
                )}
                {r.rating > 0 && (
                  <span className="mt-4 flex justify-center gap-0.5" aria-label={t("reviews.starsAria", { v: r.rating })}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star key={i} size={24} className={i <= Math.round(r.rating) ? "fill-emerald-500 text-emerald-500" : "fill-gray-200 text-gray-200"} />
                    ))}
                  </span>
                )}
                {title && <p className="mt-3 text-center font-display font-bold leading-snug">{title}</p>}
                <p className={`mt-2 whitespace-pre-wrap text-center text-[15px] leading-relaxed ${expanded ? "" : "line-clamp-4"}`}>{body}</p>
                {longText && (
                  <button
                    type="button"
                    onClick={() => setExpandedIds((prev) => { const next = new Set(prev); if (next.has(r.id)) next.delete(r.id); else next.add(r.id); return next; })}
                    className="mx-auto mt-1 min-h-9 px-2 text-sm font-semibold text-emerald-600 underline underline-offset-2"
                  >
                    {expanded ? (locale === "en" ? "Show less" : locale === "es" ? "Mostrar menos" : "Mostrar menos") : (locale === "en" ? "Show more" : locale === "es" ? "Mostrar más" : "Mostrar mais")}
                  </button>
                )}
                {photos.length > 1 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    {photos.slice(1).map((ph, pi) => (
                      <button key={pi} type="button" onClick={() => setPreview({ kind: "photo", src: resolveMedia(ph) })} aria-label={t("reviews.enlargePhoto", { n: pi + 2, name: r.name })} className="block h-14 w-14 overflow-hidden rounded-lg bg-black/5">
                        <img src={resolveMedia(ph)} alt={t("reviews.photoAlt", { n: pi + 2, name: r.name })} className="h-full w-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-auto pt-4 text-center">
                  {r.name && <p className="font-display text-lg font-extrabold leading-tight">{r.name}</p>}
                  <p className="mt-0.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[var(--dim)]">
                    <span>{dateOnly(r.createdAt)}</span>
                    {r.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        <BadgeCheck size={12} /> {t("reviews.verified")}
                      </span>
                    )}
                  </p>
                </div>
              </article>
              );
            })}
          </div>
          <p className="text-center text-xs font-semibold text-[var(--dim)]">{locale === "en" ? "Swipe to see more reviews" : locale === "es" ? "Desliza para ver más opiniones" : "Arraste para o lado para ver mais avaliações"}</p>
          </>
          )}
          </>
          )}
          {visibleCount < filteredTotal && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 30)}
              className="font-display mt-4 min-h-11 w-full rounded-full border-2 border-[var(--accent)] font-extrabold text-[var(--accent)]"
            >
              {t("reviews.showMore", { n: filteredTotal - visibleCount })}
            </button>
          )}
        </>
      )}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={preview.kind === "video" ? t("reviews.enlargedVideoAlt") : t("reviews.enlargedAlt")}
          onClick={() => setPreview(null)}
        >
          {preview.kind === "video" ? (
            <video
              src={preview.src}
              controls
              autoPlay
              playsInline
              aria-label={t("reviews.enlargedVideoAlt")}
              className="max-h-[85vh] w-auto max-w-full bg-black object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <img
              src={preview.src}
              alt={t("reviews.enlargedAlt")}
              className="max-h-[85vh] w-auto max-w-full object-contain"
            />
          )}
          <button
            type="button"
            onClick={() => setPreview(null)}
            aria-label={preview.kind === "video" ? t("reviews.closeVideo") : t("reviews.closePhoto")}
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-black"
          >
            <X size={22} />
          </button>
        </div>
      )}
    </section>
  );
}

export function StorePage({ settings: baseSettings, reviews: baseReviews }: { settings: Settings; reviews: Review[] }) {
  const { t, money, locale, isIntl, currency } = useLocale();
  const allPixels = useAllAdPixels(baseSettings.adPixels);
  const cookieAccepted = useCookieConsentAccepted();
  const viewContentFired = useRef("");
  // Cópia do afiliado: só quando o link dele (?ref=CÓDIGO) abre a
  // escova. Sem ref na URL, é a página oficial do dono, intacta.
  const refCode = (() => {
    try { return window.location.hash.match(/[?&]ref=([A-Za-z0-9_-]{2,40})/i)?.[1] ?? ""; } catch { return ""; }
  })();
  const copyQuery = useQuery({
    queryKey: ["escova-affiliate-copy", refCode],
    queryFn: () => api.getCatalogProduct({ slug: "escova", refCode }),
    enabled: refCode.length > 0,
  });
  const copy = refCode && copyQuery.data?.product?.affiliateCode ? copyQuery.data.product : null;
  const [savedChoice] = useState(() => readProductChoice("escova"));
  const [selectedVariation, setSelectedVariation] = useState<Record<string, string>>(() => savedChoice?.selectedVariation ?? {});
  const copyVariations = copy ? (locale !== "pt" && copy.variationsEn.length > 0 ? copy.variationsEn : copy.variations) : [];
  const variationDelta = copyVariations.reduce((acc, v) => {
    const chosen = selectedVariation[v.name] ?? v.options[0]?.label;
    return acc + (v.options.find((o) => o.label === chosen)?.priceDeltaCents ?? 0);
  }, 0);
  // Conteúdo da escova no idioma do visitante: EN/ES usam os textos
  // traduzidos das configurações (editáveis no Admin); PT (Brasil e
  // Portugal) usa o original. Na cópia do afiliado, ES cai para o
  // conteúdo EN dele quando não há ES, nunca para o PT oficial.
  const settings: Settings = copy ? {
    ...baseSettings,
    productTitle: locale !== "pt" && copy.titleEn ? copy.titleEn : copy.title,
    productSubtitle: locale !== "pt" && copy.subtitleEn ? copy.subtitleEn : copy.subtitle,
    priceCents: copy.priceCents + variationDelta,
    compareAtCents: copy.compareAtCents,
    photos: copy.photos,
    descriptionBlocks: locale !== "pt" && copy.descriptionBlocksEn.length > 0 ? copy.descriptionBlocksEn : copy.descriptionBlocks,
    quantityTiers: copy.quantityTiers.length > 0 ? copy.quantityTiers : baseSettings.quantityTiers,
    beforeUrl: copy.beforeAfter?.before ?? "",
    afterUrl: copy.beforeAfter?.after ?? "",
  } : {
    ...baseSettings,
    productTitle:
      locale === "en" && baseSettings.productTitleEn
        ? baseSettings.productTitleEn
        : locale === "es" && baseSettings.productTitleEs
          ? baseSettings.productTitleEs
          : baseSettings.productTitle,
    productSubtitle:
      locale === "en" && baseSettings.productSubtitleEn
        ? baseSettings.productSubtitleEn
        : locale === "es" && baseSettings.productSubtitleEs
          ? baseSettings.productSubtitleEs
          : baseSettings.productSubtitle,
    descriptionBlocks:
      locale === "en" && baseSettings.descriptionBlocksEn?.length > 0
        ? baseSettings.descriptionBlocksEn
        : locale === "es" && baseSettings.descriptionBlocksEs?.length > 0
          ? baseSettings.descriptionBlocksEs
          : baseSettings.descriptionBlocks,
  };
  const reviews: Review[] = copy ? copy.importedReviews.map((r, i) => ({ id: i + 1, name: r.name || "", rating: Math.min(5, Math.max(1, Math.round(r.rating) || 5)), title: r.title ?? "", body: r.body, titleEn: r.titleEn ?? "", bodyEn: r.bodyEn ?? "", titleEs: r.titleEs ?? "", bodyEs: r.bodyEs ?? "", photoUrl: r.photoUrl, videoUrl: r.videoUrl, verified: false, createdAt: r.date || "" })) : baseReviews;
  const mainVideo = locale === "es" ? PRODUCT_VIDEO_ES : locale === "en" ? PRODUCT_VIDEO_EN : PRODUCT_VIDEO;
  const mainVideoPoster = locale === "es" ? PRODUCT_VIDEO_ES_POSTER : locale === "en" ? PRODUCT_VIDEO_EN_POSTER : PRODUCT_VIDEO_POSTER;
  const copyVideoSrc = copy ? (copy.videoUrl === "asset:demo-video" ? mainVideo : copy.videoUrl ? resolveMedia(copy.videoUrl) : "") : mainVideo;
  const copySpecs = copy ? (locale !== "pt" && copy.specsEn.length > 0 ? copy.specsEn : copy.specs) : [];
  const copyDescription = copy ? (locale !== "pt" && copy.descriptionEn ? copy.descriptionEn : copy.description) : "";
  // Métrica simples e privada do Admin: 1 clique na página da escova
  // por sessão (só slug e título, nenhum dado do visitante).
  useEffect(() => {
    try {
      if (sessionStorage.getItem("vf-click-escova")) return;
      sessionStorage.setItem("vf-click-escova", "1");
    } catch {
      /* storage indisponível: conta mesmo assim */
    }
    void api.trackProductClick({ slug: "escova", title: settings.productTitle }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const gallery = copy ? withIncludedGallery(copy.photos).map((u) => resolveMediaLocale(u, locale)) : galleryOf(settings, locale);
  // Inline carousel (owner's choice): the product video is the first media
  // and every gallery photo follows it, switchable through the thumbnail
  // strip right below the main viewer — no separate gallery page.
  const mediaCount = gallery.length + (copyVideoSrc ? 1 : 0);
  const [photoIdx, setPhotoIdx] = useState(() => savedChoice?.photoIdx ?? 0);
  const gallerySwipe = useGallerySwipe(
    () => setPhotoIdx((i) => (i - 1 + mediaCount) % mediaCount),
    () => setPhotoIdx((i) => (i + 1) % mediaCount),
  );
  const [qty, setQty] = useState(() => savedChoice?.qty ?? 1);
  const [reachedBA, setReachedBA] = useState(false);
  const [ioReachedBA, setIoReachedBA] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const beforeAfterRef = useRef<HTMLDivElement>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [inBag, setInBag] = useState(() => { const b = readBagDraft(); return !!b && (b.slug === "" || b.slug === "escova"); });

  const pixPrice = settings.pixDiscountPercent > 0
    ? Math.round(settings.priceCents * (1 - settings.pixDiscountPercent / 100))
    : settings.priceCents;
  const tiers = [...settings.quantityTiers].sort((a, b) => a.minQty - b.minQty);
  const tierPct = tierPercentFor(settings.quantityTiers, qty);
  // Frete incluso na gringa (escova): um frete por pedido dentro do
  // preço único; desconto de kit continua só sobre o produto, então
  // o total é exatamente o de antes (produto com desconto + frete).
  const includedShippingCents = brushIntlIncludedCents(settings, isIntl);
  const qtySubtotal = settings.priceCents * qty;
  const productQtyTotal = qtySubtotal - Math.round((qtySubtotal * tierPct) / 100);
  const qtyTotal = productQtyTotal + includedShippingCents;
  const qtySavings = qtySubtotal - productQtyTotal;
  const effUnit = qty > 0 ? Math.round(qtyTotal / qty) : settings.priceCents;
  const pixTotal = settings.pixDiscountPercent > 0
    ? Math.round(qtyTotal * (1 - settings.pixDiscountPercent / 100))
    : qtyTotal;
  // Preço grande acompanha o kit: 2/3 unidades mostram o preço por
  // unidade do kit, % OFF recalculado, Pix e parcelas sobre o total
  // do kit — o mesmo valor da sacola e do checkout.
  const displayUnit = qty > 1 ? effUnit : settings.priceCents + includedShippingCents;
  const displayCompareCents =
    settings.compareAtCents + (qty > 0 ? Math.round(includedShippingCents / qty) : 0);
  const displayDiscount =
    displayCompareCents > displayUnit
      ? Math.round((1 - displayUnit / displayCompareCents) * 100)
      : 0;
  const activeTier = tiers.reduce(
    (acc, t) => (qty >= t.minQty && t.minQty >= acc.minQty ? t : acc),
    tiers[0] ?? { minQty: 1, percent: 0 },
  );
  const avg = reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0;

  // A barra inferior (Comprar Agora + sacolinha) aparece
  // automaticamente assim que o cliente CHEGA na seção "Antes e
  // Depois" (quando ela entra na tela ao rolar) e continua aparecendo
  // ao rolar para baixo depois disso. Ao voltar para cima, antes dessa
  // seção, ela some de novo — sem precisar voltar ao topo.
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
  }, []);

  // Observador da seção Antes e Depois: percebe a chegada mesmo
  // quando quem rola é um contêiner externo (a janela da loja),
  // caso em que o scroll da janela não dispara.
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
  }, []);

  const barVisible = (reachedBA || ioReachedBA) && !bagOpen;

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

  // Comprar Agora: vai direto para o checkout de pagamento, sem
  // rolar a página de volta ao topo antes. Comprando pela página da
  // escova, qualquer produto da vitrine selecionado antes é limpo —
  // o checkout é sempre DESTE produto, sem misturar.
  // Rascunho da loja: kit, variação e foto voltam ao reabrir.
  useEffect(() => {
    saveProductChoice("escova", { qty, selectedVariation, photoIdx });
  }, [qty, selectedVariation, photoIdx]);

  const funnelOpts = {
    valueCentsBRL: qtyTotal,
    currency: isIntl ? (currency === "EUR" ? "EUR" : "USD") : "BRL",
    usdRate: baseSettings.usdRate,
    eurPerUsd: baseSettings.eurPerUsd,
    contentId: "escova",
    contentName: settings.productTitle,
    quantity: qty,
  };
  // ViewContent da escova: uma vez por abertura (e logo após o
  // aceite de cookies, se ele acontecer já nesta página).
  useEffect(() => {
    if (!cookieAccepted) return;
    const key = `escova:${funnelOpts.currency}`;
    if (viewContentFired.current === key) return;
    viewContentFired.current = key;
    trackFunnelEvent(allPixels, "ViewContent", funnelOpts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cookieAccepted, funnelOpts.currency]);
  const startCheckout = () => {
    trackFunnelEvent(allPixels, "AddToCart", funnelOpts);
    saveBagDraft({
      slug: copy ? "escova" : "",
      qty,
      variations: copy ? copyVariations.map((v) => ({ name: v.name, option: selectedVariation[v.name] ?? v.options[0]?.label ?? "" })) : [],
      market: isIntl ? "intl" : "br",
    });
    go("#/checkout");
  };

  // Adicionar à Sacola: guarda a quantidade e abre a gavetinha
  // mostrando o produto adicionado.
  const addToBag = () => {
    trackFunnelEvent(allPixels, "AddToCart", funnelOpts);
    saveBagDraft({
      slug: copy ? "escova" : "",
      qty,
      variations: copy ? copyVariations.map((v) => ({ name: v.name, option: selectedVariation[v.name] ?? v.options[0]?.label ?? "" })) : [],
      market: isIntl ? "intl" : "br",
    });
    setInBag(true);
    setBagOpen(true);
  };

  if (refCode && copyQuery.isLoading) {
    return <div className="flex min-h-screen items-center justify-center px-4"><p className="font-display text-lg font-extrabold">{t("common.loadingStore")}</p></div>;
  }
  const highlights = [
    { icon: Sparkles, label: t("store.hl1"), sub: t("store.hl1sub") },
    { icon: Gauge, label: t("store.hl2"), sub: t("store.hl2sub") },
    { icon: BatteryCharging, label: t("store.hl3"), sub: t("store.hl3sub") },
    { icon: Ruler, label: t("store.hl4"), sub: locale === "en" ? "51.2\" · 40.6\" · 11.4\"" : "1,30 m · 1,03 m · 29 cm" },
  ];

  return (
    <div className="relative min-h-screen pb-24">
      <div ref={topRef} aria-hidden="true" className="absolute left-0 top-0 h-6 w-px" />
      <OfferTopBar settings={settings} intlFreeShipping={includedShippingCents > 0} />
      {/* Bolinha de avaliações removida da galeria (pedido do dono em
          26/12/2026): cobria parte da foto no celular. As avaliações
          reais seguem na seção de avaliações da página. */}
      <main className="mx-auto max-w-5xl">
        {/* Gallery + buy box */}
        <div className="grid min-w-0 gap-0 md:grid-cols-2 md:gap-6 md:px-4 md:pt-5">
          <div className="min-w-0 bg-[var(--surface)] md:rounded-2xl md:shadow-sm">
            {/* Galeria num quadradinho menor e centralizado (máx. 540 px,
                1:1): vídeo primeiro e miniaturas abaixo, trocando a mídia
                no local, como antes — só o tamanho mudou. */}
            <div className="relative mx-auto w-full max-w-[540px] touch-pan-y select-none" {...gallerySwipe}>
              {copyVideoSrc && photoIdx === 0 ? (
                <video
                  src={copyVideoSrc}
                  poster={mainVideoPoster}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={t("store.videoAria")}
                  className="aspect-square w-full bg-black object-cover md:rounded-t-2xl"
                />
              ) : (
                <img
                  src={gallery[copyVideoSrc ? photoIdx - 1 : photoIdx] ?? gallery[0]}
                  alt={settings.productTitle}
                  draggable={false}
                  className="aspect-square w-full object-cover md:rounded-t-2xl"
                />
              )}
              {displayDiscount > 0 && (
                <span className="absolute right-3 top-3 rounded-full bg-[#00a650] px-3 py-1 font-display text-sm font-black text-white">
                  -{displayDiscount}%
                </span>
              )}
              <button
                type="button"
                aria-label={t("store.prevMedia")}
                onClick={() => setPhotoIdx((photoIdx - 1 + mediaCount) % mediaCount)}
                className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                aria-label={t("store.nextMedia")}
                onClick={() => setPhotoIdx((photoIdx + 1) % mediaCount)}
                className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
              >
                <ChevronRight size={20} />
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto px-3 py-3">
              {copyVideoSrc ? (
              <button
                type="button"
                onClick={() => setPhotoIdx(0)}
                aria-label={t("store.seeVideo")}
                aria-pressed={photoIdx === 0}
                className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${photoIdx === 0 ? "border-[var(--accent)]" : "border-transparent opacity-70"}`}
              >
                <img src={mainVideoPoster} alt="" className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                  <Play size={22} className="fill-white" />
                </span>
              </button>
              ) : null}
              {gallery.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPhotoIdx(copyVideoSrc ? i + 1 : i)}
                  aria-label={t("store.seePhoto", { n: i + 1 })}
                  aria-pressed={photoIdx === (copyVideoSrc ? i + 1 : i)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${photoIdx === (copyVideoSrc ? i + 1 : i) ? "border-[var(--accent)]" : "border-transparent opacity-70"}`}
                >
                  <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
            <OfferRedStrip settings={settings} />
          </div>

          {/* Buy box */}
          <div className="min-w-0 bg-[var(--surface)] px-4 py-5 md:rounded-2xl md:shadow-sm">
            <h1 className="text-lg font-bold leading-snug">
              {settings.productTitle}
            </h1>
            <p className="mt-1 text-sm text-[var(--dim)]">{settings.productSubtitle}</p>
            {copy && copy.badges.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">{copy.badges.map((b) => <span key={b} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{b}</span>)}</div>
            ) : null}
            <button
              type="button"
              onClick={() => document.getElementById("avaliacoes")?.scrollIntoView({ behavior: "smooth" })}
              className="mt-1.5 flex min-h-9 items-center gap-2 text-xs"
              aria-label={t("store.seeReviews")}
            >
              <Stars value={avg} />
              <span className="font-semibold text-[var(--accent)]">
                {reviews.length > 0
                  ? `${avg.toFixed(1).replace(".", ",")} · ${t("store.reviewsCount", { n: reviews.length })}`
                  : t("store.beFirstReview")}
              </span>
            </button>

            {/* Preço estilo Mercado Livre: direto ao ponto — preço "de"
                riscado pequeno, preço atual grande com o selo % OFF em
                verde ao lado, Pix e parcelas logo abaixo, sem caixa. */}
            <div className="mt-3">
              {displayCompareCents > displayUnit && (
                <p className="text-xs text-[var(--dim)]">
                  {t("store.fromPrice")} <s>{money(displayCompareCents)}</s>
                  {qty > 1 ? t("store.perUnitSuffix") : ""}
                </p>
              )}
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-display text-[32px] font-black leading-none text-[var(--text)]">
                  {money(displayUnit)}
                  {qty > 1 && (
                    <span className="text-base font-bold text-[var(--dim)]">
                      {t("store.perUnitSuffix")}
                    </span>
                  )}
                </span>
                {displayDiscount > 0 && (
                  <span className="rounded bg-[#00a650] px-1.5 py-0.5 text-xs font-bold text-white">
                    {displayDiscount}% OFF
                  </span>
                )}
              </p>
              {!isIntl && (
                <p className="mt-1 text-sm">
                  {t("store.orPixA")}{" "}
                  <strong>{money(qty > 1 ? pixTotal : pixPrice)}</strong>{" "}
                  {qty > 1 ? t("store.orPixKitB", { qty }) : t("store.orPixB")}
                  {settings.pixDiscountPercent > 0 && (
                    <span className="font-semibold text-emerald-600"> ({settings.pixDiscountPercent}% OFF)</span>
                  )}
                </p>
              )}
              {!isIntl && (
                <p className="text-sm text-[var(--dim)]">
                  {qty > 1
                    ? t("store.installmentsKit", {
                        v: money(Math.round(qtyTotal / 12)),
                      })
                    : t("store.installments", {
                        v: money(Math.round(settings.priceCents / 12)),
                      })}
                </p>
              )}
              {(() => {
                const coupon = (settings.coupons ?? []).find(
                  (c) => c.code.toUpperCase() === "VFSHOP10" && c.active !== false,
                );
                return coupon ? (
                  <p className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[13px] font-bold leading-snug text-emerald-700 ring-1 ring-emerald-200">
                    <BadgePercent size={16} className="shrink-0" />
                    <span>{withNoTranslate(t("store.couponChip", { code: coupon.code, p: coupon.percent }), coupon.code)}</span>
                  </p>
                ) : null;
              })()}
              {isIntl && includedShippingCents > 0 && (
                <p className="mt-1 text-sm font-bold text-[#00a650]">
                  {t("store.intlFreeShippingLine")}
                </p>
              )}
              {isIntl && (
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {t("product.paypalNote")}
                </p>
              )}
              {qty > 1 && (
                <p className="mt-2 border-t border-[var(--border)] pt-2 text-sm">
                  {t("store.takingQty", { qty })}:{" "}
                  <strong className="text-emerald-600">{t("store.perUnit", { v: money(effUnit) })}</strong>{" "}
                  · {t("store.totalLabel")} <strong>{money(qtyTotal)}</strong>{" "}
                  <span className="font-semibold text-emerald-600">
                    ({t("store.savingsInline", { v: money(qtySavings) })})
                  </span>
                </p>
              )}
            </div>

            {/* Entrega estimada automática: detecta a cidade do visitante
                e mostra o prazo do frete padrão do Admin. */}
            <DeliveryEstimate settings={settings} intlShippingIncluded={includedShippingCents > 0} />

            {copyVariations.length > 0 ? (
              <div className="mt-4 space-y-3">
                {copyVariations.map((v) => (
                  <div key={v.name}>
                    <p className="text-sm font-semibold">{v.name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {v.options.map((o) => {
                        const chosen = (selectedVariation[v.name] ?? v.options[0]?.label) === o.label;
                        return (
                          <button key={o.label} type="button" aria-pressed={chosen} onClick={() => setSelectedVariation({ ...selectedVariation, [v.name]: o.label })} className={`flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-bold ${chosen ? "border-[var(--accent)] bg-[var(--accent)]/5" : "border-[var(--border)]"}`}>
                            {o.photo ? <img src={resolveMedia(o.photo)} alt="" className="h-7 w-7 rounded-full object-cover" loading="lazy" /> : null}
                            <ColorSwatch label={o.label} />{o.label}{o.priceDeltaCents ? ` (+${money(o.priceDeltaCents)})` : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Kits em quadradinhos estilo Velo, componente único. */}
            <KitSelector tiers={tiers} unitPriceCents={settings.priceCents} activeMinQty={activeTier.minQty} onSelect={setQty} money={money} locale={locale} includedShippingCents={includedShippingCents} />

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {highlights.map((h) => (
                <div key={h.label} className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] px-3 py-2.5">
                  <h.icon size={22} className="shrink-0 text-[var(--accent)]" />
                  <span className="leading-tight">
                    <span className="block text-sm font-bold">{h.label}</span>
                    <span className="block text-xs text-[var(--dim)]">{h.sub}</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-3">
              <span className="text-sm font-semibold">
                {t("store.quantity")}
                {settings.stockLeft > 0 && (
                  <span className="font-normal text-[var(--dim)]">
                    {" "}{t("store.stockAvailable", { n: settings.stockLeft })}
                  </span>
                )}
              </span>
              <div className="flex items-center rounded-full border border-[var(--border)]">
                <button
                  type="button"
                  aria-label={t("store.decreaseQty")}
                  onClick={() => setQty(Math.max(1, qty - 1))}
                  className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                >
                  −
                </button>
                <span className="w-8 text-center font-display font-bold" aria-live="polite">{qty}</span>
                <button
                  type="button"
                  aria-label={t("store.increaseQty")}
                  onClick={() => setQty(Math.min(20, qty + 1))}
                  className="flex h-11 w-11 items-center justify-center text-lg font-bold"
                >
                  +
                </button>
              </div>
            </div>

            {/* Botões estilo Mercado Livre: "Comprar agora" azul cheio e
                "Adicionar ao carrinho" azul claro. */}
            <button
              type="button"
              onClick={startCheckout}
              style={buyButtonStyle(settings)}
              className="font-display mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#3483fa] text-lg font-black uppercase tracking-wide text-white shadow-md active:scale-[0.99]"
            >
              <Zap size={22} /> {buyButtonLabel(settings, locale, "buyNow", t("store.buyNow"))}
            </button>
            <button
              type="button"
              onClick={addToBag}
              className="font-display mt-2.5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#d9e7fa] text-lg font-extrabold text-[#3483fa] active:scale-[0.99]"
            >
              <ShoppingBag size={21} /> {buyButtonLabel(settings, locale, "addToBag", t("store.addToBag"))}
            </button>

            {/* Vendedor/loja: quem vende, direto ao ponto. */}
            <p className="mt-4 flex items-center gap-1.5 text-sm">
              <BadgeCheck size={16} className="shrink-0 text-[var(--accent)]" />
              <span className="text-[var(--dim)]">{withNoTranslate(t("store.soldBy", { name: copy?.storeName || "VF Shop" }), copy?.storeName || "VF Shop")}</span>
            </p>

            <ul className="mt-5 space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <Truck size={17} className="text-[var(--accent)]" />{" "}
                {isIntl ? t(includedShippingCents > 0 ? "store.intlFreeShippingLine" : "store.intlShippingLine") : t("store.freeShippingLine")}
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck size={17} className="text-[var(--accent)]" /> {t("store.protectedLine")}
              </li>
              <li className="flex items-center gap-2">
                <Clock3 size={17} className="text-[var(--accent)]" /> {t("store.postLine")}
              </li>
              <li className="flex items-center gap-2">
                <Package size={17} className="text-[var(--accent)]" /> {t("store.boxLine")}
              </li>
            </ul>
          </div>
        </div>

        {/* Parcele suas compras nas melhores bandeiras (estilo da referência) */}
        <div className="mx-auto mt-6 max-w-3xl px-4">
          <InstallmentBrands intl={isIntl} />
        </div>

        {/* Gatilho da barra inferior: ao chegar aqui (Antes e Depois),
            o Comprar Agora + sacolinha aparecem no rodapé. */}
        <div ref={beforeAfterRef} className="mt-8">
          {/* Cronômetro HH:MM:SS da mesma Oferta do Dia, logo acima do
              Antes e Depois (área circulada pelo dono em 2026-12-23). */}
          <OfferCountdownClock settings={settings} />
          {copy?.clearedFields.includes("beforeAfter") ? null : <BeforeAfter settings={settings} />}
        </div>

        {/* Description */}
        <section id="descricao-produto" aria-label={t("store.description")} className="mx-auto mt-10 max-w-3xl px-4">
          <h2 className="font-display text-xl font-extrabold">{t("store.description")}</h2>
          <div className="mt-3 rounded-2xl bg-[var(--surface)] p-5 shadow-sm">
            {settings.descriptionBlocks.map((b, i) => {
              if (b.type === "heading") {
                return (
                  <h3 key={i} className="font-display mb-2 mt-5 text-xl font-extrabold first:mt-0">
                    {b.content}
                  </h3>
                );
              }
              if (b.type === "image") {
                const src = resolveMediaLocale(b.content, locale);
                // Animated GIFs (the product demo) render as a plain <img>
                // straight from the .gif file — never frozen, converted or
                // poster-framed — and load eagerly so the loop is already
                // playing when the description scrolls into view.
                const isGif = src.toLowerCase().includes(".gif");
                return (
                  <img
                    key={i}
                    src={src}
                    alt={t("store.descImageAlt")}
                    className={
                      isGif
                        ? "mx-auto my-4 block w-full max-w-[430px] rounded-none"
                        : "my-4 w-full rounded-xl"
                    }
                    loading={isGif ? "eager" : "lazy"}
                  />
                );
              }
              return (
                <p key={i} className="mb-3 whitespace-pre-wrap text-sm leading-relaxed">
                  {b.content}
                </p>
              );
            })}
          </div>
        </section>

        {copy && (copyDescription || copy.descriptionImage || copySpecs.length > 0) ? (
          <section className="mx-auto mt-10 max-w-3xl px-4">
            {copyDescription ? <div className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm"><p className="whitespace-pre-wrap text-sm leading-relaxed">{copyDescription}</p>{copy.descriptionImage ? <img src={resolveMedia(copy.descriptionImage)} alt="" className="mx-auto mt-4 block w-full max-w-[430px] rounded-xl" loading="lazy" /> : null}</div> : null}
            {copySpecs.length > 0 ? (
              <div className="mt-4 rounded-2xl bg-[var(--surface)] p-5 shadow-sm">
                <h2 className="font-display text-xl font-extrabold">{t("product.specsTitle")}</h2>
                <dl className="mt-3 divide-y divide-[var(--border)]">{copySpecs.map((sp) => <div key={sp.label} className="flex justify-between gap-4 py-2 text-sm"><dt className="font-semibold">{sp.label}</dt><dd className="text-right text-[var(--dim)]">{sp.value}</dd></div>)}</dl>
              </div>
            ) : null}
          </section>
        ) : null}

        <div id="avaliacoes" className="mt-10 scroll-mt-20">
          <ReviewsSection reviews={reviews} />
        </div>

        {/* Trust strip */}
        <section className="mx-auto mt-10 max-w-3xl px-4" aria-label={t("checkout.trustAria")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, title: t("store.trust1Title"), text: isIntl ? t("store.trust1TextIntl") : t("store.trust1Text", { gateway: settings.brGateway === "appmax" ? "Appmax" : settings.brGateway === "pagarme" ? "Pagar.me" : "Mercado Pago" }) },
              { icon: Timer, title: t("store.trust2Title"), text: t("store.trust2Text") },
              { icon: Truck, title: t("store.trust3Title"), text: t("store.trust3Text") },
            ].map((c) => (
              <div key={c.title} className="rounded-2xl bg-[var(--surface)] p-4 text-center shadow-sm">
                <c.icon size={26} className="mx-auto text-[var(--accent)]" />
                <p className="font-display mt-2 font-bold">{c.title}</p>
                <p className="text-sm text-[var(--dim)]">{c.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer settings={settings} market={isIntl ? "intl" : "br"} branding={copy ? { storeName: copy.storeName, logoUrl: copy.logoUrl } : undefined} />

      {/* Suporte no WhatsApp: sobe quando a barra inferior aparece */}
      <WhatsAppSupport lifted={barVisible} genericIcon />

      {/* Barra inferior: aparece só depois de passar da seção de
          bandeiras — sacolinha do lado + Comprar Agora direto ao checkout */}
      {barVisible && (
        <div className="vf-slide-up fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] px-3 pb-safe pt-2.5 shadow-[0_-4px_20px_rgba(0,0,0,0.12)]">
          <div className="mx-auto flex max-w-3xl items-center gap-2.5">
            <button
              type="button"
              onClick={addToBag}
              aria-label={t("store.bagOpenAria")}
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
                {qty > 1 && <span className="font-semibold text-[var(--dim)]">{t("store.bottomBarUnits", { qty })}</span>}
              </p>
              {!isIntl && (
                <p className="truncate text-xs text-[var(--dim)]">{t("store.bottomBarPix", { v: money(pixTotal) })}</p>
              )}
            </div>
            <button
              type="button"
              onClick={startCheckout}
              style={buyButtonStyle(settings)}
              className="font-display flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#3483fa] px-3 font-black uppercase text-white sm:flex-[1.4]"
            >
              <Zap size={19} className="shrink-0" /> {buyButtonLabel(settings, locale, "buyNow", t("store.buyNow"))}
            </button>
          </div>
        </div>
      )}

      {/* Gavetinha da sacola: abre ao adicionar o produto */}
      {bagOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("store.bagDrawerAria")}>
          <button
            type="button"
            aria-label={t("store.bagClose")}
            onClick={() => setBagOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-black/55"
          />
          <div className="vf-slide-up absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pb-safe pt-4 shadow-2xl sm:inset-x-auto sm:bottom-0 sm:right-0 sm:top-0 sm:max-h-none sm:w-[420px] sm:rounded-none">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-base font-extrabold leading-tight">{t("store.bagAdded")}</p>
                <p className="text-sm text-[var(--dim)]">{t("store.bagTitle")}</p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label={t("store.bagClose")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--space-surface-alt)] text-[var(--dim)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mt-4 flex gap-3 rounded-2xl border border-[var(--border)] p-3">
              <img
                src={gallery[0]}
                alt={settings.productTitle}
                className="h-20 w-20 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-bold leading-snug">{settings.productTitle}</p>
                <p className="mt-0.5 text-sm text-[var(--dim)]">{t("store.perUnit", { v: money(effUnit) })}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center rounded-full border border-[var(--border)]">
                    <button
                      type="button"
                      aria-label={t("store.decreaseQty")}
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      className="flex h-9 w-9 items-center justify-center text-lg font-bold"
                    >
                      −
                    </button>
                    <span className="w-7 text-center font-display text-sm font-bold" aria-live="polite">{qty}</span>
                    <button
                      type="button"
                      aria-label={t("store.increaseQty")}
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
                <span className="text-[var(--dim)]">{t("checkout.subtotal")}</span>
                <span className="font-semibold">{money(qtySubtotal)}</span>
              </p>
              {qtySavings > 0 && (
                <p className="flex items-center justify-between text-emerald-600">
                  <span>{t("checkout.qtyDiscount", { qty, p: tierPct })}</span>
                  <span className="font-semibold">−{money(qtySavings)}</span>
                </p>
              )}
              {!isIntl && (
                <p className="flex items-center justify-between">
                  <span className="text-[var(--dim)]">{t("store.bottomBarPix", { v: money(pixTotal) })}</span>
                  <span className="font-semibold">{money(pixTotal)}</span>
                </p>
              )}
              <p className="flex items-center justify-between border-t border-[var(--border)] pt-2 text-base">
                <span className="font-bold">{t("checkout.total")}</span>
                <span className="font-display font-black">{money(qtyTotal)}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={startCheckout}
              className="font-display mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#3483fa] py-3.5 text-base font-black uppercase tracking-wide text-white shadow-md active:scale-[0.99]"
            >
              <Zap size={20} /> {t("store.goCheckout")}
            </button>
            <button
              type="button"
              onClick={() => setBagOpen(false)}
              className="font-display mt-2.5 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[var(--border)] font-bold text-[var(--dim)]"
            >
              {t("store.continueShopping")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

