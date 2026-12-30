import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { StorePage } from "./StorePage";
import { CategoryPage, HomePage } from "./HomePage";
import { CheckoutPage } from "./CheckoutPage";
import { AssistedPage } from "./AssistedPage";
import { LookupPage, OrderPage } from "./Tracking";
import { AdminPage } from "./AdminPage";
import { AffiliatePage } from "./AffiliatePage";
import { AffiliateSignupPage } from "./AffiliateSignupPage";
import { VitrinePage } from "./VitrinePage";
import { ProductPage } from "./ProductPage";
import { LocaleProvider, translateAuto } from "./i18n";
import { trackPageView, type AdPixels } from "./pixels";
import { AppInstallCoupon, AppInstallInvite, CookieBanner, WelcomePopup } from "./WelcomePopup";
import { captureAttribution } from "./attribution";
import { hydrateBagSession, isPublicDraftRoute, resumeRoute, saveNavDraft, savedScroll } from "./draft";

/**
 * Affiliate attribution: a sales link looks like `#/?ref=CODE`. When a
 * visitor arrives with a ref code we remember it for the whole purchase
 * (localStorage) and count one click per code per browser session.
 */
function captureAffiliateRef(route: string) {
  // O ref pode vir no hash (#/?ref=CODIGO) ou na query do link de
  // instalação compartilhado (?ref=CODIGO&instalar=1): o crédito do
  // afiliado vale nos dois jeitos.
  const m =
    route.match(/[?&]ref=([A-Za-z0-9_-]{2,40})/i) ??
    window.location.search.match(/[?&]ref=([A-Za-z0-9_-]{2,40})/i);
  if (!m?.[1]) return;
  const code = m[1].toUpperCase();
  try {
    localStorage.setItem("vf-ref", code);
    const guardKey = `vf-ref-click-${code}`;
    if (!sessionStorage.getItem(guardKey)) {
      sessionStorage.setItem(guardKey, "1");
      void api.trackAffiliateClick({ code }).catch(() => undefined);
    }
  } catch {
    /* storage unavailable — attribution is best-effort */
  }
}

function useHashRoute(): string {
  const [hash, setHash] = useState(() => {
    hydrateBagSession();
    // Retorno do PayPal sem cerquilha (/paypal/return?code=... e
    // /paypal/cancel?code=...): URL com # quebrava o retorno, porque
    // o PayPal acrescenta parâmetros e o código do pedido vinha
    // grudado no "?paypal=cancel". Aqui a rota vira a página do
    // pedido, com o aviso de retorno/cancelamento no hash.
    const paypalReturn = window.location.pathname.match(
      /^\/paypal\/(return|cancel)\/?$/,
    );
    const pedidoPath = window.location.pathname.match(/^\/pedido\/([^/]+)\/?$/);
    const rastrearCode =
      window.location.pathname === "/rastrear"
        ? (new URLSearchParams(window.location.search).get("code") ?? "")
        : "";
    if (paypalReturn || pedidoPath || rastrearCode) {
      const code = (
        paypalReturn
          ? (new URLSearchParams(window.location.search).get("code") ?? "")
          : rastrearCode
            ? rastrearCode
            : decodeURIComponent(pedidoPath?.[1] ?? "")
      ).toUpperCase();
      if (code) {
        const suffix = paypalReturn ? `?paypal=${paypalReturn[1]}` : "";
        const target = `#/pedido/${encodeURIComponent(code)}${suffix}`;
        window.history.replaceState(null, "", `/${target}`);
        return target;
      }
    }
    const current = window.location.hash || "#/";
    // Abrir a loja pela raiz (ícone do aplicativo, aba reaberta)
    // retoma a última página pública onde o cliente parou — busca,
    // categoria, produto ou checkout. Link com destino explícito
    // (ref de afiliado, instalar, produto) nunca é desviado.
    const explicit = window.location.search.replace(/^\?/, "");
    if ((current === "#/" || current === "#") && !explicit) {
      const resume = resumeRoute();
      if (resume) {
        window.history.replaceState(null, "", resume);
        return resume;
      }
    }
    return current;
  });
  useEffect(() => {
    const onChange = () => {
      const next = window.location.hash || "#/";
      setHash(next);
      // Voltando para uma página já visitada, restaura a rolagem
      // salva; página nova começa do topo.
      const y = isPublicDraftRoute(next) ? savedScroll(next) : 0;
      window.scrollTo({ top: y });
      if (y > 0) {
        window.setTimeout(() => window.scrollTo({ top: y }), 350);
        window.setTimeout(() => window.scrollTo({ top: y }), 900);
      }
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  // Rascunho da navegação: guarda rota pública e rolagem ao navegar,
  // rolar, trocar de aplicativo ou fechar a aba.
  const lastScrollRef = useRef(0);
  useEffect(() => {
    if (!isPublicDraftRoute(hash)) return;
    // Restaura a rolagem desta página sem apagar a salva com o 0 do
    // carregamento; só rolagem de verdade atualiza o rascunho.
    const y = savedScroll(hash);
    lastScrollRef.current = y;
    saveNavDraft(hash);
    if (y > 0) {
      window.scrollTo({ top: y });
      window.setTimeout(() => window.scrollTo({ top: y }), 350);
      window.setTimeout(() => window.scrollTo({ top: y }), 900);
    }
    let timer = 0;
    const save = () => saveNavDraft(hash, lastScrollRef.current);
    const onScroll = () => {
      lastScrollRef.current = window.scrollY;
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 250);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => {
      window.clearTimeout(timer);
      save();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", save);
    };
  }, [hash]);
  return hash;
}

export function App() {
  const route = useHashRoute();
  useEffect(() => {
    captureAffiliateRef(route);
    const attr = captureAttribution();
    // Sessão da loja para o Dashboard: uma por sessão do navegador,
    // nunca no Admin/afiliado. Só origem, sem dado pessoal.
    if (!route.startsWith("#/admin") && !route.startsWith("#/afiliado")) {
      try {
        if (!sessionStorage.getItem("vf-visit-counted")) {
          sessionStorage.setItem("vf-visit-counted", "1");
          void api.trackVisit({
            utmSource: attr.utmSource,
            utmMedium: attr.utmMedium,
            utmCampaign: attr.utmCampaign,
            referrer: attr.referrer,
            landingPage: attr.landingPage,
          }).catch(() => undefined);
        }
      } catch { /* best-effort */ }
    }
  }, [route]);
  const store = useQuery({
    queryKey: ["store"],
    // Com ref de afiliado, oferta/ledzinho/botões dele valem nesta visita.
    queryFn: () =>
      api.getStore({
        refCode: (() => {
          try {
            return localStorage.getItem("vf-ref") ?? "";
          } catch {
            return "";
          }
        })(),
      }),
  });
  const rate = store.data?.settings.usdRate ?? 5;
  // Idioma padrão da loja (Admin > Configurações): só vale quando a
  // detecção automática não consegue decidir; não há botão de troca
  // de idioma para o cliente em nenhuma página pública.
  const defaultLocale = store.data?.settings.defaultLocale ?? "pt";
  // Pixels de anúncio (Admin > Anúncios / Pixels): PageView a cada
  // mudança de página, só quando há ID configurado; sem ID, nada é
  // carregado (ver client/src/pixels.ts).
  const pixels: AdPixels = store.data?.settings.adPixels ?? {
    metaPixelId: "",
    googleAdsId: "",
    tiktokPixelId: "",
  };
  // Pixels do afiliado do link (?ref=CÓDIGO): quando o visitante chega
  // pelo link de um afiliado, os pixels DELE também carregam nas
  // páginas de venda (junto com os da loja) — PageView, Lead e
  // Purchase vão para os dois. Sem ref, só os da loja. O código fica
  // guardado em localStorage (vf-ref) pela sessão inteira da compra.
  const refCode = (() => {
    try {
      return localStorage.getItem("vf-ref") ?? "";
    } catch {
      return "";
    }
  })();
  const affPixelsQuery = useQuery({
    queryKey: ["affiliate-pixels", refCode],
    queryFn: () => api.getAffiliatePixels({ code: refCode }),
    enabled: refCode.trim().length >= 2,
    staleTime: 5 * 60_000,
  });
  const affPixels: AdPixels = affPixelsQuery.data?.pixels ?? {
    metaPixelId: "",
    googleAdsId: "",
    tiktokPixelId: "",
  };
  const allPixels: AdPixels[] = [pixels, affPixels];
  useEffect(() => {
    if (store.data) trackPageView(allPixels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, store.data?.settings.adPixels?.metaPixelId, store.data?.settings.adPixels?.googleAdsId, store.data?.settings.adPixels?.tiktokPixelId, affPixels.metaPixelId, affPixels.googleAdsId, affPixels.tiktokPixelId]);

  let content: ReactNode;
  if (route.startsWith("#/admin")) {
    content = <AdminPage />;
  } else if (route.startsWith("#/afiliado/cadastro")) {
    // Antes de #/afiliado: senão "cadastro" seria lido como código.
    content = <AffiliateSignupPage />;
  } else if (route.startsWith("#/afiliado")) {
    const code = decodeURIComponent(route.slice("#/afiliado".length).replace(/^\//, "")).split(/[?&]/)[0] ?? "";
    content = <AffiliatePage initialCode={code.toUpperCase()} />;
  } else if (store.isPending) {
    content = (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
        <p className="font-display animate-pulse text-lg font-extrabold text-[var(--accent)]">
          {translateAuto("common.loadingStore")}
        </p>
      </div>
    );
  } else if (store.isError || !store.data) {
    content = (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
        <div className="text-center">
          <p className="font-display text-lg font-extrabold">{translateAuto("common.loadError")}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">{translateAuto("common.loadErrorHint")}</p>
          <button
            type="button"
            onClick={() => void store.refetch()}
            className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
          >
            {translateAuto("common.retry")}
          </button>
        </div>
      </div>
    );
  } else {
    const { settings, reviews } = store.data;
    if (route.startsWith("#/ofertas")) {
      // Aba Ofertas da barra de baixo: inicial rolada até as ofertas.
      content = <HomePage settings={settings} />;
    } else if (route.startsWith("#/categoria/")) {
      const slug = decodeURIComponent(route.slice("#/categoria/".length)).split(/[?&]/)[0] ?? "";
      content = <CategoryPage settings={settings} slug={slug} />;
    } else if (route.startsWith("#/busca")) {
      const q = new URLSearchParams(route.split("?")[1] ?? "").get("q") ?? "";
      content = <CategoryPage settings={settings} query={q} />;
    } else if (route.startsWith("#/escova") || route.startsWith("#/produto/escova")) {
      // A página de vendas da escova continua igual, agora em #/escova;
      // a inicial (#/) é a loja grande com categorias.
      content = <StorePage settings={settings} reviews={reviews} />;
    } else if (route.startsWith("#/vitrine")) {
      content = <VitrinePage settings={settings} />;
    } else if (route.startsWith("#/produto/")) {
      const slug = decodeURIComponent(
        route.slice("#/produto/".length),
      ).split(/[?&]/)[0] ?? "";
      content = <ProductPage slug={slug} settings={settings} />;
    } else if (route.startsWith("#/assistido/")) {
      const token = decodeURIComponent(route.slice("#/assistido/".length)).split(/[?&]/)[0] ?? "";
      content = <AssistedPage token={token} />;
    } else if (route.startsWith("#/checkout")) {
      content = <CheckoutPage settings={settings} />;
    } else if (route.startsWith("#/rastrear")) {
      content = <LookupPage settings={settings} />;
    } else if (route.startsWith("#/pedido/")) {
      const code = decodeURIComponent(route.slice("#/pedido/".length)).split(/[?&]/)[0] ?? "";
      content = <OrderPage code={code} settings={settings} />;
    } else {
      content = <HomePage settings={settings} />;
    }
  }
  return (
    <LocaleProvider rate={rate} eurPerUsd={store.data?.settings.eurPerUsd ?? 0.92} defaultLocale={defaultLocale}>
      {content}
      {/* Popup de boas-vindas (só na loja: início e páginas de produto,
          e só quando o dono liga o interruptor no Admin — por padrão
          desligado) e banner de cookies (todas as páginas públicas,
          nunca no Admin). Os pixels só carregam depois do aceite de
          cookies — a trava está em pixels.ts (initAdPixels). */}
      {!route.startsWith("#/admin") && store.data ? (
        <>
          {/* Popup VF15 depois de 15 a 20 segundos navegando na
              loja, inclusive produto e escova, nunca no checkout.
              O convite de instalação entra depois, sem empilhar com
              o cupom nem cobrir o Comprar Agora. */}
          {(route === "#/" ||
            route.startsWith("#/ofertas") ||
            route.startsWith("#/categoria/") ||
            route.startsWith("#/busca") ||
            route.startsWith("#/escova") ||
            route.startsWith("#/produto/") ||
            route.startsWith("#/vitrine")) && (
            <>
              {store.data.settings.showWelcomePopup && (
                <WelcomePopup
                  pixels={allPixels}
                  percent={store.data.settings.signupCouponPercent ?? 15}
                  delaySeconds={store.data.settings.welcomePopupDelaySeconds ?? 18}
                />
              )}
              <AppInstallInvite
                percent={store.data.settings.appCouponPercent ?? 20}
                couponEnabled={store.data.settings.appCouponEnabled !== false}
              />
              {store.data.settings.appCouponEnabled !== false && (
                <AppInstallCoupon
                  percent={store.data.settings.appCouponPercent ?? 20}
                />
              )}
            </>
          )}
          <CookieBanner pixels={allPixels} lifted={route === "#/" || route.startsWith("#/ofertas") || route.startsWith("#/categoria/") || route.startsWith("#/busca") || route.startsWith("#/escova") || route.startsWith("#/produto/") || route.startsWith("#/checkout")} />
        </>
      ) : null}
    </LocaleProvider>
  );
}
