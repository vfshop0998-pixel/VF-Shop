import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, LayoutGrid, Send } from "lucide-react";
import { api } from "./api";
import { actionFields } from "./fields";
import type { Actions } from "../../server/src/actions";
import { Footer, Logo, fmtBRL } from "./lib";
import { useLocale } from "./i18n";

const FIELDS = actionFields<typeof Actions>();

function go(hash: string) {
  window.location.hash = hash;
}

/**
 * Cadastro público de afiliado (#/afiliado/cadastro): qualquer visitante
 * se cadastra com nome, WhatsApp e e-mail. O cadastro nasce PENDENTE —
 * sem código e sem link de vendas — e só vale depois que o Flavio aprovar
 * no Admin (Admin > Afiliados > Aprovar). O código do afiliado não é
 * mostrado aqui: ele só é entregue depois da aprovação.
 */
export function AffiliateSignupPage() {
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const store = useQuery({
    queryKey: ["store"],
    queryFn: () => api.getStore({ refCode: "" }),
  });
  const commissionPercent = store.data?.settings.defaultCommissionPercent ?? 30;
  const feePercent = store.data?.settings.feePercent ?? 5;
  const brushPriceCents = store.data?.settings.priceCents ?? 12990;
  const saleWithCouponCents = Math.round(brushPriceCents * 0.9);
  const commissionWithCouponCents = Math.round(
    (saleWithCouponCents * commissionPercent) / 100,
  );
  const feeWithCouponCents = Math.round((saleWithCouponCents * feePercent) / 100);
  const gainWithCouponCents = Math.max(
    0,
    commissionWithCouponCents - feeWithCouponCents,
  );
  const signup = useMutation({
    mutationFn: () =>
      api.registerAffiliate({ name, whatsapp, email }),
    onSuccess: () => setSent(true),
  });

  const valid =
    name.trim().length >= 2 &&
    whatsapp.replace(/\D/g, "").length >= 10 &&
    email.trim().includes("@");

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
        <div className="mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#073b7a] via-[#0b63c7] to-[#0aa06e] p-5 text-white shadow-lg">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative mx-auto w-[150px] shrink-0 rounded-[28px] border-[6px] border-slate-900 bg-slate-100 p-2 shadow-2xl sm:mx-0">
              <div className="mx-auto mb-2 h-4 w-16 rounded-full bg-slate-900" />
              <p className="text-center text-[10px] font-bold uppercase tracking-wide text-slate-500">Exemplo visual</p>
              <div className="mt-2 space-y-2">
                {[
                  ["Pix gerado! ⏳", "Sua comissão: R$ 18,50"],
                  ["Venda Aprovada no Pix! 🎉", "Sua comissão: R$ 30,84"],
                  ["Venda Aprovada no Pix! 🎉", "Sua comissão: R$ 47,90"],
                  ["Pix gerado! ⏳", "Sua comissão: R$ 12,75"],
                  ["Venda Aprovada no Pix! 🎉", "Sua comissão: R$ 62,30"],
                ].map(([title, body]) => (
                  <div key={title + body} className="rounded-2xl bg-white p-2 shadow-sm">
                    <p className="text-[10px] font-extrabold leading-tight text-slate-900">{title}</p>
                    <p className="mt-0.5 text-[10px] font-semibold leading-tight text-emerald-700">{body}</p>
                    <p className="text-[9px] text-slate-400">VF Shop · agora</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="min-w-0 flex-1 text-sm leading-relaxed">
              <p className="font-display text-xl font-black leading-tight">Ganhe em vários produtos da VF Shop 💙</p>
              <p className="mt-2 font-semibold">Comissões em média de <strong>30% até 60%</strong>, com valores diferentes em cada produto.</p>
              <p className="mt-2"><strong>Criadoras convidadas:</strong> comissão especial de <strong>40%</strong>, ajustada na aprovação do cadastro.</p>
              <p className="mt-2">Exemplo na escova de R$ 97,90: com cupom de 10%, a cliente paga R$ 88,11 e seu ganho líquido fica em cerca de <strong>R$ 30,84 por venda</strong>, já descontada a taxa da plataforma de 5%.</p>
              <p className="mt-2 text-white/85">Afiliado comum, sem convite: comissão padrão de {commissionPercent}%, com exemplo líquido de {fmtBRL(gainWithCouponCents)} na escova. O ganho varia por produto e venda, sem promessa de ganho garantido.</p>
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
            <div className="mt-5 space-y-1 rounded-2xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)] shadow-sm">
              <p>{t("aff.signupStep1")}</p>
              <p>{t("aff.signupStep2")}</p>
              <p>{t("aff.signupStep3")}</p>
            </div>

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
