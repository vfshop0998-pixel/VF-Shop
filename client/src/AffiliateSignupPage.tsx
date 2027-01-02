import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, LayoutGrid, Send } from "lucide-react";
import { api } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import { Footer, Logo } from "./lib";
import { VF_SHOP_LOGO } from "./logo";
import { useLocale } from "./i18n";

const FIELDS = actionFields<typeof Actions>();

function go(hash: string) {
  window.location.hash = hash;
}

/**
 * Todas as formas de tráfego que a pessoa pode marcar no cadastro,
 * antes de concluir: de onde vem a divulgação dela. Os ids são os
 * mesmos que o servidor aceita e guarda junto do afiliado para o
 * Admin ver; os nomes aparecem no idioma da página.
 */
const TRAFFIC_SOURCES: {
  id:
    | "instagram" | "tiktok" | "youtube" | "whatsapp" | "facebook"
    | "kwai" | "pinterest" | "telegram" | "blog_site" | "google"
    | "paid_traffic" | "groups" | "referral" | "other";
  pt: string;
  en: string;
  es: string;
}[] = [
  { id: "instagram", pt: "Instagram", en: "Instagram", es: "Instagram" },
  { id: "tiktok", pt: "TikTok", en: "TikTok", es: "TikTok" },
  { id: "youtube", pt: "YouTube", en: "YouTube", es: "YouTube" },
  { id: "whatsapp", pt: "WhatsApp", en: "WhatsApp", es: "WhatsApp" },
  { id: "facebook", pt: "Facebook", en: "Facebook", es: "Facebook" },
  { id: "kwai", pt: "Kwai", en: "Kwai", es: "Kwai" },
  { id: "pinterest", pt: "Pinterest", en: "Pinterest", es: "Pinterest" },
  { id: "telegram", pt: "Telegram", en: "Telegram", es: "Telegram" },
  { id: "blog_site", pt: "Blog ou site", en: "Blog or website", es: "Blog o sitio web" },
  { id: "google", pt: "Google (busca)", en: "Google (search)", es: "Google (búsqueda)" },
  { id: "paid_traffic", pt: "Tráfego pago (anúncios)", en: "Paid traffic (ads)", es: "Tráfico pago (anuncios)" },
  { id: "groups", pt: "Grupos e comunidades", en: "Groups and communities", es: "Grupos y comunidades" },
  { id: "referral", pt: "Indicação boca a boca", en: "Word-of-mouth referrals", es: "Recomendación boca a boca" },
  { id: "other", pt: "Outra forma", en: "Other", es: "Otra forma" },
];

/**
 * Cadastro público de afiliado (#/afiliado/cadastro): qualquer visitante
 * se cadastra com nome, WhatsApp e e-mail e, antes de concluir, responde
 * de onde vem o tráfego dela (todas as formas que vai usar para divulgar)
 * e informa o @ ou link principal — as respostas ficam salvas junto do
 * afiliado para o Flavio ver no Admin. O cadastro nasce PENDENTE —
 * sem código e sem link de vendas — e só vale depois que o Flavio aprovar
 * no Admin (Admin > Afiliados > Aprovar). O código do afiliado não é
 * mostrado aqui: ele só é entregue depois da aprovação.
 */
export function AffiliateSignupPage() {
  const { t, locale } = useLocale();
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [trafficSources, setTrafficSources] = useState<
    (typeof TRAFFIC_SOURCES)[number]["id"][]
  >([]);
  const [trafficProfile, setTrafficProfile] = useState("");
  const [trafficOther, setTrafficOther] = useState("");
  const [sent, setSent] = useState(false);
  const signup = useMutation({
    mutationFn: () =>
      api.registerAffiliate({
        name,
        whatsapp,
        email,
        password,
        trafficSources,
        trafficProfile,
        trafficOther,
      }),
    onSuccess: () => setSent(true),
  });

  const toggleTraffic = (id: (typeof TRAFFIC_SOURCES)[number]["id"]) =>
    setTrafficSources((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );

  const valid =
    name.trim().length >= 2 &&
    whatsapp.replace(/\D/g, "").length >= 10 &&
    email.trim().includes("@") &&
    password.length >= 8 &&
    password === passwordConfirm &&
    trafficSources.length >= 1 &&
    trafficProfile.trim().length >= 2 &&
    (!trafficSources.includes("other") || trafficOther.trim().length >= 2);

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <button type="button" onClick={() => go("#/")} aria-label={t("common.backToStoreAria")}>
            <Logo height={42} />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => go("#/vitrine")}
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
            >
              <LayoutGrid size={17} /> <span className="hidden sm:inline">{t("common.vitrine")}</span>
            </button>
            <button
              type="button"
              onClick={() => go("#/")}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--accent)]"
            >
              {t("common.backToStore")}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-10 pt-5">
        <h1 className="font-display text-2xl font-black">{t("aff.signupTitle")}</h1>
        <p className="mt-1 text-[15px] text-[var(--dim)]">{t("aff.signupSubtitle")}</p>
        <div className="vf-banner-in mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#073b7a] via-[#0b63c7] to-[#0aa06e] p-4 text-white shadow-lg">
          <div className="flex items-center gap-4">
            <div className="vf-banner-float relative w-[152px] shrink-0 rounded-[26px] border-[6px] border-slate-900 bg-[#1c1c1e] p-1.5 shadow-2xl">
              <div className="mx-auto mb-1.5 h-3.5 w-14 rounded-full bg-black" />
              <div className="space-y-1.5">
                {([
                  ["Pix gerado! ⏳", "05:54", "Valor total: R$ 163,95 · Aguardando pagamento"],
                  ["Venda Aprovada no Pix! 🎉", "06:02", "Valor total da sua comissão: R$ 40,92"],
                  ["Venda Aprovada no Cartão! 🎉", "06:15", "Valor total da sua comissão: R$ 47,90"],
                  ["Venda Aprovada no Pix! 🎉", "06:31", "Valor total da sua comissão: R$ 62,30"],
                ] as [string, string, string][]).map(([title, time, body], i) => (
                  <div key={title + body} className="vf-premium-in flex items-start gap-1.5 rounded-[18px] bg-[#2c2c2e] p-1.5 shadow-sm" style={{ animationDelay: `${i * 0.18}s` }}>
                    <span className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center overflow-hidden rounded-[7px] bg-white">
                      <img src={VF_SHOP_LOGO} alt="VF Shop" className="h-full w-full object-cover object-left" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1">
                        <span className="truncate text-[8.5px] font-extrabold leading-tight text-white">{title}</span>
                        <span className="shrink-0 text-[7.5px] text-slate-400">{time}</span>
                      </span>
                      <span className="mt-0.5 block text-[8px] font-medium leading-tight text-slate-200">{body}</span>
                    </span>
                    <span className="mt-1 shrink-0 text-[9px] leading-none text-slate-400">⌄</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="min-w-0 flex-1 text-[13px] leading-snug">
              <p className="font-display text-lg font-black leading-tight">Ganhe em vários produtos da VF Shop 💙</p>
              <p className="mt-1.5 font-semibold">Comissões em média de <strong>30% até 60%</strong>, com valores diferentes em cada produto.</p>
              <p className="mt-1.5"><strong>Criadoras convidadas:</strong> comissão especial de <strong>40%</strong>, ajustada na aprovação.</p>
              <p className="mt-1.5">Na escova de R$ 129,90, com cupom de 10% (a cliente paga R$ 116,91), seu ganho líquido fica em cerca de <strong>R$ 40,92 por venda</strong>.</p>
            </div>
          </div>
        </div>

        {sent ? (
          <div className="mt-6 rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={28} />
            </span>
            <p className="font-display mt-4 text-xl font-extrabold">{t("aff.signupSuccessTitle")}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">{t("aff.signupSuccessText")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => go("#/afiliado")}
                className="font-display min-h-11 rounded-full bg-[var(--accent)] px-5 font-bold text-white"
              >
                {t("aff.signupBackToPanel")}
              </button>
              <button
                type="button"
                onClick={() => go("#/")}
                className="font-display min-h-11 rounded-full border-2 border-[var(--border)] px-5 font-extrabold"
              >
                {t("common.backToStore")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <form
              className="mt-4 space-y-4 rounded-2xl bg-[var(--surface)] p-5 shadow-sm"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid && !signup.isPending) signup.mutate();
              }}
            >
              <div>
                <label htmlFor="aff-signup-name" className="mb-1 block text-sm font-semibold">
                  {t("aff.signupName")}
                </label>
                <input
                  {...FIELDS.registerAffiliate.name}
                  id="aff-signup-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("aff.signupNamePh")}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
                />
              </div>
              <div>
                <label htmlFor="aff-signup-whatsapp" className="mb-1 block text-sm font-semibold">
                  {t("aff.signupWhatsapp")}
                </label>
                <input
                  {...FIELDS.registerAffiliate.whatsapp}
                  id="aff-signup-whatsapp"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder={t("aff.signupWhatsappPh")}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
                />
              </div>
              <div>
                <label htmlFor="aff-signup-email" className="mb-1 block text-sm font-semibold">
                  {t("aff.signupEmail")}
                </label>
                <input
                  {...FIELDS.registerAffiliate.email}
                  id="aff-signup-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("aff.signupEmailPh")}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
                />
              </div>
              <div>
                <label htmlFor="aff-signup-password" className="mb-1 block text-sm font-semibold">Senha do seu painel privado</label>
                <input id="aff-signup-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Pelo menos 8 caracteres" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25" />
                <p className="mt-1 text-sm text-[var(--dim)]">Depois da aprovação, você entra no painel com seu e-mail e esta senha. O link público de venda não abre suas métricas.</p>
              </div>
              <div>
                <label htmlFor="aff-signup-password-confirm" className="mb-1 block text-sm font-semibold">Repita a senha</label>
                <input id="aff-signup-password-confirm" type="password" autoComplete="new-password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25" />
                {passwordConfirm && password !== passwordConfirm && <p role="alert" className="mt-1 text-sm font-semibold text-red-600">As senhas não conferem.</p>}
              </div>
              <fieldset>
                <legend className="mb-1 block text-sm font-semibold">
                  {t("aff.signupTrafficTitle")}
                </legend>
                <p className="mb-2.5 text-sm text-[var(--dim)]">
                  {t("aff.signupTrafficHint")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {TRAFFIC_SOURCES.map((src) => {
                    const checked = trafficSources.includes(src.id);
                    return (
                      <label
                        key={src.id}
                        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 text-sm font-semibold ${
                          checked
                            ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                            : "border-[var(--border)]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTraffic(src.id)}
                          className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                        />
                        {src[locale]}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <div>
                <label htmlFor="aff-signup-traffic-profile" className="mb-1 block text-sm font-semibold">
                  {t("aff.signupTrafficProfile")}
                </label>
                <input
                  {...FIELDS.registerAffiliate.trafficProfile}
                  id="aff-signup-traffic-profile"
                  value={trafficProfile}
                  onChange={(e) => setTrafficProfile(e.target.value)}
                  placeholder={t("aff.signupTrafficProfilePh")}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
                />
              </div>
              {trafficSources.includes("other") && (
                <div>
                  <label htmlFor="aff-signup-traffic-other" className="mb-1 block text-sm font-semibold">
                    {t("aff.signupTrafficOther")}
                  </label>
                  <input
                    {...FIELDS.registerAffiliate.trafficOther}
                    id="aff-signup-traffic-other"
                    value={trafficOther}
                    onChange={(e) => setTrafficOther(e.target.value)}
                    placeholder={t("aff.signupTrafficOtherPh")}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
                  />
                </div>
              )}
              {signup.isError && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                  {signup.error instanceof Error ? signup.error.message : t("aff.signupError")}
                </p>
              )}
              <button
                type="submit"
                disabled={!valid || signup.isPending}
                className="font-display flex min-h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-6 font-bold text-white disabled:opacity-50"
              >
                <Send size={17} /> {signup.isPending ? t("aff.signupSending") : t("aff.signupSubmit")}
              </button>
            </form>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

