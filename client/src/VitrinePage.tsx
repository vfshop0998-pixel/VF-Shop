import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, Lock, PiggyBank, Star, Store } from "lucide-react";
import { api } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { Footer, Logo, fmtBRL, resolveMedia, type Settings } from "./lib";
import { useLocale } from "./i18n";

function go(hash: string) {
  window.location.hash = hash;
}

const SUPPLIER_LABEL: Record<string, string> = {
  aliexpress: "AliExpress",
  cj: "CJ Dropshipping",
  dropi: "Dropi",
  link: "Fornecedor",
};

/**
 * Vitrine — a loja completa da VF Shop. Acesso restrito por enquanto:
 * só o dono (PIN do Admin) e os afiliados ativos (código deles) entram.
 * Cada produto aparece individual, com a sua própria página de vendas;
 * nada se mistura. As páginas de venda NÃO têm entrada para cá — a
 * vitrine só é alcançada pelos botões dentro do painel do administrador
 * e do painel do afiliado.
 */
export function VitrinePage({ settings }: { settings: Settings }) {
  const { money } = useLocale();
  const [code, setCode] = useState(
    () => sessionStorage.getItem("vf-vitrine-code") ?? "",
  );
  const [input, setInput] = useState("");
  const [denied, setDenied] = useState(false);

  const vitrine = useQuery({
    queryKey: ["vitrine", code],
    queryFn: () => api.getVitrine({ accessCode: code }),
    enabled: code.trim().length >= 1,
  });

  const authorized = vitrine.data?.authorized === true;
  const isAffiliate = vitrine.data?.role === "afiliado";
  const affiliateCode = vitrine.data?.affiliateCode ?? "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = input.trim();
    if (!v) return;
    setDenied(false);
    sessionStorage.setItem("vf-vitrine-code", v);
    setCode(v);
  };

  const exit = () => {
    sessionStorage.removeItem("vf-vitrine-code");
    setCode("");
    setInput("");
    setDenied(false);
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] pt-safe">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => go("#/")}
            aria-label="Voltar para a página da escova"
          >
            <Logo height={42} />
          </button>
          {authorized && (
            <button
              type="button"
              onClick={exit}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-red-600"
            >
              Sair da vitrine
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-10 pt-5">
        <h1 className="font-display flex items-center gap-2 text-2xl font-black">
          <LayoutGrid size={24} className="text-[var(--accent)]" /> Vitrine VF
          Shop — loja completa
        </h1>
        <p className="mt-1 max-w-2xl text-[15px] text-[var(--dim)]">
          Todos os produtos da loja, cada um individual, com a sua própria
          página de vendas. Por enquanto a vitrine é restrita: só o dono e os
          afiliados entram.
        </p>

        {!code && (
          <form
            onSubmit={submit}
            className="mx-auto mt-8 max-w-md rounded-2xl bg-[var(--surface)] p-6 shadow-sm"
          >
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">
              <Lock size={26} />
            </span>
            <h2 className="font-display mt-3 text-center text-lg font-black">
              Acesso restrito da vitrine
            </h2>
            <p className="mt-1 text-center text-sm text-[var(--dim)]">
              Dono: digite o PIN do Admin. Afiliado: digite o seu código de
              afiliado.
            </p>
            <div className="mt-5">
              <label htmlFor="vitrine-code" className="mb-1 block text-sm font-semibold">
                PIN do Admin ou código de afiliado
              </label>
              <input {...FIELDS.getVitrine.accessCode}
                id="vitrine-code"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ex.: 1234 ou MEUCODIGO"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center text-[15px] uppercase outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
              />
            </div>
            <button
              type="submit"
              disabled={!input.trim()}
              className="font-display mt-4 flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] font-black uppercase text-white disabled:opacity-50"
            >
              Entrar na vitrine
            </button>
          </form>
        )}

        {code && vitrine.isPending && (
          <p className="py-10 text-center text-[var(--dim)]">
            Verificando acesso…
          </p>
        )}

        {code && vitrine.data && !authorized && (
          <div className="mx-auto mt-8 max-w-md rounded-2xl bg-[var(--surface)] p-6 text-center shadow-sm">
            <p className="font-display font-extrabold">Acesso não autorizado</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Esse código não é o PIN do dono nem um código de afiliado ativo.
              A vitrine, por enquanto, é só para o dono e os afiliados.
            </p>
            <button
              type="button"
              onClick={exit}
              className="font-display mt-4 min-h-11 rounded-full bg-[var(--accent)] px-6 font-bold text-white"
            >
              Tentar outro código
            </button>
          </div>
        )}

        {denied && !authorized && (
          <p role="alert" className="mt-4 text-center text-sm font-semibold text-red-600">
            Código não reconhecido.
          </p>
        )}

        {authorized && vitrine.data && (
          <>
            <p className="mt-4 rounded-xl bg-[var(--space-surface-alt)] px-4 py-3 text-sm font-semibold">
              {isAffiliate ? (
                <>
                  Você entrou como afiliado{" "}
                  <strong>{affiliateCode}</strong> — os preços abaixo já são
                  os SEUS preços (com o seu lucro). Para mudar preço, título
                  ou descrição de um produto, use o seu painel de afiliado.
                </>
              ) : (
                <>
                  Você entrou como <strong>dono</strong>. Os preços abaixo
                  são os preços base da loja. Produtos novos entram aqui
                  automaticamente ao importar e publicar do fornecedor no
                  Admin.
                </>
              )}
            </p>

            {vitrine.data.products.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[var(--surface)] p-8 text-center shadow-sm">
                <Store size={30} className="mx-auto text-[var(--dim)]" />
                <p className="font-display mt-2 font-extrabold">
                  Nenhum produto na vitrine ainda
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Importe produtos dos fornecedores no Admin (AliExpress, CJ
                  Dropshipping, Dropi) e publique — cada um ganha a sua
                  página aqui, sem misturar.
                </p>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {vitrine.data.products.map((p) => {
                  const href =
                    p.slug === "escova"
                      ? affiliateCode
                        ? `#/?ref=${affiliateCode}`
                        : "#/"
                      : affiliateCode
                        ? `#/produto/${p.slug}?ref=${affiliateCode}`
                        : `#/produto/${p.slug}`;
                  return (
                    <article
                      key={p.slug}
                      className="flex flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-sm"
                    >
                      <button
                        type="button"
                        onClick={() => go(href)}
                        aria-label={`Abrir página de venda de ${p.title}`}
                        className="block text-left"
                      >
                        {p.photo ? (
                          <img
                            src={resolveMedia(p.photo)}
                            alt={p.title}
                            className="aspect-square w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex aspect-square w-full items-center justify-center bg-[var(--space-surface-alt)] text-[var(--dim)]">
                            <Store size={30} />
                          </span>
                        )}
                        <span className="block p-3">
                          {p.supplier && (
                            <span className="mb-1 inline-block rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[11px] font-bold text-[var(--accent)]">
                              {SUPPLIER_LABEL[p.supplier] ?? "Fornecedor"}
                            </span>
                          )}
                          <span className="line-clamp-2 block text-sm font-bold leading-snug">
                            {p.title}
                          </span>
                          {p.rating && (
                            <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--dim)]">
                              <Star size={12} className="fill-amber-400 text-amber-400" />
                              {p.rating}
                              {p.reviewsCount > 0
                                ? ` · ${p.reviewsCount} avaliações no fornecedor`
                                : ""}
                            </span>
                          )}
                          {p.compareAtCents > p.salePriceCents && (
                            <span className="mt-1.5 block text-xs text-[var(--dim)]">
                              De <s>{money(p.compareAtCents)}</s>
                            </span>
                          )}
                          <span className="font-display block text-lg font-black">
                            {money(p.salePriceCents)}
                          </span>
                          {isAffiliate && p.salePriceCents !== p.basePriceCents && (
                            <span className="block text-xs font-semibold text-[var(--dim)]">
                              Preço base da loja: {fmtBRL(p.basePriceCents)} ·
                              seu adicional:{" "}
                              {fmtBRL(p.salePriceCents - p.basePriceCents)}
                            </span>
                          )}
                        </span>
                      </button>
                      {isAffiliate && p.economics && (
                        <p className="mt-auto flex items-start gap-1.5 px-3 pb-3 text-xs font-semibold text-emerald-700">
                          <PiggyBank size={14} className="mt-0.5 shrink-0" />
                          Seu ganho por venda: {fmtBRL(p.economics.gainCents)}{" "}
                          (comissão {p.economics.commissionPercent}% ={" "}
                          {fmtBRL(p.economics.commissionCents)} · taxa{" "}
                          {p.economics.feePercent}% = −
                          {fmtBRL(p.economics.feeCents)})
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => go(href)}
                        className="font-display mx-3 mb-3 min-h-11 rounded-full bg-[var(--accent)] text-sm font-extrabold text-white"
                      >
                        Ver página de venda
                      </button>
                    </article>
                  );
                })}
              </div>
            )}

            {isAffiliate && (
              <button
                type="button"
                onClick={() => go(`#/afiliado/${affiliateCode}`)}
                className="font-display mt-5 flex min-h-12 w-full items-center justify-center rounded-full border-2 border-[var(--accent)] font-extrabold text-[var(--accent)]"
              >
                Ir para o meu painel de afiliado (meus preços e comissões)
              </button>
            )}
          </>
        )}
      </main>
      <Footer settings={settings} />
    </div>
  );
}
