import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy, Download, Gift, X } from "lucide-react";
import { api } from "./api";
import { translate, useLocale, type Locale } from "./i18n";
import { canInstallWithPrompt, isIOS, isStandaloneApp, onInstallAvailabilityChange, promptInstall } from "./pwa";
import { readAttribution } from "./attribution";
import {
  clearCookieConsent,
  getCookieConsent,
  initAdPixels,
  setCookieConsent,
  trackLead,
  trackPageView,
  type AdPixels,
} from "./pixels";

// ---------------------------------------------------------------------------
// Popup de boas-vindas + banner de cookies da VF Shop.
//
// - Popup: pré-cadastro na loja ganha o cupom VF15. No Brasil pede
//   nome, WhatsApp e e-mail; fora do Brasil, só nome e e-mail
//   (público internacional não usa WhatsApp como o brasileiro).
//   cupom VF15 (15% padrão, editável no Admin), válido na primeira
//   compra. Aparece uma vez por visitante depois de 15 a 20 segundos
//   navegando na loja (inclusive nas páginas de produto), fácil de
//   fechar, acima da barra Comprar Agora
//   do celular, e nunca para quem já se cadastrou/fechou nem dentro do
//   aplicativo instalado. Interruptor no Admin
//   (settings.showWelcomePopup), ligado por padrão. O lead é salvo no
//   servidor (registerCouponLead) e dispara Lead nos pixels.
// - Aplicativo: instalar a VF Shop ganha o cupom VFAPP20 (20% padrão,
//   editável no Admin), também só na primeira compra e sem acumular
//   com o VF15 (um cupom por pedido). O cartão do cupom aparece ao
//   instalar pelo botão do rodapé e, no iPhone/instalação pelo menu,
//   na primeira abertura pelo ícone (AppInstallCoupon).
// - Cookies (LGPD): o banner pergunta antes de qualquer pixel carregar.
//   Os pixels (Meta, Google Ads, TikTok) só carregam e só disparam
//   eventos depois do aceite — a trava está em pixels.ts (initAdPixels
//   não faz nada sem consentimento). A escolha fica salva em
//   localStorage (`vf-cookie-consent`) e pode ser mudada no rodapé
//   ("Preferências de cookies"), que reabre o banner.
// ---------------------------------------------------------------------------

const WELCOME_KEY = "vf-welcome-popup-v3";
const COUPON_KEY = "vf-coupon-apply";
const APP_COUPON_SEEN_KEY = "vf-app-coupon-seen";
const APP_INVITE_DISMISSED_KEY = "vf-app-invite-dismissed-at";
const WELCOME_OPEN_KEY = "vf-welcome-popup-open";
export const SIGNUP_COUPON_CODE = "VF15";
export const APP_COUPON_CODE = "VFAPP20";

/** Guarda o cupom para o checkout aplicar sozinho ao abrir. */
export function queueCoupon(code: string): string {
  try {
    // Cupom guardado faz parte do rascunho da loja: vale por 7 dias.
    localStorage.setItem(COUPON_KEY, JSON.stringify({ code, savedAt: Date.now() }));
  } catch {
    /* storage unavailable — o cupom continua copiável */
  }
  return "#/checkout";
}

/** "Aplicar no checkout": o checkout lê esta chave ao abrir e aplica o cupom. */
export function applyWelcomeCoupon(): string {
  return queueCoupon(SIGNUP_COUPON_CODE);
}

/** Chave que o checkout lê ao abrir para aplicar o cupom do popup. */
export function takeWelcomeCoupon(): string | null {
  try {
    const v = localStorage.getItem(COUPON_KEY);
    localStorage.removeItem(COUPON_KEY);
    if (!v) return null;
    try {
      const parsed = JSON.parse(v) as { code?: unknown; savedAt?: unknown };
      if (typeof parsed.code === "string") {
        if (typeof parsed.savedAt === "number" && Date.now() - parsed.savedAt > 7 * 24 * 60 * 60 * 1000) return null;
        return parsed.code;
      }
    } catch {
      return v; // formato antigo: só o código
    }
    return null;
  } catch {
    return null;
  }
}

export function shouldShowWelcomePopup(): boolean {
  // Uma vez por visitante: quem já fechou ou já se cadastrou não vê
  // de novo. Dentro do aplicativo instalado também não aparece.
  if (isStandaloneApp()) return false;
  try {
    return !localStorage.getItem(WELCOME_KEY);
  } catch {
    return true;
  }
}

export function markWelcomePopup(state: "closed" | "registered"): void {
  try {
    localStorage.setItem(
      WELCOME_KEY,
      JSON.stringify({ state, at: Date.now() }),
    );
  } catch {
    /* storage unavailable */
  }
}

/** Cartão do cupom ganho: código grande, copiar e aplicar no checkout. */
export function CouponReveal({
  code,
  dark = false,
  localeOverride,
}: {
  code: string;
  dark?: boolean;
  localeOverride?: Locale;
}) {
  const { t: localeT } = useLocale();
  const t = localeOverride
    ? (key: string, vars?: Record<string, string | number>) => translate(localeOverride, key, vars)
    : localeT;
  const [copied, setCopied] = useState(false);
  const copyCoupon = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        /* sem clipboard — o código continua visível para digitar */
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div>
      <div
        className={`flex items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3 ${dark ? "border-white/50 bg-white/10" : "border-[var(--accent)] bg-[var(--accent)]/5"}`}
      >
        <span className="text-left">
          <span
            className={`block text-xs font-semibold ${dark ? "text-white/75" : "text-[var(--dim)]"}`}
          >
            {t("welcome.couponLabel")}
          </span>
          <span
            translate="no"
            className={`notranslate font-display text-xl font-black tracking-wider ${dark ? "text-white" : ""}`}
          >
            {code}
          </span>
        </span>
        <button
          type="button"
          onClick={() => void copyCoupon()}
          className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-sm font-bold text-white"
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? t("welcome.copied") : t("welcome.copy")}
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          window.location.hash = queueCoupon(code);
        }}
        className="font-display mt-3 min-h-11 w-full rounded-full bg-emerald-600 px-5 font-bold text-white"
      >
        {t("welcome.applyCheckout")}
      </button>
    </div>
  );
}

/**
 * Cupom do aplicativo na primeira abertura pelo ícone (cobre iPhone e
 * instalação pelo menu do navegador, onde não há evento de instalação
 * para ouvir). Aparece uma vez, fácil de fechar, acima da barra
 * Comprar Agora do celular.
 */
export function AppInstallCoupon({ percent }: { percent: number }) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!isStandaloneApp()) return;
    try {
      if (localStorage.getItem(APP_COUPON_SEEN_KEY)) return;
    } catch {
      /* storage unavailable */
    }
    const timer = setTimeout(() => setVisible(true), 900);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  const close = () => {
    try {
      localStorage.setItem(APP_COUPON_SEEN_KEY, "1");
    } catch {
      /* storage unavailable */
    }
    setVisible(false);
  };
  return (
    <div
      role="dialog"
      aria-label={t("app.couponTitle", { p: percent })}
      className="fixed inset-x-4 bottom-24 z-50 mx-auto max-h-[calc(100dvh-7rem)] w-auto max-w-[340px] overflow-y-auto rounded-2xl bg-[var(--surface)] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.28)] ring-1 ring-black/10 sm:inset-x-auto sm:bottom-4 sm:left-4 sm:mx-0 sm:w-[calc(100vw-2rem)]"
    >
      <button
        type="button"
        onClick={close}
        aria-label={t("welcome.close")}
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/5 text-[var(--dim)]"
      >
        <X size={15} />
      </button>
      <p className="flex items-center gap-2 pr-6 font-display text-lg font-black leading-tight">
        <Gift size={20} className="shrink-0 text-[var(--accent)]" />
        {t("app.couponTitle", { p: percent })}
      </p>
      <p className="mb-4 mt-1.5 text-sm leading-snug text-[var(--dim)]">
        {t("app.couponText")}
      </p>
      <CouponReveal code={APP_COUPON_CODE} />
    </div>
  );
}


/**
 * Convite limpo para instalar o aplicativo enquanto a pessoa navega.
 * Nunca empilha com o popup de cadastro nem com os cookies: espera
 * pelo menos 40 segundos de navegação e, se o popup VF15 apareceu
 * nesta visita, só entra 20 segundos depois que ele fecha. Fica
 * acima da barra fixa Comprar Agora e tem fechar fácil.
 */
export function AppInstallInvite({
  percent = 20,
  couponEnabled = true,
}: {
  percent?: number;
  couponEnabled?: boolean;
}) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => onInstallAvailabilityChange(() => setTick((n) => n + 1)), []);
  useEffect(() => {
    if (isStandaloneApp()) return;
    try {
      const dismissedAt = Number(localStorage.getItem(APP_INVITE_DISMISSED_KEY) ?? 0);
      if (dismissedAt && Date.now() - dismissedAt < 7 * 24 * 60 * 60 * 1000) return;
    } catch { /* storage unavailable */ }
    const startedAt = Date.now();
    let welcomeResolvedAt = 0;
    let welcomeWasOpen = false;
    const timer = window.setInterval(() => {
      let welcomeOpen = false;
      try { welcomeOpen = sessionStorage.getItem(WELCOME_OPEN_KEY) === "1"; } catch { /* storage unavailable */ }
      if (welcomeOpen) welcomeWasOpen = true;
      if (welcomeWasOpen && !welcomeOpen && !welcomeResolvedAt) welcomeResolvedAt = Date.now();
      const navigatedEnough = Date.now() - startedAt >= 40_000;
      const welcomeSettled = !welcomeOpen && (!welcomeWasOpen || (welcomeResolvedAt > 0 && Date.now() - welcomeResolvedAt >= 20_000));
      const installable = canInstallWithPrompt() || isIOS();
      if (navigatedEnough && welcomeSettled && getCookieConsent() !== null && installable) {
        setVisible(true);
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const onInstalled = () => setInstalled(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);
  if (!visible || isStandaloneApp()) return null;
  const dismiss = () => {
    try { localStorage.setItem(APP_INVITE_DISMISSED_KEY, String(Date.now())); } catch { /* storage unavailable */ }
    setVisible(false);
  };
  const install = async () => {
    if (canInstallWithPrompt()) {
      const accepted = await promptInstall();
      if (accepted) setInstalled(true);
      else setShowSteps(true);
      return;
    }
    setShowSteps(true);
  };
  return (
    <div role="dialog" aria-label={t("app.install")} className="fixed inset-x-4 bottom-24 z-40 mx-auto w-auto max-w-[340px] rounded-2xl bg-[var(--surface)] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.28)] ring-1 ring-black/10 sm:inset-x-auto sm:bottom-4 sm:left-4 sm:mx-0 sm:w-[calc(100vw-2rem)]">
      <button type="button" onClick={dismiss} aria-label={t("welcome.close")} className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/5 text-[var(--dim)]">
        <X size={15} />
      </button>
      {!installed ? (
        <>
          <p className="flex items-center gap-2 pr-6 font-display text-lg font-black leading-tight">
            <Download size={20} className="shrink-0 text-[var(--accent)]" />
            {t("app.install")}
          </p>
          <p className="mt-1.5 text-sm leading-snug text-[var(--dim)]">{t("app.installHint")}</p>
          {couponEnabled ? (
            <p className="mt-2 text-sm font-bold leading-snug text-emerald-600">
              {t("app.couponHint", { p: percent, code: APP_COUPON_CODE })}
            </p>
          ) : null}
          {showSteps ? (
            <p className="mt-3 rounded-xl bg-black/5 px-3 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
              {isIOS() ? t("app.iosSteps") : t("app.androidSteps")}
            </p>
          ) : null}
          <button type="button" onClick={() => void install()} className="font-display mt-4 min-h-11 w-full rounded-full bg-[var(--accent)] px-5 font-bold text-white">
            {t("app.install")}
          </button>
        </>
      ) : (
        <div>
          <p className="flex items-center gap-2 pr-6 font-display text-lg font-black leading-tight">
            <Check size={20} className="shrink-0 text-emerald-600" />
            {t("app.couponTitle", { p: percent })}
          </p>
          <p className="mb-4 mt-1.5 text-sm leading-snug text-[var(--dim)]">{t("app.couponText")}</p>
          {couponEnabled ? <CouponReveal code={APP_COUPON_CODE} /> : null}
        </div>
      )}
    </div>
  );
}

export function WelcomePopup({
  pixels,
  percent = 15,
  delaySeconds = 18,
}: {
  pixels: AdPixels | AdPixels[];
  percent?: number;
  // Atraso editável no Admin, sempre entre 15 e 20 segundos.
  delaySeconds?: number;
}) {
  const { t, isIntl, locale, currency, market } = useLocale();
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [contactConsent, setContactConsent] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [couponCode, setCouponCode] = useState(SIGNUP_COUPON_CODE);
  const [couponPercent, setCouponPercent] = useState(percent);

  // Aparece depois de 15 a 20 segundos navegando na loja (o App
  // mantém este componente montado ao trocar de página pública,
  // inclusive produto e escova, então o tempo conta a navegação e
  // não recomeça a cada clique). Só se nunca fechou/cadastrou,
  // nunca dentro do aplicativo instalado e depois que o banner de
  // cookies foi respondido. No checkout ele nunca interrompe.
  useEffect(() => {
    if (!shouldShowWelcomePopup()) return;
    const startedAt = Date.now();
    const delayMs = Math.max(15, Math.min(20, delaySeconds || 18)) * 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (getCookieConsent() === null) {
        timer = setTimeout(check, 600);
        return;
      }
      const remaining = delayMs - (Date.now() - startedAt);
      timer = setTimeout(() => setVisible(true), Math.max(0, remaining));
    };
    check();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [delaySeconds]);

  // Marca aberta para o convite do aplicativo esperar a vez dele.
  useEffect(() => {
    try {
      if (visible) sessionStorage.setItem(WELCOME_OPEN_KEY, "1");
      else sessionStorage.removeItem(WELCOME_OPEN_KEY);
    } catch { /* storage unavailable */ }
    return () => {
      try { sessionStorage.removeItem(WELCOME_OPEN_KEY); } catch { /* storage unavailable */ }
    };
  }, [visible]);

  const register = useMutation({
    mutationFn: () =>
      api.registerCouponLead({
        name: name.trim(), email: email.trim(), whatsapp: isIntl ? "" : whatsapp.trim(),
        affiliateCode: (() => { try { return localStorage.getItem("vf-ref") ?? ""; } catch { return ""; } })(),
        contactConsent, locale, market, currency,
        attribution: readAttribution(),
      }),
    onSuccess: (r) => {
      trackLead(pixels);
      markWelcomePopup("registered");
      if (r?.couponCode) setCouponCode(r.couponCode);
      if (typeof r?.percent === "number") setCouponPercent(r.percent);
      setDone(true);
    },
    onError: (e) =>
      setError(!isIntl && e instanceof Error ? e.message : t("welcome.error")),
  });

  const close = () => {
    if (!done) markWelcomePopup("closed");
    setVisible(false);
  };


  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={t("welcome.title")}
      className="fixed inset-x-4 bottom-24 z-50 mx-auto max-h-[calc(100dvh-7rem)] w-auto max-w-[340px] overflow-y-auto rounded-2xl bg-[var(--surface)] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.28)] ring-1 ring-black/10 sm:inset-x-auto sm:bottom-4 sm:left-4 sm:mx-0 sm:w-[calc(100vw-2rem)]"
    >
      <button
        type="button"
        onClick={close}
        aria-label={t("welcome.close")}
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/5 text-[var(--dim)]"
      >
        <X size={15} />
      </button>
      {!done ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            if (name.trim().split(/\s+/).filter(Boolean).length < 2) {
              setError(t("welcome.nameRequired"));
              return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
              setError(t("welcome.emailInvalid"));
              return;
            }
            if (!isIntl) {
              const waDigits = whatsapp.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
              if (waDigits.length < 10 || waDigits.length > 11) {
                setError(t("welcome.whatsappRequired"));
                return;
              }
            }
            register.mutate();
          }}
        >
          <p className="flex items-center gap-2 pr-6 font-display text-lg font-black leading-tight">
            <Gift size={20} className="shrink-0 text-[var(--accent)]" />
            {t("welcome.title")}
          </p>
          <p className="mt-1.5 text-sm leading-snug text-[var(--dim)]">
            {t(isIntl ? "welcome.textIntl" : "welcome.text", { p: percent, code: SIGNUP_COUPON_CODE })}
          </p>
          <div className="mt-4 space-y-2.5">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{t("welcome.nameLabel")}</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("welcome.namePh")}
                autoComplete="name"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">{t("welcome.emailLabel")}</span>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("welcome.emailPh")}
                type="email"
                autoComplete="email"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
              />
            </label>
            {!isIntl && (
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">
                {t("welcome.whatsappLabel")}
              </span>
              <input
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder={t("welcome.whatsappPh")}
                type="tel"
                autoComplete="tel"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
              />
            </label>
            )}
          </div>
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs leading-snug text-[var(--dim)]">
            <input type="checkbox" checked={contactConsent} onChange={(e) => setContactConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#0b7ab8]" />
            <span>{t(isIntl ? "welcome.consentIntl" : "welcome.consent")}</span>
          </label>
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={register.isPending}
            className="font-display mt-4 min-h-11 w-full rounded-full bg-[var(--accent)] px-5 font-bold text-white disabled:opacity-60"
          >
            {register.isPending ? t("welcome.registering") : t("welcome.submit")}
          </button>
        </form>
      ) : (
        <div>
          <p className="flex items-center gap-2 pr-6 font-display text-lg font-black leading-tight">
            <Check size={20} className="shrink-0 text-emerald-600" />
            {t("welcome.successTitle")}
          </p>
          <p className="mt-1.5 text-sm leading-snug text-[var(--dim)]">
            {t("welcome.successText", { p: couponPercent })}
          </p>
          <div className="mt-4">
            <CouponReveal code={couponCode} />
          </div>
        </div>
      )}
    </div>
  );
}

export function CookieBanner({ pixels, lifted = false }: { pixels: AdPixels | AdPixels[]; lifted?: boolean }) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (getCookieConsent() === null) setVisible(true);
    const onPrefs = () => {
      clearCookieConsent();
      setVisible(true);
    };
    window.addEventListener("vf:cookie-preferences", onPrefs);
    return () => window.removeEventListener("vf:cookie-preferences", onPrefs);
  }, []);

  if (!visible) return null;

  const accept = () => {
    setCookieConsent("accepted");
    setVisible(false);
    // Com o aceite, os pixels carregam e o PageView é disparado agora.
    initAdPixels(pixels);
    trackPageView(pixels, { recordInternal: false });
  };
  const decline = () => {
    setCookieConsent("declined");
    setVisible(false);
  };

  return (
    <div
      role="region"
      aria-label={t("cookie.text")}
      className={`fixed inset-x-0 ${lifted ? "bottom-[84px]" : "bottom-0"} z-50 border-t border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-[0_-6px_24px_rgba(0,0,0,0.16)]`}
    >
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
        <p className="min-w-0 text-xs leading-snug text-[var(--dim)]">{t("cookie.text")}</p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={decline}
            className="min-h-10 rounded-full border border-[var(--border)] px-5 text-sm font-bold"
          >
            {t("cookie.decline")}
          </button>
          <button
            type="button"
            onClick={accept}
            className="font-display min-h-10 rounded-full bg-[var(--accent)] px-5 text-sm font-bold text-white"
          >
            {t("cookie.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
