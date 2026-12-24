// Origem do tráfego (Dashboard estilo Shopify): captura UTMs,
// fbclid/gclid/ttclid, referrer e página de entrada na primeira
// visita e guarda no aparelho. Se chegar depois um link com UTM
// nova (ex.: clique no anúncio), a origem nova substitui a antiga.
// Sem UTM/referrer, fica vazio — nunca inventamos origem.
export interface Attribution {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  utmTerm: string;
  referrer: string;
  landingPage: string;
  clickId: string;
}

const KEY = "vf-attribution";
const EMPTY: Attribution = {
  utmSource: "", utmMedium: "", utmCampaign: "", utmContent: "",
  utmTerm: "", referrer: "", landingPage: "", clickId: "",
};

function clean(v: string | null, max = 200): string {
  return (v ?? "").trim().slice(0, max);
}

export function captureAttribution(): Attribution {
  try {
    const params = new URLSearchParams(window.location.search);
    const hashQuery = window.location.hash.split("?")[1] ?? "";
    const hp = new URLSearchParams(hashQuery);
    const get = (k: string) => clean(params.get(k) ?? hp.get(k));
    const clickId =
      get("fbclid") || get("gclid") || get("ttclid") || get("msclkid");
    const fresh: Attribution = {
      utmSource: get("utm_source"),
      utmMedium: get("utm_medium"),
      utmCampaign: get("utm_campaign"),
      utmContent: get("utm_content"),
      utmTerm: get("utm_term"),
      referrer: clean(document.referrer, 500),
      landingPage: clean(
        `${window.location.pathname}${window.location.hash.split("?")[0] ?? ""}`,
        300,
      ),
      clickId: clickId.slice(0, 200),
    };
    const saved = readAttribution();
    const hasFreshSignal = Boolean(
      fresh.utmSource || fresh.utmCampaign || fresh.clickId,
    );
    const hasSavedSignal = Boolean(
      saved.utmSource || saved.utmCampaign || saved.clickId,
    );
    // Link novo com campanha manda; visita comum não apaga a origem
    // guardada. Referrer externo só entra se ainda não houver um.
    const next: Attribution = hasFreshSignal
      ? { ...fresh, referrer: fresh.referrer || saved.referrer }
      : {
          ...saved,
          referrer:
            saved.referrer ||
            (fresh.referrer && !fresh.referrer.includes(window.location.host)
              ? fresh.referrer
              : ""),
          landingPage: saved.landingPage || fresh.landingPage,
        };
    if (!hasSavedSignal && !hasFreshSignal && !next.referrer) {
      // Direto/sem origem: guarda só a página de entrada.
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    }
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  } catch {
    return EMPTY;
  }
}

export function readAttribution(): Attribution {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const p = JSON.parse(raw) as Partial<Attribution>;
    return { ...EMPTY, ...p };
  } catch {
    return EMPTY;
  }
}
