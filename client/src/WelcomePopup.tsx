import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy, Gift, X } from "lucide-react";
import { api } from "./api";
import { useLocale } from "./i18n";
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
// - Popup: aparece na primeira visita à loja (só na página inicial e nas
//   páginas de produto), com o card "Cadastre-se e ganhe um cupom de
//   desconto" — mas só quando o dono liga o interruptor "Mostrar popup
//   de cadastro com cupom de desconto" no Admin (por padrão desligado;
//   ver settings.showWelcomePopup, aplicado em App.tsx).
//   no servidor (registerCouponLead) e o visitante ganha o cupom VFSHOP10
//   — o mesmo cupom que já existe e é protegido, nenhum cupom novo é
//   criado. O cadastro dispara Lead/CompleteRegistration nos pixels.
//   Quem já se cadastrou ou já fechou o card não vê de novo por 30 dias
//   (localStorage `vf-welcome-popup`).
// - Cookies (LGPD): o banner pergunta antes de qualquer pixel carregar.
//   Os pixels (Meta, Google Ads, TikTok) só carregam e só disparam
//   eventos depois do aceite — a trava está em pixels.ts (initAdPixels
//   não faz nada sem consentimento). A escolha fica salva em
//   localStorage (`vf-cookie-consent`) e pode ser mudada no rodapé
//   ("Preferências de cookies"), que reabre o banner.
// ---------------------------------------------------------------------------

const WELCOME_KEY = "vf-welcome-popup";
const COUPON_KEY = "vf-coupon-apply";
const WELCOME_DAYS = 30;
const WELCOME_MS = WELCOME_DAYS * 24 * 60 * 60 * 1000;
const COUPON_CODE = "VFSHOP10";

/** "Aplicar no checkout": o checkout lê esta chave ao abrir e aplica o cupom. */
export function applyWelcomeCoupon(): string {
  try {
    localStorage.setItem(COUPON_KEY, COUPON_CODE);
  } catch {
    /* storage unavailable — o cupom continua copiável */
  }
  return "#/checkout";
}

/** Chave que o checkout lê ao abrir para aplicar o cupom do popup. */
export function takeWelcomeCoupon(): string | null {
  try {
    const v = localStorage.getItem(COUPON_KEY);
    localStorage.removeItem(COUPON_KEY);
    return v;
  } catch {
    return null;
  }
}

export function shouldShowWelcomePopup(now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(WELCOME_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { state?: string; at?: number };
    if (typeof parsed.at !== "number") return true;
    return now - parsed.at > WELCOME_MS;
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

export function WelcomePopup({ pixels }: { pixels: AdPixels | AdPixels[] }) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  // Aparece pouco depois de entrar na loja, só se nunca fechou/cadastrou.
  useEffect(() => {
    if (!shouldShowWelcomePopup()) return;
    const timer = setTimeout(() => setVisible(true), 900);
    return () => clearTimeout(timer);
  }, []);

  const register = useMutation({
    mutationFn: () =>
      api.registerCouponLead({ name: name.trim(), email: email.trim(), whatsapp: whatsapp.trim() }),
    onSuccess: () => {
      trackLead(pixels);
      markWelcomePopup("registered");
      setDone(true);
    },
    onError: (e) => setError(e instanceof Error ? e.message : t("welcome.error")),
  });

  const close = () => {
    markWelcomePopup("closed");
    setVisible(false);
  };

  const copyCoupon = async () => {
    try {
      await navigator.clipboard.writeText(COUPON_CODE);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = COUPON_CODE;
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

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label={t("welcome.title")}
      className="fixed bottom-4 left-4 z-50 w-[calc(100vw-2rem)] max-w-[340px] rounded-2xl bg-[var(--surface)] p-5 shadow-[0_12px_40px_rgba(0,0,0,0.28)] ring-1 ring-black/10"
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
            if (name.trim().length < 2) {
              setError(t("welcome.nameRequired"));
              return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
              setError(t("welcome.emailInvalid"));
              return;
            }
            register.mutate();
          }}
        >
          <p className="flex items-center gap-2 pr-6 font-display text-lg font-black leading-tight">
            <Gift size={20} className="shrink-0 text-[var(--accent)]" />
            {t("welcome.title")}
          </p>
          <p className="mt-1.5 text-sm leading-snug text-[var(--dim)]">
            {t("welcome.text")}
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
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">
                {t("welcome.whatsappLabel")}{" "}
                <span className="font-normal text-[var(--dim)]">
                  {t("welcome.whatsappOptional")}
                </span>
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
          </div>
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
            {t("welcome.successText")}
          </p>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--accent)] bg-[var(--accent)]/5 px-4 py-3">
            <span className="text-left">
              <span className="block text-xs font-semibold text-[var(--dim)]">
                {t("welcome.couponLabel")}
              </span>
              <span translate="no" className="notranslate font-display text-xl font-black tracking-wider">
                {COUPON_CODE}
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
              window.location.hash = applyWelcomeCoupon();
            }}
            className="font-display mt-3 min-h-11 w-full rounded-full bg-emerald-600 px-5 font-bold text-white"
          >
            {t("welcome.applyCheckout")}
          </button>
        </div>
      )}
    </div>
  );
}

export function CookieBanner({ pixels }: { pixels: AdPixels | AdPixels[] }) {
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
    trackPageView(pixels);
  };
  const decline = () => {
    setCookieConsent("declined");
    setVisible(false);
  };

  return (
    <div
      role="region"
      aria-label={t("cookie.text")}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-[0_-6px_24px_rgba(0,0,0,0.16)]"
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-snug text-[var(--dim)]">{t("cookie.text")}</p>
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
